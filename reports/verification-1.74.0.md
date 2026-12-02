# 1.74.0 — Prospective blue observations

December 2, 2026. Prepared locally; installed activation and actual new-sidebar verification pending. No public upload.

## Changes

Records two independent observation stages per market/model/version: first confirmed Ready blue, and first fresh blue with more than zero and at most 120 seconds remaining. A market first qualifying in that final window can belong to both overlapping cohorts. A late blue Tracking state is labeled separately; Tracking alone cannot create a first Ready activation. Every saved sample retains its original observed time, side, ask/bid, model probability, time remaining, underlying value, strike, settlement method and source/quote timestamps. These are displayed asks, not fills.

The logger and renderer share their existing assessment selection. Qualification thresholds, probability formulas, blue retention, fixed direction, badge and ordering are unchanged. The global sidebar watchlist records across sports, searches and list filters while the sidebar document is active. It does not invent earlier activations or reconstruct intervals while the sidebar was closed. First means first recorded Ready observation under this prospective recorder, not proof that a market never qualified before collection began.

Two small, immutable samples per market/model are added to the existing IndexedDB record. No schema migration or data clearing is needed. Deduplicated owner-only local messages acknowledge only committed writes. Failed writes retry the original captured sample and price with bounded backoff; retries older than five minutes are dropped rather than replaced by fabricated earlier timestamps. Existing forecasts, anchors, motion journals, outcomes, pending-result retries, unlimited count/age retention and sealed comparison evidence remain intact.

Existing confirmed settlement results score the recorded side. Pending, closed-only, unconfirmed, future-dated and unproven finalized results stay out of the win-rate denominator. First and final-two-minute stages and model identities are separate. History's existing collapsed Forecast checks area gets compact cohort counts/rates; main cards and controls have no new copy. The streaming `scripts/review-blue.js` reader reports original observed prices, probabilities, wins/losses, pending samples and independent settlement-window counts without fitting or promoting weights.

## Verification

- Final public package: **546 tests passed**, no failures/skips. Personal mocked suite: **120 passed**, no failures/skips. New regressions exercise both sides, renderer confirmation, wrong/stale/future/foreign observations, hidden/unavailable rows, immutable prices/times, final-window Tracking, exact 120-second crossing, lost-write recovery, archive restarts, strict outcomes, losses, distinct model cohorts, owner-only messages, search-independent collection, deduplicated retries and retained focus/card behavior. Existing pace, forecasting, chart, ordering, history and privacy regressions remain.
- Initial new integration checks caught a missing tab-sender exclusion and retry churn from multiple renders; both were fixed. A focus assertion needed an explicitly focused fixture. The personal fixture needed its required mocked storage dependency. None of these failures was presented as a successful live observation.
- Reviewed an existing 5,112-record history export with the streaming blue reader: **no recorded blue cohorts**. Historical high-confidence forecasts are not relabeled as blue signals. There is no trustworthy historical blue-specific win rate yet.
- Original model, forecast settings, API settings, frozen comparison and research-feature sources are unchanged. No live weights, keys, execution controls, provider caches or quotas were changed. The personal edition uses the same archive and blue scoring implementation, retaining its separate private capability without activating it. No new timer, provider endpoint, provider request, permission or order path was added.

## Installed verification pending

The existing sidebar was observed at approximately 12:33 PM ET on 15m → All with an asset search. Native reload attempts were interrupted by changing active-tab state. The background connector then explicitly rejected navigation to the extension-management page under its URL security policy; no alternate route was used after that rejection. The owned temporary blank tab was closed. Requested a manual reload, with the sidebar left open for verification.

**Not observed:** installed 1.74.0, a real new first-blue archive entry, a real final-two-minute entry, restart persistence of real blue entries, new History cohort rendering or confirmed outcomes for those entries. These are covered by fixtures but are not claimed as actual installed behavior. No working website tab was intentionally navigated or closed. Actual verification will be appended after activation.

## Package

Public ZIP SHA-256: `aaffd34c067922d4465f67bbc7a58165ad15b4d88963b938d5b2b10ae6f0740c`. Only public src is packaged; private configuration, raw exports, recovery assets and private execution modules stay ignored. Public audit passed for 199 indexed files and source-matched production ZIP contents. No push or remote release was performed.
