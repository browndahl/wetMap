"""Local fault injection: a failed restore must never become an empty publication."""

from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from wetmap_worker import cli, storage
from wetmap_worker.gauges import append_gauge_history
from wetmap_worker.model import Frame, manifest
from wetmap_worker.storage import write_json_atomic
from wetmap_worker.verification import append_verification_history


@pytest.mark.parametrize(
    "content",
    [
        '{"results":',
        "[]",
        "{}",
        '{"results":null}',
        '{"results":[null]}',
    ],
)
@pytest.mark.parametrize("kind", ["radar", "gauge"])
def test_invalid_existing_history_is_rejected_without_reset(tmp_path, content, kind):
    path = tmp_path / "history.json"
    path.write_text(content)
    append = append_verification_history if kind == "radar" else append_gauge_history
    with pytest.raises(ValueError):
        append(path, [] if kind == "radar" else {})
    assert path.read_text() == content


@pytest.mark.parametrize(
    "failure",
    [
        "none",
        "transport",
        "partial-transport",
        "state-json",
        "history-json",
        "gauge-json",
        "score",
    ],
)
def test_failed_restore_keeps_remote_verification_while_publishing_radar(
    tmp_path, monkeypatch, failure
):
    frames = [
        Frame(name, time, time, f"/frames/{name}.webp", [7, 54, 13, 58], "DBZH", "dBZ", name)
        for name, time in [("old", "2026-11-17T11:50:00Z"), ("new", "2026-11-17T11:55:00Z")]
    ]
    write_json_atomic(tmp_path / "frames.json", manifest(frames))
    client = Mock(
        newest_composites=Mock(
            return_value=[
                SimpleNamespace(id=frame.id, observed_at=frame.observedAt)
                for frame in reversed(frames)
            ]
        )
    )
    monkeypatch.setattr(cli, "DmiClient", lambda *_: client)

    def sources(directory, names):
        paths = [directory / name for name in names]
        for path in paths:
            path.write_bytes(b"synthetic-image")
        return paths

    def restore(directory):
        if failure == "transport":
            raise TimeoutError("synthetic interrupted restore")
        write_json_atomic(directory / "verification-state.json", {"forecasts": []})
        if failure == "partial-transport":
            raise TimeoutError("synthetic interrupted history transfer")
        write_json_atomic(directory / "verification-history.json", {"results": []})
        write_json_atomic(directory / "gauge-verification-history.json", {"results": []})
        if failure in {"state-json", "history-json", "gauge-json"}:
            name = {
                "state-json": "verification-state",
                "history-json": "verification-history",
                "gauge-json": "gauge-verification-history",
            }[failure]
            (directory / f"{name}.json").write_text('{"results":')
        return True

    def generate(_paths, _frames, directory, *_args, **_kwargs):
        directory.mkdir(parents=True, exist_ok=True)
        write_json_atomic(
            directory / "verification-forecast.json",
            {
                "dataKey": "nowcast/verification-cubes/cube-00.npz",
            },
        )
        (directory / "verification-cube.npz").write_bytes(b"new-synthetic-cube")
        write_json_atomic(directory / "consistency.json", {})
        write_json_atomic(directory / "point-risk.json", {})
        (directory / "point-risk.bin").write_bytes(b"new-point-grid")
        path = directory / "forecast.webp"
        path.write_bytes(b"synthetic-nowcast")
        return {}, {}, [path]

    observations = Mock()
    protected_keys = [
        f"nowcast/{name}"
        for name in (
            "verification-state.json",
            "verification-history.json",
            "verification.json",
            "gauge-verification-history.json",
            "verification-cubes/cube-00.npz",
        )
    ]
    remote = dict.fromkeys(protected_keys, b"last-good-synthetic-history")

    def upload(filename, _bucket, key, **_kwargs):
        remote[key] = type(tmp_path)(filename).read_bytes()

    def put(**kwargs):
        remote[kwargs["Key"]] = kwargs["Body"].read()
        return {"ETag": '"' + "a" * 32 + '"'}

    from botocore.exceptions import ClientError

    r2 = Mock(upload_file=upload, put_object=put)
    r2.get_object.side_effect = ClientError({"Error": {"Code": "NoSuchKey"}}, "GetObject")
    monkeypatch.setenv("R2_BUCKET", "synthetic-bucket")
    monkeypatch.setattr(storage, "_r2_client", lambda: r2)
    publication = Mock(wraps=storage.upload_nowcast_r2)
    gauge_fetch = Mock(return_value=[])
    monkeypatch.setattr(cli, "download_frames_r2", sources)
    monkeypatch.setattr(cli, "download_verification_r2", restore)

    def score(*_a, **_k):
        if failure == "score":
            raise ValueError("synthetic verification failure")
        return [], {}

    monkeypatch.setattr(cli, "run_verifications", score)
    monkeypatch.setattr(cli, "generate_nowcast", generate)
    monkeypatch.setattr(cli, "update_verification_state", lambda *_: {"forecasts": []})
    monkeypatch.setattr(cli, "verification_forecast_changed", lambda *_: True)
    monkeypatch.setattr(cli, "fetch_recent_gauge_observations", gauge_fetch)
    monkeypatch.setattr(cli, "compare_radar_to_gauges", lambda *_a, **_k: {})
    monkeypatch.setattr(cli, "append_gauge_history", lambda *_: {"results": []})
    monkeypatch.setattr(cli, "public_gauge_report", lambda *_: {})
    monkeypatch.setattr(cli, "upload_r2", observations)
    monkeypatch.setattr(cli, "upload_nowcast_r2", publication)

    cli.run(tmp_path, limit=13, upload=True)

    observations.assert_called_once()
    publication.assert_called_once()
    assert remote["nowcast/forecast.webp"] == b"synthetic-nowcast"
    assert remote["nowcast/point-risk-0.bin"] == b"new-point-grid"
    if failure == "none":
        assert publication.call_args.args[2] is True
        gauge_fetch.assert_called_once()
        assert all(remote[key] != b"last-good-synthetic-history" for key in protected_keys)
    else:
        assert publication.call_args.args[2] is False, "failed restore cannot reset verification"
        gauge_fetch.assert_not_called()
        assert all(remote[key] == b"last-good-synthetic-history" for key in protected_keys)


def test_regressed_catalogue_cannot_replace_newer_observations(tmp_path, monkeypatch):
    latest = Frame(
        "latest",
        "2026-11-17T12:00:00Z",
        "2026-11-17T12:01:00Z",
        "/frames/latest.webp",
        [7, 54, 13, 58],
        "DBZH",
        "dBZ",
        "sentinel",
    )
    path = tmp_path / "frames.json"
    write_json_atomic(path, manifest([latest]))
    original = path.read_bytes()
    image = tmp_path / "latest.webp"
    image.write_bytes(b"last-good-image")
    client = Mock(
        newest_composites=Mock(
            return_value=[SimpleNamespace(id="older", observed_at="2026-11-17T11:55:00Z")]
        )
    )
    monkeypatch.setattr(cli, "DmiClient", lambda *_: client)
    upload = Mock()
    monkeypatch.setattr(cli, "upload_r2", upload)
    with pytest.raises(ValueError, match="regressed"):
        cli.run(tmp_path, limit=13, upload=True)
    assert path.read_bytes() == original
    assert image.read_bytes() == b"last-good-image"
    client.download.assert_not_called()
    upload.assert_not_called()
