# Matchday maintenance

- The public Matchday source in `src/` is a read-only aid. Do not add order endpoints, trading-key imports, entry/exit automation or paper-exit simulation. Keep verified read-only portfolio tracking and forecast research. Preserve legacy archives without activating old execution settings. The personal installed build in ignored `extension/` and ignored `.private/` may retain user-authorized private exit capability; never publish those files, enable live exits during maintenance or change keys/weights. Package only `src/`.

- Soccer and hockey cards must display **Min / goal** (elapsed minutes divided by total goals). At zero goals show `—`. Football stays `pts/min`. Keep this shared contract in `MatchdaySports.paceDisplay`; the forecast models still consume per-minute rates internally.
- Preserve the pace contract and rendered-sidebar regression tests when changing card layouts, score normalization or feeds. Run `npm test` before packaging an update.
- Preserve persistent feed caches, original freshness timestamps, quota counters and provider cooldowns across worker restarts and extension reloads. Only fetch missing or expired data; never clear storage to activate an update.
- Keep private local configuration, credentials and raw prediction exports out of distributable packages. Do not change production model weights merely to fit a small recorded sample.
- Prediction history uses a separate IndexedDB archive. Preserve first forecasts, fixed-stage anchors, pending-result retries and atomic writes across restarts. Never treat a model goal range as calibrated confidence; keep retrospective range replays distinct from intervals actually recorded/displayed.

- Keep product copy and replies concise. Do not add explanatory headers that restate sorting, controls, polling or obvious behavior. Prefer the controls themselves and compact operational status; avoid UI bloat.
- Use `CHECKLIST.md` after every logical edit. Verify affected contracts with their mapped regressions; before releasing run the full packaging checks and observe affected behavior in the actual sidebar. Record current evidence and unobserved live cases in a versioned verification report. Never claim all live behavior was observed from tests alone.
