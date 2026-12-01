# 1.67.0 — chart range context

December 1, 2026. Activated locally in the existing personal installation. Public source remains a read-only aid; publication is separate.

## Change

The 15m chart now shades the upper half of its available last-hour price range as Premium and the lower half as Discount, separated by a 50% equilibrium line. Small markers identify the observed high/low and at most three crossings of the current midpoint. Hover text supplies the basis and observed times. No additional panel, card height, feed request, timer, persisted payload, model input or trading signal was added. MACD and RSI were not added.

This is rolling range context, not confirmed swing structure. The range and midpoint can move as observations enter or leave the displayed hour; crossing markers are retrospective relative to the current midpoint, not prospectively recorded signals. Missing intervals are not interpolated into crossing evidence. Flat or insufficient ranges omit the overlay. Shading covers only the available observation span.

## Automated and synthetic evidence

- Affected regression suite: **120 passed**, zero failures/skips. Range calculations, bounds, duplicate/invalid observations, gaps, future ticks, missing strike, foreign event rejection and source immutability are covered. Rendered updates preserve range groups, price path, card, focus and scroll identity through fresh and missing-feed responses.
- Full packaging suite: **511 passed**, zero failures/skips. Separate personal edition mocked suite: **111 passed**, zero failures/skips. No real orders or execution-setting changes were used for verification.
- Thirteen model, parameter, indicator and archive/research files remain byte-identical to 1.66.0: fifteen, forecast-controls, fifteen-indicators, sports, soccer-model, hockey-model, tennis, forecast, prediction-log, prediction-archive, sports-research, sports-research-plan and research-review. Weights, forecast rules, recording and frozen comparison gates are unchanged.
- Synthetic production-renderer preview inspected at 420px and 360px: chart remains 76px high, three price/EMA paths, two range fills and no horizontal overflow. Markers are bounded to five. Temporary preview tab was closed and viewport override reset. Synthetic checks are not installed-browser evidence.
- Public ZIP: 65 source-matched production files, SHA-256 `672e064aef9df9f416c090a9139b002dea981db796598638a9ecd05f3cd50819`. Final public indexed-source audit passed: 187 indexed files and 65 ZIP members matching indexed production source. Private installation, credentials, exports and exit code are excluded.

## Actual installed sidebar

- Native Brave access worked. Settings → History showed no ready sports comparison. No sports export, results-refresh request or reviewed checkpoint was created; existing per-sport gates remain in force. Personal counters are retained only locally.
- Reloaded only Matchday through the existing Extensions page. Its existing installation showed **Matchday Personal 1.67.0** and Reloaded. Browser storage was not reset. Restored the user's currently selected market tab, reopened the sidebar and selected 15m → All with blank search. No trading control, API field, Apply, Reset or execution control was touched.
- Actual accessibility labels included the premium/discount range. Native screenshots visibly showed the shaded halves, EQ, high/low markers, existing EMA lines, strike and current price on Natural Gas, Silver and Brent charts. Automatic checked times advanced **4:26:59 → 4:27:05 → 4:27:09 PM ET**, with overlays retained. No manual feed Refresh was used.
- Sparse screenshots do not prove the absence of every transient frame. The visible top-of-list order changed while at the top, consistent with the existing dynamic rank behavior; this is not a new claim of fixed ordering. The overlay does not alter ranking. Scrolled/focused stability has rendered regression coverage, but was not newly reproduced live in this change.
- No personal-session screenshots are published. No live weights or API settings were edited.

## Limits

Flat ranges, source gaps, missing strikes and narrow layout were exercised synthetically, not all reproduced in the installed sidebar. No claim of calibrated forecast accuracy, improved returns, confirmed support/resistance or a new predictive strategy is made. Sports cohorts remain collecting; they were not reviewed prematurely.
