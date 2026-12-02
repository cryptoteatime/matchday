# 1.73.0 — Durable 15m history

December 2, 2026. Local personal activation; no public upload.

## Changes

Removed the 5,000-record and 90-day automatic deletion rules from the 15m archive. Existing first forecasts, per-model checkpoints, journals, confirmed outcomes, legacy fields and pending-result deadlines remain intact. IndexedDB v3 adds a separate comparison-evidence store; the v2 upgrade does not rebuild or rewrite either existing store. The earlier v1 pending-index migration still runs atomically.

Completed automatic comparisons save compact original source records before marking the report ready. Immutable evidence survives archive growth and worker restarts, and is included only in full history exports. The offline reader replays the original cohort at its original completion time and checks its hash, coverage, scored result and any overlapping retained source records. No candidate fitting or automatic promotion is added. A failed metadata write remains retryable at a later completion time without overwriting earlier evidence.

Summary and comparison reads can project the required original fields while reading one IndexedDB record at a time. The existing raw research/export interface still includes full motion, EMA and Stoch RSI evidence. The comparison CLI streams large exports record by record, avoiding V8's single-string size limit; source timestamps and probability values are preserved.

The public package contains only src. The personal overlay uses the same archive implementation. A private one-time local recovery validated an existing saved export against the original completed comparison, then restored its exact replay inputs into the separate evidence store. This did not reconstruct deleted raw journals, overwrite current forecasts or change comparison metadata. No raw exports or recovery assets are published.

## Verification

- Final full package: **540 public tests passed**. Personal mocked suite: **116 passed**. New regressions cover more than 5,000 records, records older than 90 days, restarts, additive v2 upgrade, unchanged pending deadlines, aborted evidence writes, immutable keys, ready-state persistence failures, recovery from exact original inputs, rejected tampering and large-export chunk boundaries.
- The initial full run caught four research-interface failures after an overbroad compact-read change. Corrected by retaining the original raw interface and adding a separate compact comparison path. Existing EMA, motion and Stoch RSI regressions remain unchanged and pass.
- An existing 543,418,281-byte export was successfully read with the new streaming reader. An original saved comparison export reproduced the saved cohort hash and scored report before recovery was prepared. No later data replaced that cohort.
- Saved a fresh pre-update backup through the actual installed sidebar. Reloaded the same installed extension ID and directory through its own temporary management tab. Observed **Matchday Personal 1.73.0**; the temporary tab was closed without operating the user's website or video.
- Actual History displayed **5,112 total markets** and **comparison ready** at approximately **12:15 PM ET**. Exported the migrated archive through the actual sidebar and verified all **5,084 original records** remained, including **5,066 first forecasts** and **24,642 checkpoints**. All **5,056 already-settled records** were structurally identical in full, and every original confirmed outcome was unchanged. Twenty-eight new records were appended.
- The actual new export includes **1,889 frozen comparison input records**. Offline replay matched the exact original cohort hash, coverage, completion timestamp and scored result. The saved comparison metadata itself is unchanged. The private recovery routine makes no provider request and skips recovery once matching evidence exists.
- Restored General as the saved settings section, closed Settings and returned the sidebar to **15m → All**, blank search. No weight, API, key, execution or provider-cache setting was changed. No orders were requested. No new permissions, provider endpoints or polling cadence were added.

## Limits

Unlimited retention here means no application count/age deletion, not unlimited disk capacity. Browser-data clearing/uninstall and device storage exhaustion remain outside this guarantee; exports remain useful backups. Previously pruned raw journals are not claimed recovered; the original comparison proof was recovered from an existing verified export. More-than-90-day longevity and storage exhaustion were exercised with fixtures, not by waiting months or filling the live browser disk. No new forecast accuracy claim follows from this retention change.

The recent exploratory **99.1%** figure refers to forecasts with at least 95% estimated favorite probability at the roughly two-minutes-remaining checkpoint: **2,241 wins out of 2,262**, with 21 losses. It was not a blue-card-only cohort, not observations after a settlement window and not an entry-profitability measurement. Highlight eligibility has separate quote/freshness/confirmation checks; blue can also qualify earlier. Live weights remain unchanged.

## Package

Public ZIP SHA-256: `5b0e5b8637aaf14a1091afe2ff57a48a6fee83b5a305abac34150c59e4c9abb3`. Final audit passed for 196 indexed files and source-matched production ZIP contents. Personal credentials, local configuration, recovery material and raw exports stay ignored. No remote publish or push was performed.
