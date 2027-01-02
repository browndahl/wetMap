# ADR 0020 — Preserve sync state when restoration fails

Date: 2 January 2027. Status: implemented/tested locally; not deployed.

## Evidence

`cli.run` caught verification restore failures, continued generating a nowcast
and treated the forecast as new. This enabled publication of verification assets
built without restored state/history. Both history readers also treated malformed
existing JSON as empty history. These are locally reproduced defects, not proof
of the cause of the historical `quality-empty` incident.

Thirteen initial sync cases failed. The expanded 18-case suite uses the real
nowcast uploader against in-memory R2: a valid restore publishes normally;
transport, partial transfer, malformed state/history/gauges and scoring failure
preserve all five protected verification objects byte for byte while radar/point
products still publish.

## Decision

- Require a completed, parseable verification restore/scoring phase before
  publishing state, radar/gauge history, public quality or a verification cube.
  A later derived preparation exception also revokes that permission.
- Reject malformed existing ledgers, including missing/non-list `results` or
  non-object entries. Only an absent ledger starts empty.
- Keep observation-first publication and conservative derived weather behavior.
  Verification failures remain logged; the last public quality report can become
  stale rather than being replaced with an empty fresh report.
- Reject a catalogue whose newest observation predates the newest stored
  observation before download, image cleanup or manifest replacement.

No metric, promotion gate, cohort rule, history limit, storage format or privacy
policy changes. No production history is repaired, rescored, deleted or downloaded.

## Alternatives and trade-offs

Stopping all derived products on restore failure would unnecessarily withhold
useful weather. Starting an empty ledger loses evidence. Retrying whole
publication adds writes/races without restoring missing input. Reuse the existing
uploader exclusion flag instead of adding keys or a transaction service.

Multi-object uploads remain non-atomic: independent upload failure stays visible.
Malformed remote history now requires investigation rather than silent reset.
Successful subsequent restoration permits normal verification publication.

## Verification, rollout and rollback

See [the health report](../HEALTH_CHECK_2027-01-02.md). Fault injection is local
and mocked. Shipping requires a reviewed candidate and existing exact-commit
CI/security gates. No deployment, dispatch, history rewrite or production fault
injection occurred. After release, observe normal scheduled restore/publication
stages and quality freshness; provider/queue reliability is not guaranteed.

A revert requires no migration, but restores the known history-loss failure mode.
Prefer targeted follow-up over reverting these protections.
