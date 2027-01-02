from unittest.mock import Mock

import pytest
import requests

from wetmap_worker import dmi
from wetmap_worker.model import RadarItem


def response(status, retry_after=None):
    result = Mock(status_code=status, headers={"Retry-After": retry_after} if retry_after else {})
    if status >= 400:
        result.raise_for_status.side_effect = requests.HTTPError(response=result)
    return result


@pytest.mark.parametrize("header", ["invalid", "-5", "nan"])
def test_invalid_retry_after_does_not_break_bounded_recovery(monkeypatch, header):
    client = dmi.DmiClient("https://dmi.test")
    limited, success = response(429, header), response(200)
    client.session.get = Mock(side_effect=[limited, success])
    sleep = Mock()
    monkeypatch.setattr(dmi.time, "sleep", sleep)
    assert client._get("https://dmi.test/catalogue") is success
    assert client.session.get.call_count == 2
    assert 0 <= sleep.call_args.args[0] <= 30
    limited.close.assert_called_once()


def test_exhausted_rate_limit_never_sleeps_after_last_attempt(monkeypatch):
    client = dmi.DmiClient("https://dmi.test")
    limited = [response(429, "2") for _ in range(4)]
    client.session.get = Mock(side_effect=limited)
    sleep = Mock()
    monkeypatch.setattr(dmi.time, "sleep", sleep)
    with pytest.raises(RuntimeError):
        client._get("https://dmi.test/catalogue")
    assert client.session.get.call_count == 4
    assert sleep.call_count == 3
    for item in limited:
        item.close.assert_called_once()


def test_provider_wait_beyond_budget_stops_without_an_early_retry(monkeypatch):
    client = dmi.DmiClient("https://dmi.test")
    limited = response(429, "120")
    client.session.get = Mock(return_value=limited)
    sleep = Mock()
    monkeypatch.setattr(dmi.time, "sleep", sleep)
    with pytest.raises(RuntimeError):
        client._get("https://dmi.test/catalogue")
    client.session.get.assert_called_once()
    sleep.assert_not_called()
    limited.close.assert_called_once()


def test_interrupted_download_closes_response_and_preserves_last_good(tmp_path, monkeypatch):
    client = dmi.DmiClient("https://dmi.test")
    interrupted = response(200)

    def chunks(_size):
        yield b"partial"
        raise requests.ConnectionError("synthetic broken body")

    interrupted.iter_content = chunks
    monkeypatch.setattr(client, "_get", lambda *_a, **_k: interrupted)
    destination = tmp_path / "frame.h5"
    destination.write_bytes(b"last-good")
    with pytest.raises(requests.ConnectionError):
        client.download(
            RadarItem("frame", "2026-11-17T12:00:00Z", "https://dmi.test/frame"), destination
        )
    assert destination.read_bytes() == b"last-good"
    assert not destination.with_suffix(".part").exists()
    interrupted.close.assert_called_once()
