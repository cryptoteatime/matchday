# 1.69.0 — always-open Stoch RSI

December 1, 2026. Local activation; public publication is separate.

## Change

Replaced the optional RSI strip with an always-visible Stoch RSI strip. A blue %K value remains beside its label, with blue %K and pink %D lines and 80/20 guides. Removed the toggle rather than adding a chevron to a permanent display. The existing 34px strip, price chart, right-gutter labels and 15m/30m/1h zoom remain. Zoom preferences still persist per asset; obsolete saved RSI visibility flags are ignored without an installation-time storage write.

Display calculation: Wilder RSI 14 on available one-minute closes, a 14-RSI-value range, three-value %K smoothing and three-value %D smoothing. The current minute is provisional. Missing minutes/known gaps restart RSI warm-up; discontinuous RSI samples reset stochastic smoothing. Flat RSI ranges and insufficient coverage do not fabricate a number. Missing %D stays absent until its smoothing window is available. [Calculation and parameter reference](https://www.tradingview.com/support/solutions/43000502333-stochastic-rsi-stoch-rsi/).

Uses existing source arrays and memoized indicator results only: no extra feed request, timer, model input, archive field or strategy change. Twelve model/config/archive files remain byte-identical to 1.68.0; original EMA, RSI and research-series functions are unchanged. Live weights and API settings were not edited.

## Evidence

- Final full package: **515 tests passed**, zero failures/skips. Personal mocked suite: **112 passed**, zero failures/skips. The initial affected run exposed three obsolete assertions counting every SVG as a price chart; these now independently count price and indicator charts, retaining cache/availability coverage.
- Known stochastic range/%K/%D examples, smoothing warm-up, gap resets, flat/invalid inputs, caching and unchanged source/model output are covered. Rendered tests assert a blue numeric value, no toggle, both lines, no added feed requests, legacy visibility-flag handling, retained chart/value/card/focus/scroll nodes during pushes, persistent zoom, sidebar reopening and round replacement.
- Synthetic renderer inspection found zero visibility toggles, a blue value (`rgb(104, 189, 255)`) and two paths in every 34px strip, with no document overflow. The preview screenshot was scaled and is not used as a narrow-layout pixel proof. Temporary preview tab closed and viewport override reset.
- Reloaded only the existing Matchday management card; the installed edition showed **Matchday Personal 1.69.0** and Reloaded. Retained its original path/ID and browser storage. Restored the user's original market tab and opened 15m → All. The user subsequently changed their working website; their latest view was left alone.
- Actual native text and screenshot showed always-visible Stoch RSI, blue values, blue/pink lines, 80/20 guides, compact zoom and range labels. Natural Gas displayed 48 and Brent 88; Brent updated to 89 without a manual Refresh. Checked times advanced **5:25:01 → 5:25:12 PM ET**. No trade, API field, forecast Apply/Reset or unrelated website control was used. Personal-session screenshots are not published.
- Public ZIP SHA-256: `f2c5fc947482a9167c0d4c21b3a388761a0d2548b73d208e00db79360159806c`. Final indexed-source audit passed: 189 indexed files and 65 source-matched ZIP members. Private build/configuration, raw exports and execution code remain outside the public package.

## Limits

Actual flat-range/missing-coverage and restart/rollover cases were not reproduced in the installed browser; they have automated coverage. Sparse live samples do not prove every update frame is free from flashing. This display addition makes no new claim about calibrated forecasts, strategy performance or improved trade outcomes.
