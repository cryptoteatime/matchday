# Matchday 1.77.3 verification

2026-12-08. Compact offline forecast checks only. No live weight, model, signal, strategy, API key, polling cadence or order control changed.

The prior full history export failed with a large archive. This change adds Export checks inside the existing collapsed History → Forecast checks section. It reads compact original first forecasts, fixed-stage anchors, model versions, blue observations and settlement evidence through the existing archive cursor, then the existing owner-only pull-driven port. Large motion journals, raw tapes and private execution fields are omitted from this explicitly labeled forecast-checks file. The independent full-history export remains; no source record, pending retry or sealed comparison is rewritten. No provider request is needed for this export.

The export mode is allowlisted and pinned for a connection. Existing full exports and caller isolation remain. Compact first/anchor samples preserve original scalar precision/timestamps/quotes and version separation. Blue samples preserve exact original side, mode, probability and prices. Public/private split remains. The personal overlay now uses the existing compact cursor for History summaries, retaining the original private simulated-exit count and profit totals through a minimal projection; full private exports and authorized private capability remain unchanged. No exit is enabled during maintenance.

The offline review groups original fixed checkpoints by model, asset and stage, and prices original first Ready blues separately from final-two-minute Ready observations and Tracking. Invalid/future/stale blue signals, 100-cent observations and unconfirmed outcomes cannot enter entry returns. Returns assume one contract at the recorded ask held to settlement and exclude fees/slippage/fills. Hour-block bootstrap intervals preserve shared-window dependence descriptively. No fitting or automatic model promotion is introduced.

Reviewed CHECKLIST.md contracts for original history/atomic writes, exact blue quotes, source freshness, distinct cohorts, bounded export transport, API/cache/settings preservation, public read-only scope and actual sidebar verification. Raw exports and result inputs remain private.

## Completed checks

- Final source-only package: 591 public tests passed, including original-price calculations, model-implied versus realized returns, separate overlapping cohorts and all-win interval suppression. Personal overlay: 176 tests passed. Compact/full port isolation and summary compatibility are covered.
- Actual installed 1.77.3 History → Forecast checks → Export checks was exercised in Brave. Computer use completed its Save dialog promptly. A fresh parseable compact export was saved; original forecast/model/blue price fields and native settlement evidence were present. It avoided the earlier full-history export failure. No provider fetch, archive reset or settings change was needed.
- Independent Python calculations reproduced current-model original first-blue identities, exact quote cost, confidence/wins and high-confidence fixed-checkpoint counts from the actual export. Model implementations and personal local configuration hashes match the pre-task preservation snapshot. Detailed personal performance results stay ignored/private.
- Actual sidebar was restored to 15m → All with its original BTC search and 30-minute chart. The fresh accessibility state showed those selections, updating quote/model/chart and a current checked timestamp; no export dialog remained. Website order/cash-out controls were untouched.
- Public ZIP/index privacy audit and packaging checks completed. Only public `src/` is distributable; personal files, credentials and raw research exports remain excluded.

## Limits

This verifies the real compact export and return arithmetic, not future predictive accuracy, actual fills, or profitability. No new live signal or trade was created to verify it. Statistical slices are descriptive, correlated and sometimes small; all-win/all-loss bootstrap cells have no intervals. The late private mock-archive compatibility guard was rebuilt and tested after the installed export; the actual IndexedDB path observed during that export is unchanged. Disk/privacy hashes and source tests do not imply that every unrelated live behavior was re-observed.
