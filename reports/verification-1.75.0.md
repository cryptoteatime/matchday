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

User reloaded the build. A read-only observation of the actual installed side panel showed History → Forecast checks: **Early 4/100 · Late 13/100 · Rounds 2/100**. Its export independently replayed exactly those 17 mature first-blue observations, assigned exclusively from original timestamps. The frozen plan/fingerprint matched, status was collecting, and automatic promotion/production changes were false. No invalid first observations or settlement labels were found in the fresh export. The five-minute maturity guard correctly excludes newer closed rounds from progress counts.

The export contained 5,420 archived markets. Compared with the earlier same-day export, all 5,224 earlier markets, 5,206 original first forecasts, 25,314 anchors and 43 prior blue-stage samples remained intact. A compact proof is retained privately; raw exports and local configuration are excluded from the repository. Metadata last-change time can precede later result writes when progress counts do not change; outcomes were validated against the actual export time.

The background browser connector still exposes top-level tabs rather than extension side panels. The user opened History/Forecast checks and exported through the actual sidebar. Native accessibility supplied read-only panel text; no browser clicks, tab navigation, setting changes, weights, keys or execution controls were used. This verifies installed collection and matching persisted data, not direct connector access to the side panel.

No completed prospective comparison is claimed: minimum three-day coverage cannot yet exist. Full ready-state scoring, delayed-final-outcome completion and a second post-upgrade reload remain unobserved live; fixture coverage is separate.

## December 4 offline follow-up

The original actual-sidebar export now contains a completed three-date blue timing comparison. The shipped replay validator reproduced its frozen inputs and scores. Details and personal results remain in ignored local research reports. No extension reload, production setting change or model adjustment was required.

The offline `review-blue.js` reader now also computes original-ask-to-confirmed-settlement quote returns, normalized to one contract per observation. Costs and payouts use the same settled-only sample; pending/invalid outcomes and 100-cent quotes do not contribute. Early/late first Ready, final-two-minute Ready/Tracking and model versions remain separate. This is quote research with unmeasured fees, slippage and fills; it contains no entry or exit execution or exit simulation.

Current verification: all 564 tests passed. New regressions check original held-side prices, winning/losing arithmetic, pending denominators, exact two-minute boundary, model and overlapping-stage separation, 100-cent exclusion, invalid/future outcomes, stale quotes and source immutability. Independent sums over the saved actual-sidebar export matched every return cohort's counts, quoted costs and confirmed payouts. All `src/` and installed files remain unchanged. No packaging or live UI change was made; a new sidebar return display was not added or claimed.
