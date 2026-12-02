# Matchday 1.75.0 verification

## Change

Automatic prospective comparison of disjoint first-blue timing cohorts: more than 120 seconds remaining versus 120 seconds or less. Uses the frozen blue-timing-plan-1.json boundary and coverage gates. Original first Ready only, exact ask strictly below 100 cents, default model only; later Tracking never determines membership. Earlier history remains available but is excluded from this prospective cohort.

Selection freezes the earliest mature window prefix meeting observation coverage, independent of settlement labels. All selected outcomes must resolve before scoring. Delayed outcomes cannot be dropped or replaced. Immutable selection/result evidence supports export replay. Window/hour block comparisons and per-asset rows are descriptive, not profit or causal estimates; all-win/all-loss groups do not receive a misleading zero-width bootstrap interval. No promotion of weights.

IndexedDB v4 adds only a blue-first marker store, backfilled once. Original rounds, retry deadlines and frozen evidence are preserved. New markers commit atomically with research records. Subsequent review reads only marked rows or notified IDs; the existing collector tick supplies retries. No new timers or provider requests.

## Checks

- Public packaging suite: 561 tests passed. Personal suite: 123 passed.
- Tested exact boundary, disjoint groups, early losses without later requalification, freshness/model/identity exclusions and 100-cent rejection.
- Tested coverage across rounds, hour blocks and dates, outcome-independent selection, pending resolution, restart/retry, immutable evidence replay and tamper rejection.
- Tested additive/backfill migration, interrupted-upgrade rollback, atomic marker failure, indexed reads and post-commit notifications.
- Rendered History collecting/pending/ready states retain compact copy and do not write weights/API settings. Worker wiring reuses the existing collector with no added requests.
- Forecast, qualifier, sports-model and live-weight source files match the previous revision. Private execution and credential settings were not changed or enabled. Public package contains source only.

- Public index/ZIP audit passed: 204 indexed files, no private credentials or excluded exports. ZIP SHA-256: `b7c9e259f8814b6b2752736f7d88a9cbcff73fc02ef6453382801b176f5d8274`. Ten model/configuration/qualification sources match the previous revision; public/private archive implementations are identical.

## Actual sidebar

Pre-activation read observed the existing actual 15m sidebar updating normally. New 1.75.0 runtime activation, real v4 migration and automatic History collection remain pending reload. No completed prospective comparison is claimed: the minimum three-day coverage cannot yet exist. Fixture readiness is not live evidence.
