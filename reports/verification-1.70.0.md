# 1.70.0 — Stoch RSI recording and full-hour warm-up

December 1, 2026. Local personal activation; public publication is separate.

## Change

New 15m forecast snapshots and immutable 30-second motion observations include prospective `stochRsi` evidence: version/parameters, %K/%D, zone, direction, previous values, slopes, crossover intervals, source/receipt times and available minute-history coverage. It uses the chart's shared calculator. Missing, stale, foreign, flat or insufficient data cannot become an available current observation. First forecasts, fixed-stage anchors and old journal buckets are never filled retrospectively. Existing archive storage, pending-result retries, exports and confirmed outcomes remain in place.

The display now uses a separate, bounded two-hour minute-close history to warm Stoch RSI before the visible hour. Native chart parsing retains exact observed minute closes; this avoids calculating older RSI from display extrema. Current/provisional raw points take precedence. Historical lead-in comes from the same asset and chart method on a validated prior-round Kalshi endpoint. Crypto requires historical identity and matching maturity; commodity history can instead prove a past interval with bounded `start_ms`/`end_ms`, matching asset/cadence/event and past observations. Actual commodity responses omit crypto's historical flag. Wider `2h`/`1d` requests observed during diagnosis still returned one hour and are not used.

Lead-in requests do not block the normal board response. They share existing request pacing, quota/cooldown handling and in-flight deduplication. Missing coverage is fetched once, then reused across rounds/restarts; an attempted fetch has a persistent 15-minute retry boundary. Closed-minute history is stored separately, with original timestamps and bounded assets/gaps. Quote-only updates retain unchanged chart identity. Minute history/gaps travel through delta messages, separately from full-resolution model inputs. The sidebar's existing byte-budget fallback preserves all cards; its smallest snapshot may omit indicator lead-in until the worker's persisted context returns.

No new visible controls/copy, trading behavior, live weights or API settings. Twelve configuration/model/archive files and all 15m probability/highlight algorithms remain byte-identical to 1.69.0. Existing EMA algorithms and live model price arrays are unchanged. Stoch RSI evidence is for later observational flip/continuation testing, not a promoted model filter or validated strategy.

## Automated evidence

- Final full packaging suite: **524 passed**, zero failures/skips. Personal mocked suite: **114 passed**, zero failures/skips. Earlier runs exposed an unchanged-chart identity regression and a metadata/future-point counting mismatch; both were corrected and are covered in the final pass.
- Tests cover nonblocking historical requests, positive crypto/commodity identity, foreign evidence rejection, persisted retry boundaries, provider rate limits, unchanged model output and source ages, accurate minute closes, gap handling, failed writes, restart reuse, full-hour warm-up, delta validation and bounded 80-card sidebar snapshots.
- Shared-calculator recording is checked for numeric values, coverage metadata, slopes/crossovers, future cutoffs, missing/stale evidence, preserved first/anchor samples, restart/export/confirmed settlement and no live orders/settings writes.
- Synthetic renderer: both Stoch RSI paths had 61 observed samples, starting near the left edge of the hour (`x≈9.1`, plot begins at 8); strip height remained 34px. Preview tab closed. Synthetic coverage does not establish installed feed coverage.

## Installed evidence

- Reloaded the same installed **Matchday Personal 1.70.0**, preserving installation/storage and provider retry state. Temporary management tabs were closed. The user continued changing working tabs/windows; unrelated website, call and recording controls were not operated.
- The first observed metal cards still had partial traces. Focused public API checks established the commodity metadata difference and missing historical observations over part of the requested interval. Acceptance now uses valid past commodity bounds; it does not fabricate a continuous trace across absent prices or bypass existing retry boundaries.
- Actual BTC search showed blue/pink Stoch RSI across the full hour, with 1h selected. Automatic checked times advanced **6:37:07 → 6:37:15 PM ET** while the line remained present. Temporary search was cleared. No manual feed Refresh was used for this check.
- A local export attempt exposed a pre-existing personal-edition assumption that every legacy record had an exits array. The ignored private exporter now defaults missing arrays to empty when serializing, without modifying stored records. Dedicated mocked regression passed. The public exporter already had this handling; no execution code was added publicly.
- After the final rebuild/reload, native History export saved successfully. Private local inspection confirmed `stoch-rsi-1` in both forecast snapshots and motion journals, numeric %K/%D, source times and observations with pre-hour warm-up. Source export and sanitized verification counts remain private; no raw history, credentials or personal screenshots are published. The source file was restricted to owner-only access.
- Restored the prior Forecasts settings tab, closed Settings, and returned to 15m → All with blank search. Checked time reached **6:45:07 PM ET**. Apply/Reset, API fields, execution controls and trading controls were not used.

## Package and limits

Public ZIP SHA-256: `8ccb6a22abab60419103fe728ddd1d4eb6c95e8996c2c3c2c575d531af47c3e3`. Final public audit passed for 191 indexed files, with no local credentials, personal paths or excluded exports. Packaging verified 65 production ZIP members against source. Only public source is distributable.

Continuous full-hour coverage is observed for BTC, not every asset. Real source gaps, flat RSI ranges and unavailable historical data can still shorten or omit traces; they are not backfilled with invented values. Initial observations may lack later-added coverage metadata; old samples remain immutable and future analyses must treat absent fields as unknown. Live restart persistence, provider 429 behavior and every crossover case were not reproduced in the installed browser; they have automated coverage. Sparse UI samples do not prove every frame is free from flashing. No conclusion about improved forecast accuracy or returns is claimed.
