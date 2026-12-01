# Forecasting and custom profiles

The defaults are the original models, not newly fitted weights. `extension/forecast-controls.js` defines the bounded settings. Controls alter forecasts only when the user explicitly applies a profile. They never change API keys, feed cadence, source-validation gates or account settings.

## Strategies and parameters

The profile selector is a parameter preset, not a separate trained model. Default uses every original value. Cautious raises supported probability temperature to 1.25 and, for 15m, volatility to 1.25. Custom accepts the fields below. No preset is claimed to improve accuracy or profitability.

| Parameter | Default | Bounds | Effect |
| --- | --- | --- | --- |
| Probability temperature | 1 | 0.5–3 | Binary: `sigmoid(logit(p) / T)`. Soccer: normalize `p^(1/T)` across home/draw/away. Greater than one moves non-terminal estimates toward neutral. |
| 15m volatility | 1 | 0.5–3 | Multiplies predictive price uncertainty before computing strike probability. |
| Sports history | 1 | 0–3 | Multiplies the season-prior pseudo-exposure in soccer/football/hockey pace; soccer's team model uses the same exposure weight. |
| Soccer shots/xG | 1 | 0–2 | Scales the bounded fresh pressure correction; reported xG replaces the shots proxy rather than being counted twice. |
| Soccer possession | 1 | 0–2 | Scales the small possession correction when shot/xG evidence is usable. |
| Soccer lineup | 1 | 0–2 | Scales the contribution correction from confirmed players versus season history. Descriptive alerts remain visible. |
| Hockey shots | 1 | 0–2 | Scales the bounded shot-volume correction to the remaining-goal projection. |
| Hockey situation | 1 | 0–2 | Scales the observed power-play/empty-net correction over at most 30 game-clock seconds. |
| Tennis player history | 1 | 0–2 | Scales the historical serve advantage around the neutral 0.6 prior. |
| Tennis serve prior points | 20 | 1–100 | Pseudo-count in `(won + prior × priorPoints) / (won + lost + priorPoints)`. Higher values retain more prior influence. |

Weights are not global percentages summing to 100. Each belongs to a bounded correction or prior exposure. Missing data does not get invented when a weight increases. Zero disables that particular contribution, not every use of historical information: hockey still uses available history to allocate team scoring/shot conversion; soccer red-card assumptions remain separate. Those assumptions and all freshness/identity checks are unchanged.

Temperature changes winner probabilities, not totals. Lower temperature or volatility can make a model more extreme; that is not evidence of better calibration. Cautious also does not guarantee safety.

## Default model structure

- **15m (`asset-distance-2`):** recognized settlement method, strike comparison and rounding; zero-drift strike-distance model using horizon-length price move magnitude and predictive Student tails. Limited independent history widens uncertainty. Crypto charts already represent trailing 60-second averages; they are not averaged twice. Contract ask is not an input to this probability. The chart can render even when forecast validation fails.
- **Soccer (`soccer-1`):** score/time and available season rates, fresh same-score shots/xG and small possession correction, confirmed lineup contribution, separate bounded red-card scenarios, then independent remaining-goal Poisson distributions for home/draw/away. Multiple-red-card ambiguity can suppress unsupported adjustments. Added time preserves forecasts with explicit announced or labeled assumed horizons; no promise of an exact final whistle.
- **Hockey (`hockey-1` when enrichment is used):** pace/history baseline plus fresh shots on goal, supported skater/goalie state, observed power play and empty-net evidence. An extra attacker is not automatically a penalty advantage. Stale or contradictory state does not contribute.
- **NFL/NCAA (`pace-1`):** game-clock scoring pace with a season-rate prior where available. These are total-point estimates, not a full play-by-play possession model or football winner model.
- **Tennis (`tennis-1`):** deterministic seeded match simulation from sets/games/points, automatic supported format, service observations and small verified historical priors. Unknown server is averaged over both server possibilities. Injury/fatigue effects are not invented or quantified without supported evidence.

The fallback pace, enriched model and source coverage are distinct. An available injury report is descriptive unless the code explicitly models it; Matchday does not infer every player's health or every game's tactics.

Soccer/hockey **Min / goal** is elapsed game minutes divided by goals, `—` at zero. This display contract is independent of internal per-minute modeling. A remaining-goals Poisson range describes scoring randomness; it is not a calibrated uncertainty interval for feeds, clock or model error.

## Persistence and research

Settings live under `matchdayForecastSettings` in extension-local storage. They survive worker restarts. Invalid, non-finite, out-of-bounds or unknown fields revert to the corresponding default; unknown fields are discarded. Drafts are saved only on Apply. Reset affects the selected model only.

Default IDs are unchanged. Custom IDs append an ordered numeric configuration identity. Recorded sports inputs and custom 15m research samples include the numeric settings. Existing first forecasts, original fixed-stage anchors and sealed cohorts are retained. An already confirmed 15m signal cannot carry into a new configuration.

Frozen automatic comparisons accept their exact predeclared default model versions, prospective dates and coverage gates. Custom settings do not silently enter those cohorts. Comparisons are kept separate by sport and stage; correlated stages are not pooled. Research scoring never promotes production weights automatically.

Exports are private local artifacts. Offline tools in `scripts/` read explicitly supplied exports; never commit them. Compare current and alternate forecasts at the same original stage, verify outcomes and report paired clustered uncertainty and coverage before proposing new defaults. Data volume alone does not establish calibration or a profitable execution strategy.

## Read-only boundary

Profiles change estimates and visual screens only. Background collection records forecasts/outcomes without book-depth requests, holding-cost checks or simulated/live exits. The extension has no order-submission path. Existing archive records and sealed comparisons survive this cleanup.

Field tooltips explain each weight, its limits and missing-data behavior on hover and keyboard focus. They do not alter parameters. No default model weights were changed for the read-only release.

![Forecast explanation on keyboard focus, using synthetic data](screenshots/forecast-help.jpg)
