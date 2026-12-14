# Matchday 1.77.2 verification

2026-12-08. Sports feed recovery only. Model formulas/weights, API keys, trading controls, history archives and provider limits remain unchanged.

## Findings

The actual installed 1.77.1 Soccer → All panel displayed “Couldn’t load games. Try Refresh.” It subsequently recovered, showing 65 soccer cards, including entered and live matches. A later native snapshot showed “Couldn’t update scores. Showing the last update.” Subsequent successful check times advanced automatically. The worker's native Network panel then showed HTTP 200 score batches, portfolio reads and asset-chart requests, with no captured console errors. The earlier request's exact failure was not initially retained. After activation, the same empty-list symptom was captured with its error tooltip: “Kalshi returned an unreadable scoreboard.” A bounded GET for an unmatched historical ID returned HTTP 200 and exactly {"live_datas":null}. The score loader had treated this valid empty batch as a feed failure, rejecting other successfully loaded game data. Accepting the explicit null as an empty batch fixes this reproduced blocker; missing/wrong-type payloads still fail validation. No auth or provider outage is inferred from it. The existing “Native host has exited” extension error did not establish a score-feed cause.

Code review confirmed that the general sports board existed only in worker memory; after restart, a rejected discovery/score/market request could leave a new panel with no last-good board. A badge API failure could also reject an otherwise successful score read.

## Change

- Accept Kalshi's explicit null live_datas as an empty score batch, without discarding valid rows from other batches or inferring finished games. A regression combines a valid game batch with a null-only unmatched batch, and separately verifies that a missing live_datas property remains malformed.

- Retain one bounded public sports board in local storage. A failed read can recover it after worker restart, preserving the original fetchedAt, game receipt times, source times, match identity, market filters and known card/score facts. Recovery is limited to ten minutes; older, future-dated, invalid or oversized snapshots are rejected. No raw account data, keys, user weights, orders, portfolio holdings or private configuration are included in this cache.
- Recovered cards are explicitly delayed. Countdown and cached tennis winner estimates are withheld; shared delayed-data guards suppress current goal/point/winner projections. The footer retains the old check time. A compact delay status carries a bounded failure reason in its tooltip. The next normal successful request replaces stale state. No extra polling, provider, request, permission or retry loop was added.
- Snapshot writes are independent of the score response and tolerate storage failure. A confirmed successful empty board replaces the saved old board. Cosmetic badge failure cannot block successful game data. Snapshot recovery is not a confirmed match result or a new prediction-history observation.

## Checklist and tests

Reviewed persistent timestamps/caches, quota preservation, sports pace/filter/order, stale forecasts, original history/atomic archive, settings isolation, public/private split and actual-sidebar verification contracts in CHECKLIST.md. New regressions cover cold restart plus network failure, ordinary retries, final removal, bounded/expired/invalid snapshots, key/weight exclusion, storage and badge failure, rendered stale check time and clearing stale state on a fresh push.

Full public packaging passed 587 tests, with no failures/skips. The generated personal build passed 176 private regressions. Public index/ZIP audit passed 218 files; the ZIP matched the indexed public source. Installed personal files matched the private build manifest. Original model-source and local-configuration hashes were unchanged. No push, release upload, order or storage reset was performed. The production outage path will not be deliberately induced while the user is using the live sidebar. Fixture tests are not proof of an observed provider outage or its original cause.


## Actual installed verification

Native management UI showed the final 1.77.2 build enabled and its Reload was exercised after the corrected parser was rebuilt. Temporary management/DevTools tabs were closed, the working tabs were retained and Soccer → All was restored. Native controls occasionally timed out or refused actions while the user changed Brave; actions were re-derived from fresh state. No financial controls were used.

After the final activation, the actual All panel showed 74 loaded cards at 10:27:15 ET with a 10:27:13 successful check and no error. Soccer then retained 64 cards at each sampled check:

| Observation ET | Feed checked ET | Soccer cards | Load/update error |
|---|---|---:|---|
| 10:27:31 | 10:27:29 | 64 | none |
| 10:27:58 | 10:27:50 | 64 | none |
| 10:29:21 | 10:29:05 | 64 | none |

No manual Refresh was clicked during these final observations. Entered state remained visible for the remaining open soccer match. Shared Min / goal labels, score/clock, match events and compact card controls remained present. The earlier 75→74 All-card change occurred around a match finishing; a fixed card count is not required across confirmed match completion.

The full UI outage/restart recovery path was tested with fixtures, not deliberately forced against production while the user traded. Before the final parser reload, existing cards were also seen alongside an update error; this alone does not establish that the new persisted snapshot had been read. Do not count that as independent live proof of persistent recovery. Storage-full, ten-minute expiry and malformed-response recovery are regression evidence only. No new forecast accuracy or blue-signal settlement claim is made.
