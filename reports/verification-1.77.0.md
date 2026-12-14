# Matchday 1.77.0 verification

2026-12-06. Correct the final-minute crypto settlement statistic; no fitted live weight, key, sports model, order or exit-setting changes.

## Diagnosis and change

- A fresh actual-sidebar export contains 10,957 retained contracts and 10,942 confirmed native outcomes. Since the prior export, 29 new original Ready first-blue observations settled: 20 wins, about 94.9% mean estimate and 85.0-cent mean ask. Their gross quoted return on cost was -18.8%, before fees. These are saved forecasts/quotes, not verified user fills or account P&L. Final-two-minute observations overlap first observations and are not additive.
- Several high-confidence crypto misses share one closing round. This is correlated risk, not six independent losses or evidence that the underlying will never reverse. Raising a displayed probability threshold alone did not repair the retained quote returns.
- The older calculation centered a future crypto settlement forecast on the current trailing 60-second average. Raw prices about to enter/leave the final averaging window were recorder-only. A current average above/below the strike can therefore disguise an opposite conditional final average.
- Model `asset-distance-3` conditions the last-minute mean on observed raw RTI samples in [close−60s, close). Future samples are centered on the latest raw index. Uncertainty is the maximum of the original horizon-return predictive scale and an independent-increment raw-price scale; original Student tails, rounding rules, controls and settings are retained. No fitted momentum/EMA/Stoch RSI bonus or cosmetic probability smoothing was promoted.
- Missing, stale, future, gapped, mismatched or inadequately sampled raw inputs retain the visible baseline estimate with compact pending status, but cannot qualify or retain blue. New blue/checkpoint observations retain conditional-window evidence. Old forecasts, anchors, original blue prices, results and frozen comparisons are not overwritten.
- Earlier forecasts and non-averaged assets retain their numeric calculation. The existing blue price/time thresholds remain unchanged. The new model version deliberately separates future evidence from the old version. This is a structural correction, not a guarantee or calibrated win rate.

## Replay evidence

The candidate was implemented without fitting outcome-dependent weights. The earlier frozen time-softening experiment selected no effective change; it was not silently deployed. An initial diagnostic showed inconsistent earlier-stage performance, so the deployed arithmetic is restricted to the actual final averaging minute.

| Time left | Paired later observations / rounds | Old Brier | Corrected Brier |
| --- | ---: | ---: | ---: |
| 60s | 1044 / 118 | 0.034072 | 0.025053 |
| 30s | 1049 / 118 | 0.014255 | 0.009189 |

The later temporal diagnostic starts December 4; it is retrospective, not a prospectively frozen live trial. A second export obtained after the candidate was written supplies wholly new contracts relative to the previous export:

| Time left | New observations / rounds | Old Brier | Corrected Brier |
| --- | ---: | ---: | ---: |
| 60s | 100 / 12 | 0.082655 | 0.054777 |
| 30s | 108 / 12 | 0.032913 | 0.013269 |

The new last-minute subset spans only five hour clusters. Both proper scores improve in this subset, but correlated assets, limited dates and missing raw-window coverage limit generalization. Replay checks the deployed function against a separate explicit-window implementation with bounded floating-point tolerance. Missing original inputs are excluded, never reconstructed. Historical blue activations are not relabeled as corrected signals; exact original-blue raw inputs were not fully retained. These figures do not establish a new blue win rate or profitability.

## Checks and installed observations

- Full `npm run package`: 581 public tests pass; private regression suite: 176 pass. New tests cover both directions, exclusive endpoints, rounding, original uncertainty floors, preserved custom settings, source age/gaps, missing-input readiness clearing, raw WebSocket delivery through deltas, and atomic version-separated archive/blue evidence across restart. Existing stability, favorites, pace, tracking and manual-ticket regressions remain.
- Public ZIP contains 68 source-matched files from src only. Private helper, trading adapters, keys, local configuration and raw exports remain excluded. No live trade, Buy/Sell/Cancel/cash-out action or security bypass was used for verification.
- Exported the actual History UI at 02:30 ET without asking the user to operate it. Brave saved the completed local export. Reloaded the existing personal extension; its management card showed 1.77.0 and Reloaded. Opened the actual sidebar on a non-financial working tab, selected 15m → All and observed current forecasts/charts at 02:31 ET. The temporary blank review tab was closed.
- Actual post-reload final-minute applied evidence and a new corrected-blue settlement are not yet observed. Unit, transport and archive replays do not establish those live outcomes. The installer/helper remains private and the public extension remains read-only.
- Existing caches, original freshness times, provider limits, history and pending results survive. Raw stream evidence uses the existing subscription and adds no REST calls or timer. After a stream restart, incomplete raw windows cannot claim readiness.

Reference: [Kalshi CF Benchmarks feed](https://docs.kalshi.com/websockets/cfbenchmarks-value).
