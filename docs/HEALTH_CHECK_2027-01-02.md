# WetMap health check — 2 January 2027

**Local fixes verified; production rollout not performed.** Six public live
checks passed at 11:20:09 UTC. This is a bounded engineering health check,
not completion of the master acceptance programme or a long-term uptime claim.

## Scope and baseline

Inspected the governing master/system documents, dated handoff, current
findings/risks, all seven Actions workflows, Python ingestion/publication,
verification restoration, edge monitoring/scheduler, browser queries/PWA and
portable API health code. The current owner request explicitly includes fixes;
confirmed local implementation followed baseline without a second approval stop.

Local branch `codex/ui-review-fixes`, HEAD `32e50f8`, already contained uncommitted
UI, edge CPU and audit work, which was preserved. GitHub main was `2d8b25b`:
three commits ahead and one behind local HEAD, merge base `0d653e1`, including
PRs #67–69. This checkout is not a clean main release candidate. No reset, stash,
rebase, merge, commit or push occurred. Tests cover the resulting local working
tree, including the preserved changes, not only this task's edits.

Data flow remains DMI catalogue/HDF5 → Python Actions processing → observation-first
R2 publication → derived nowcast/verification → edge/cache → browser/PWA, with
independent radar recovery, push and monitoring cron tasks. Forecast gates,
science colors, time semantics, retained-history limits and privacy are unchanged.
No new dependency/service, paid plan or extra background polling was added.

## Historical failures: facts and limits

The initial latest-60 inventory contained 42 successful radar and 18 successful
synthetic runs. Separately inspected the latest 40 failed runs and nine selected
failure logs. The failed-run query is not a denominator for uptime/failure rates.
Raw logs were not exported into the repository.

| Run | Evidence | Classification and limit |
| --- | --- | --- |
| [53250828345](https://github.com/browndahl/wetMap/actions/runs/53250828345) | 2 Jan: processing completed; observation 04:25 UTC was 30.4 minutes old | Source non-advancement confirmed; why it was delayed remains unknown. Handoff reported `monitor-unavailable`. |
| [53251519266](https://github.com/browndahl/wetMap/actions/runs/53251519266) | 2 Jan: processing completed; same observation was 37.6 minutes old | Correct freshness failure, not failed upload. Historical handoff HTTP/transport cause is unknown. |
| [53250925925](https://github.com/browndahl/wetMap/actions/runs/53250925925) | 2 Jan: radar source-delayed, performance radar-unavailable; other four checks passed | Real stale-data incident; alert must remain. |
| [53159075882](https://github.com/browndahl/wetMap/actions/runs/53159075882) | 1 Jan: quality-empty; 24,820 report bytes and retained hash | Empty quality confirmed. Responsibility of the restore defect below is unproven. |
| [52460968937](https://github.com/browndahl/wetMap/actions/runs/52460968937) | 29 Dec: radar source-delayed; other five checks passed | Historical source delay, not a current ingestion-stall claim. |
| [52375194616](https://github.com/browndahl/wetMap/actions/runs/52375194616) | 28 Dec: checkout exceeded one minute | GitHub/runner setup failed before application processing. |
| [49370298723](https://github.com/browndahl/wetMap/actions/runs/49370298723) | 14 Dec: Python setup exceeded one minute | Setup failure, separate from radar computation. |
| [49012740849](https://github.com/browndahl/wetMap/actions/runs/49012740849) | 12 Dec: four-minute processing timeout; last started stage nowcast-publish | Publication-stage stall; exact upload/transport cause unknown. |
| [47959410653](https://github.com/browndahl/wetMap/actions/runs/47959410653) | 8 Dec: R2 PutObject InternalError during nowcast publication after SDK retry exhaustion | Provider/storage failure; no unbounded retry added. |

Handoff claims about unreliable provider scheduling remain historical evidence.
A currently stuck source or permanently failing setup is not established by this
snapshot. Cache-free Python setup and observation-first publication are confirmed
in current source/logs. Current deploy source includes exact-SHA CI/security gates,
so the older claim that deploy has no gate is obsolete. Production-backed staging
remains confirmed; no remote chaos/load test was run. Account branch/environment
protection was not rechecked. This does not re-audit every old handoff finding.

## Confirmed defects and local corrections

| ID / severity | Root cause and evidence | Correction and verification |
| --- | --- | --- |
| H01 P1 correctness/stability | `cli.py:169` continued after restore failure; a new forecast enabled verification uploads without complete restored input. History readers silently reset malformed JSON. | ADR 0020: require successful restore/scoring; reject malformed ledgers. Initial 13 sync cases failed; expanded 18-case suite passes with actual uploader/in-memory storage. Failure preserves history/report/state/cube bytes; normal restore publishes successfully. |
| H02 P1 correctness | `cli.py:98`: a nonempty regressed catalogue could replace a newer manifest and prune its local image. | Compare UTC latest source/stored observation before mutation. Regression preserves exact manifest/image bytes and performs no download/upload; normal incremental publication still passes. |
| H03 P1 stability | `apps/web/src/api.ts:16`: no overall read deadline; fetch/body stall could block query refresh. Radar catch started fallback after caller cancellation. | 20-second deadline through body completion, forwarded cancellation and cleanup, no fallback after caller abort. Six API regressions pass; existing retry counts/polling intervals remain unchanged. |
| H04 P1 correctness | `App.tsx:104`: keepPreviousData displayed the previous city's hourly table under the new city's heading; only headline temperature was protected. | Remove cross-location placeholder, retain coordinate query caches. Expanded location-switch regression proves old hourly data disappears until the new response. |
| H05 P2 stability/provider limits | `dmi.py:20`: malformed/negative/nonfinite Retry-After broke retries; waits above 30 seconds were shortened; fourth 429 still slept. Broken streams leaked response/partial file. | Tolerate bad headers, parse HTTP dates, stop when provider wait exceeds budget, avoid final sleep, close responses. Interrupted download preserves existing target/removes .part. Six mocked transport regressions pass. |
| H06 P2 observability | `.github/scripts/check_freshness.py:114`: monitor-unavailable hid HTTP versus transport rejection. | Preserve handoff/failure policy; add static failure kind and available HTTP status. Two initial diagnostic assertions failed; eight focused diagnostics pass. No raw body/URL/error logging. |
| H07 P2 accessibility | English UI retained html lang=da, reproduced in browser. | App synchronizes document language with locale. Toggle regression fails before/passes after; browser DOM confirms en. |
| H08 P2 correctness | Portable .NET readiness checked manifest filesystem mtime, so a newly written stale/invalid manifest looked ready. | Parse/validate actual UTC observations; preserve existing 20-minute local threshold. Twelve failing baseline cases; 14 health cases and full 19-test API suite verified after fix. |

The two API-stall test mocks were corrected to tolerate an absent signal before
recording the final failing baseline. That baseline has six failed expectations,
no unhandled errors. The language test seeds the real page's Danish language
before reproducing the English mismatch. Harness corrections are not product fixes.

## Interface scope and coverage

Used better-interface and its six owning skills/references for main entry →
radar/location forecast, loading/unavailable states and basic mobile settings.
Stack/conventions: React/TypeScript/Vite, existing CSS/Tailwind 4, shared OKLCH,
Lucide; AGENTS/master/system/TESTING, ADRs 0006–0008/0013 and skill integration.
No redesign, palette migration, scratch application route or new primitive.

| Domain | Evidence inspected | Result |
| --- | --- | --- |
| Accessibility | App, LocationSearch, ForecastRecovery, WeatherMap tests; keyboard Enter disclosure, Tab to quality; 320px controls/names/focus | Main inspected controls have names and a visible 3px explicit focus outline. Full screen-reader/zoom matrix Not verified. |
| Layout | Actual 1280×720 and 320×740 normal/error views, DA/EN, existing dock styles | No document horizontal overflow at normal text size in sampled states: scrollWidth equals viewport. 200% zoom/enlarged-text dock risk Not verified. |
| Writing | Both locales, loading/empty/error strings, coordinate switch | H04 fixed; failed weather displays unavailable/retry rather than dry. |
| Typography | Computed 16px mobile search, existing tabular temperature/time rules, document language | H07 fixed. Wrapper normal numeric style is not a finding: numeric child already uses tabular figures. |
| Colors | Computed foreground/background/opacity on visible dark unavailable/retry/focus controls and opaque panel ancestors | Sampled pairs below pass; other surfaces/themes/radar backgrounds Not verified. |
| UI | Existing surfaces/Lucide controls, disclosure/loading/error states, source motion guards | No additional polish defect established. Actual OS reduced motion/animation replay Not verified. |

### Interface findings

| Severity | Domain | Location | Before | After | Why |
| --- | --- | --- | --- | --- | --- |
| HIGH | Writing | apps/web/src/App.tsx:104 | Previous location's hourly data beneath new location heading | No cross-location placeholder; regression checks absence/new response | Prevent misleading point forecasts. Fixed locally. |
| MEDIUM | Typography | apps/web/src/App.tsx:185 | English page retained Danish document language | Locale effect updates document language | Correct pronunciation/metadata, WCAG 3.1.1. Fixed locally. |

### Interface verification

Browser used local Vite with loopback mocked weather. MapLibre rendered with
ordinary external basemap tile reads. Checked normal/expanded forecast, narrow
settings, DA/EN labels, native accessible names, Tab focus and Enter disclosure.
Local weather 503 displayed unavailable/manual retry; removing the local fault
restored weather through the existing refresh path. Automated regressions cover
retry isolation and location switching. Viewport override was reset afterward.

Computed visible colors converted OKLCH → linear sRGB; translucent button composed
in encoded sRGB over measured opaque panel. Muted error/panel: **8.188:1** versus
4.5:1 required. Retry label/composed button: **14.418:1** versus 4.5:1. Focus/panel:
**9.638:1** versus 3:1. Sampled rendered pairs, not a full contrast audit; no colors
changed. Physical iPhone, Safari/Firefox matrix, screen-reader speech, real 200%
zoom, actual OS reduced motion and long-session map FPS/memory are Not verified.

**Approve** for inspected main-flow source and normal-size rendered states after
local fixes. This does not approve unverified zoom/motion/screen-reader cases
or declare every application surface reviewed.

## Test evidence

All commands ran locally; no new test skipped or assertion weakened.

| Area | Command | Result |
| --- | --- | --- |
| Web | pnpm --filter @wetmap/web run lint / typecheck / test / build | PASS; 59 tests |
| Worker | .venv/bin/ruff check apps/worker; .venv/bin/python -m pytest apps/worker/tests | PASS; 158 tests |
| Monitoring/workflow | .venv/bin/python -m unittest discover -s .github/scripts -p 'test_*.py' | PASS; 59 tests |
| Edge | pnpm --filter @wetmap/edge run lint / typecheck / test / build | PASS; 149 tests; existing opt-in CPU diagnostic skipped |
| Shared | pnpm --filter @wetmap/shared run lint / typecheck / test / build | PASS; 2 tests |
| Release planner | npm test --prefix tools/release-plan | PASS; 53 tests, no publisher |
| Portable API | Temporary .NET SDK: dotnet test apps/api.tests/WetMap.Api.Tests.csproj --no-restore --configuration Release | PASS; 19 tests, including 14 health-check cases |

Total **499 passing tests**, one existing opt-in diagnostic not run. Initial local
baseline: 52 web / 134 worker / 58 scripts / 149 edge / 2 shared; release planner
was first run at final validation. These are not new independent raw-data scores.

Entry gzip **100,150/110,000 bytes** (baseline 100,033; +117). Lazy map
292,226/320,000; map worker 147,628/170,000. Existing MapLibre >500KB warning
remains; budgets unchanged. Edge build is Wrangler dry run. No new GitHub CI,
security scan, container build, workflow dispatch or release was started.

Public probe: `PUBLIC_URL=https://wetmap.pages.dev API_URL=https://wetmap-api.wetmap-edge.workers.dev .venv/bin/python .github/scripts/operations_probe.py --dry-run`.
At 11:20:09 UTC all six passed: web 216ms, API 139ms, radar 364ms, quality 276ms,
performance check 1149ms, scheduler 176ms. Point cache: MISS 569ms, HIT 74ms, CPH.
Individual samples, **not p50/p95**. No authenticated report/incident submitted.

## Open risks and release boundary

- GitHub setup/queue delays, DMI non-advancement and R2 failure remain external
  risks. Workflow deadlines, strict 25-minute freshness gate and unhealthy 503
  behavior were not relaxed to make jobs green.
- Portable .NET readiness is fixed and its complete 19-test suite is verified.
  The initial missing-SDK blocker was resolved with Microsoft's [official temporary
  install script](https://learn.microsoft.com/en-us/dotnet/core/tools/dotnet-install-script),
  SDK 10.0.405 under /tmp, without changing system PATH; telemetry was disabled.
  Test-runner loopback communication needed sandbox permission. Docker daemon
  remains unavailable, so container-image builds were not verified.
- Workers CPU/actual plan and R2 billed quota compliance were not re-measured.
  Existing FREE_TIER/RISKS limits remain unresolved. PUBLIC repo visibility was
  rechecked; no billing/account/lifecycle mutation or new service occurred.
- Full independent probability/raw-data acceptance and physical-device push
  remain unverified. Existing shadow isolation/gates remain unchanged.
- Shipping requires reconciling preserved dirty branch/main, review and normal
  exact-commit CI/security/deploy. No production write, dispatch, merge or deploy
  occurred. Prevention does not restore historically lost verification data.

## Merge/deploy preflight — owner approved

The owner explicitly approved merge, deployment and production checks after the
initial report. A separate clean worktree branches from main2d8b25b; it carries
only H01–H08 and their tests/docs. Previously merged UI/dry-window/edge changes
remain as main already contains them. Unrelated local probability-audit tools,
skill integration and handoff files remain outside this release.

Release-candidate validation: 490 passing tests (59 web,149 edge,149 worker,59
monitor scripts,2 shared,53 planner,19 portable API); one unchanged opt-in CPU
diagnostic. The initial499 includes nine tests for the separate unmerged archived
probability-audit tool; no committed test was removed/skipped to reach490.
Fresh frozen-lockfile install used pnpm10.34.6 and Node22.22.3, matching CI's
pnpm/Node major. Full pnpm check, Ruff, Python/scripts/planner and .NET pass.
The first attempt to reuse dependencies hit worktree-link/Node24 harness errors;
these were resolved with clean pinned dependencies and Node22, not code/test edits.
Bundle bytes remain100150/292226/147628 within unchanged budgets. Docker builds
and security scans must pass in CI before merge; deployment uses normal exact-SHA
gates. Release/tag planner remains disabled; no publisher is enabled.

Read-only predeploy probe at12:03:17 UTC: all six checks pass, point cache
MISS319ms/HIT74ms. These are individual samples, not latency percentiles.
Actual merge/deploy IDs and subsequent production evidence are recorded after
those operations, not assumed by this preflight.
