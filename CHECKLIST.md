# Matchday acceptance checklist

Use after every logical edit. Check affected rows against the mapped tests; before releasing, run the full suite through `npm run package` and observe affected flows in the actual sidebar. Record results in `reports/verification-VERSION.md`. An older pass is not current verification. Mark live cases that did not occur as **not observed**.

## Required behavior

- [ ] **Filtering:** basketball stays hidden across Kalshi navigation, discovery, lists and search. Soccer, NFL, NCAA football, hockey and tennis remain available. Settings control visibility. Unchecking Basketball enables NBA discovery, its top-row tab and All/Favorites/Entered/Combos cards; rechecking hides them. Default remains hidden, with no NBA discovery requests. NBA uses 12-minute quarters and pts/min.
- [ ] **Navigation:** top-row sports and 15m tabs; All, Favorites, Entered and Combos below. No redundant Live/Favorites section headings or sorting/polling banners.
- [ ] **Settings:** General, Data, Forecasts, Portfolio and History tabs retain their relevant fields and values, without execution controls. Opening General does not query provider checks or history; History loads local reports.
- [ ] **Appearance:** black/gray with restrained neon, transparent logo corners, orange badge, red LIVE. Compact Compare/stream controls; no redundant market links or explanatory card bloat.
- [ ] **Positions:** only verified open portfolio holdings count as entered, including supported combo legs. Visiting a market never marks it entered. Multiple positions reconcile together; sales and settlement remove active entry state.
- [ ] **Sports order:** entered live games lead. Entered upcoming games remain green in chronological Up next. Exited live games are orange and follow active live games, before upcoming games. Favorites retain stars and priority; confirmed finished games automatically lose favorites.
- [ ] **15m order:** Entered/green, blue, purple, favorites, then ordinary cards by fresh displayed confidence descending. Favorites lead within colored groups. Red/orange price-watch flags and priority are removed; sports red-card alerts remain. Equal displayed percentages retain deterministic order; no ranking by fluctuating model gap. Coin Race never appears, including restored cards and filters.
- [ ] **15m background research:** retain price-watch observations (ask ≥85¢, same-side model <20% or 20–30%) in the archive only. Two independent fresh checks; no cached/stale signals. No visible flag, price-watch verdict or sorting priority. Fixed tracked direction and blue badge stay unchanged. Record first confirmed side/color with source times in the existing archive, preserve through restart and score only confirmed settlement. No feed/order requests for recording.
- [ ] **Blue history:** log the first confirmed Ready blue and the first fresh blue at 0–120 seconds remaining, once per market/model/cohort. Keep exact observed side, ask/bid, probability, source/quote/observation times and time remaining. Distinguish late Ready and Tracking; no tracking-only first activation, cached confirmations or retrospective inference. Record across visible-sidebar sports/search/list filters without provider/order requests. Retry the original pending sample; failed writes cannot replace old anchors or first blue. Preserve records through reload/export and score only proven outcomes, with overlapping stages/model versions kept separate.
- [ ] **Automatic blue timing:** mutually exclusive original first-Ready groups (>120s vs ≤120s), new default-model rounds only. Freeze the earliest mature prefix meeting the published coverage gates independently of outcomes; wait for every selected native settlement. Seal replayable inputs/results once, preserve pending selection across restart, and never change weights. Additive blue index preserves archive/cooldowns/settings and avoids repeated chart-journal scans; no new timer/provider requests. Map to `blue-review`, `fifteen-blue`, `fifteen-history` and rendered `sidebar` regressions.
- [ ] **15m availability:** hide explicitly paused/inactive contracts and omissions confirmed by complete discovery across All/Favorites/Entered/Combos and the badge. Partial lists, failed requests and missing charts never prove unavailability. Preserve favorites, held-position tracking, archived history and fixed direction; restore resumed contracts without rebuilding other cards or inventing fresh readiness. Persist status with original timestamps across worker/sidebar restarts, reject older proof and add no requests.
- [ ] **15m search:** compact name/symbol input appears only in 15m, intersects All/Favorites/Entered/Combos, normalizes case/accents/separators and clears with Escape. Local filtering adds no requests or settings writes; automatic updates retain the query, focus and matching card/chart identity. Explicit search resets scroll; ordinary updates do not. Global opportunity badge and recording remain unfiltered.
- [ ] **15m favorites:** stars target the intended asset, save correctly, lead ordinary non-favorites, survive updates, filters, sidebar reopen and round rollover. Unstar preserves unrelated favorites; failed saves roll back with compact error status.
- [ ] **15m blue:** both Up and Down can qualify early at a model estimate ≥95% and a ≥3 percentage-point gap, after two independent fresh strong checks. Cached data cannot confirm a signal. Keep late-window behavior and fixed tracked direction. Fresh adverse evidence removes readiness; stale estimates never masquerade as fresh blue.
- [ ] **Blue tracking:** a previously confirmed blue can retain blue with compact Tracking status after its entry gap closes, only while fresh same-side model ≥95% and underlying remains beyond the strike. Entry assessment/badge stay separate. Clear on adverse evidence, expiry, changed contract or invalid proof; never promote an unconfirmed/merely high-confidence card. Preserve bounded evidence across restart without re-aging cached timestamps.
- [ ] **Range overlay:** premium/discount are the upper/lower halves of available observations in the selected 15m/30m/1h window, with a 50% equilibrium. Show observed high/low and at most three current-midpoint crossing markers; never bridge known gaps, include future ticks, fake a flat range or claim fixed historical levels. Keep the current price/EMA/strike paths, chart height, node identity, models and archives unchanged.
- [ ] **Chart controls:** always-visible compact Stoch RSI with a blue %K number and blue/pink %K/%D lines; no toggle; 15m/30m/1h zoom, tight right-gutter range labels without SVG letterboxing. Stoch RSI 14/14/3/3 uses one-minute closes, provisional current minute, sufficient warm-up and honest gaps. Zoom preserves card, focus, scroll and model/archive inputs; persist only bounded display preferences. Keep two hours of separate minute-close indicator history so a full-hour Stoch RSI has real warm-up; fetch a validated prior-round lead-in only for missing coverage, off the refresh path, with persistent retry state and existing request limits.
- [ ] **Charts:** show matching Kalshi price charts independently of forecast availability. Default to the rolling hour, with 15m/30m/1h local zoom, current-round marker and honest gaps; preserve unchanged full-resolution model inputs. EMA 9/21 overlays use elapsed-time-adjusted one-minute periods of the plotted series, restart at source gaps and add no feed requests, stored payload or model changes. Keep the price line, legend, strike and current-round marker within the existing chart height; retain all SVG paths during updates. Match exact asset/event/round. Resolve settlement source, method, strike and rounding before estimating; never substitute contract price for the underlying model.
- [ ] **Automatic updates:** sports update from background pushes, with a visible 15-second fallback. Returning from 15m shows current sports data. Older responses cannot overwrite newer scores. 15m polls and countdowns continue without manual Refresh.
- [ ] **15m streaming/badge:** one authenticated read-only socket while the sidebar is visible, filtered quotes and crypto averages, no paid Pyth subscription. Reconnect backoff survives restarts; cached REST fallback repairs missing data. Visibility lease renews independently of slow fetches; stalled sockets recover with durable backoff and cached fallback. Red tab count matches confirmed fresh blue cards across sports, clears stale/expired signals and never rebuilds sports cards.
- [ ] **Stability:** keep last usable cards, charts, estimates, focus and scroll while fetching. Countdown ticks do not rebuild the list. No blank/loading flashes or arbitrary reordering; 15m card positions stay fixed while scrolled, hovered or keyboard-focused, even when confidence, entry or qualification changes; values and colors still update. New assets append, expired contracts retire and round replacements retain their asset position. Return to top or Reorder applies current order; explicit filter/star actions at top can reorder. Reorder stays visible throughout the 15m view, including when the current order already matches; ranking updates must not toggle it or shift the toolbar.
- [ ] **Pace:** soccer and hockey always show **Min / goal**; zero goals show `—`. Football remains pts/min. Forecasts still use per-minute rates internally.
- [ ] **Soccer clocks:** keep totals and winner estimates during added time. Show reported allowance compactly, e.g. `+3′ added`; do not invent a confirmed final-whistle time.
- [ ] **Soccer facts:** home icon, red/yellow cards, substitution markers, corners, shots/on-target and possession when available. Include reds in event summaries/timelines. Put team-specific roster and scorer-off details on the correct side, with player names and tooltips. Use partial starter history; unknown is `—`, not zero.
- [ ] **Hockey facts:** scores/clocks/stats refresh; use shots, power plays and empty-net evidence where available and fresh. Do not substitute old match state for current evidence.
- [ ] **Tennis:** remains an exception to extra-market filtering. Active matches precede delayed matches, followed by muted paused/postponed matches without a separate Paused heading. No finish-time estimate. Match format is automatic; compact win bar, available rankings/history/H2H/live facts and partial Compare data remain visible. Do not invent injury reports.
- [ ] **Compare:** every supported sport shows available local/live facts immediately, then adds reliable history/stat sources. A missing provider or partial league coverage does not erase known data.
- [ ] **Streams:** named provider button plus compact alternatives dropdown. Prefer matched Kalshi, Polymarket, Tim Streams, LiveTV, then other matched providers, including ATP where applicable. Support aliases and upcoming listings, including NBA franchise names and abbreviations; unmatched directories are not labeled confirmed game streams. Google is a last fallback.
- [ ] **15m motion research:** recorder-only momentum, strike crossings, range position and settlement-method/raw-average evidence. Record prospective Stoch RSI 14/14/3/3 values, zones, slopes, crossover intervals and source times alongside new anchors and motion samples; never backfill old records or use display-only cached estimates as fresh proof. Record shared EMA 9/21 values, one-minute slopes, strike distances, physical/settlement-side alignment and continuous warm-up evidence; a gap or insufficient warm-up cannot qualify an observation. Preserve original timestamps, immutable first forecasts/anchors and bounded restart-safe snapshots. No added requests/timers/sidebar copy or model/highlight/order changes. Evaluate only prospectively recorded features at fixed stages with confirmed outcomes, confidence/method strata and independent settlement-window coverage; never reconstruct missing EMA proof for old forecasts or automatically promote a filter.
- [ ] **History/export:** pull-driven chunked export preserves complete records and redaction without oversized runtime messages or new provider requests. Retain 15m records without automatic count/age deletion and preserve immutable comparison inputs in a separate IndexedDB store. Preserve separate IndexedDB archives, first forecasts, fixed-stage anchors, pending outcome retries, model versions and atomic writes. Confirm outcomes from authoritative results. Distinguish model ranges from calibrated confidence; do not fit weights to a small sample.
- [ ] **Public read-only scope:** no order endpoint, trading-key form, execution callback, live-exit messages or paper-exit simulation. Preserve portfolio tracking and all legacy forecast/archive evidence; do not delete credentials or reset user settings to remove a feature.
- [ ] **Efficiency/privacy:** coalesce requests; fetch only missing/expired resources. Preserve original source timestamps, caches, quotas and cooldowns across restarts. Do not reset storage to activate updates. Skip empty interim scans and unchanged cache writes. Full-sized sidebar snapshots must fit the byte budget without silently skipping the entire restart cache. Keep credentials and raw prediction exports out of releases and logs.

## Verification map

- Core acceptance: `npm run package` (runs all tests before replacing the ZIP).
- 15m/chart/order changes: `tests/fifteen.test.js`, `tests/fifteen-stream.test.js`, `tests/sidebar.test.js`, `tests/portfolio.test.js`. Rendered regressions assert inspected-card pixel position, DOM/chart/focus identity, hover/scroll hold and intentional Reorder; star persistence across views/reopen/rounds; removed flags still record without display priority.
- Sports/update changes: `tests/background.test.js`, `tests/sidebar.test.js`, plus affected sport/feed tests.
- Blue history: `tests/fifteen-blue.test.js`, `tests/sidebar.test.js`, `tests/background.test.js`; verify both sides, actual renderer selection, independent confirmation, exact final-two-minute boundary, unfiltered collection, one write per stage, original-price retries, restarts and strict settled denominators.
- Archive/comparison retention: `tests/fifteen-history.test.js`, `tests/research-review.test.js`, `tests/read-fifteen-export.test.js`; retain more than 5,000 and older-than-90-day records across reloads, original pending deadlines, atomic evidence writes, exact cohort replay and rejection of changed inputs.
- Tracking/stream/model/archive/exit changes: retain and run the corresponding existing regression files; do not remove a regression merely to obtain a pass.
- Release: verify ZIP/source match, no private files, loaded version in Brave, actual automatic refreshes and the affected UI. Record observed clock/check times and remaining gaps.
- Use fixtures and already-cached data for broad checks. Do not spend provider quotas or disrupt the user's tabs simply to check every box live.

## 1.63.0 public release and forecast controls

- [x] Added bounded per-model forecast settings, compact Forecasts tab, explicit Apply and per-model reset. No configuration is written on installation or preview. Original parameters remain defaults.
- [x] Custom model IDs separate history/comparison cohorts and reset incompatible signal confirmations. Default-output parity, valid/invalid inputs, cached estimates, model switching, per-sport effects and rendered controls have mapped regressions.
- [x] Reviewed filtering, Min / goal, live/upcoming/entered order, favorites, scroll stability, settings navigation, immutable research, cache persistence and live-exit guards. Initial full suite passed 507 tests before the additional model-switch regression; final evidence is recorded in the versioned report.
- [x] Final full suite and independent package run: 508 passed each. Clean indexed-source checkout and dependency install: 508 passed. ZIP contains 65 source-matched production files, with unchanged permissions and no local configuration. Public index/known-credential audit passed; screenshots manually reviewed.
- [x] Actual production renderer observed in offline synthetic browser preview: sports, 15m/EMA, compact Forecasts, Apply/Reset and 360px no-overflow layout. Synthetic screenshots are labeled; no account data or provider requests.
- [ ] Actual updated installed sidebar behavior; distinguish synthetic demo observations and live cases not observed.


## 1.64.0 read-only aid, tooltips and update notices

- [x] User requested removal of automated exits. Removed the order adapter, exit controls/messages and simulation logic. Retained read-only portfolio markers, normal forecast recording, original database/anchors, outcome retries and sealed comparisons. Obsolete feature tests are replaced with no-execution and legacy-preservation regressions; unrelated tests remain.
- [x] Added short hover/focus explanations for model weights and relevant settings/forecast values. Original model weights and API configuration remain unchanged.
- [x] Added fixed-URL, credential-free GitHub release checks with twelve-hour persistent cache/cooldowns and an optional update pill. No remote code, automatic install or startup cache reset.
- [x] Extended the existing read-only actual-panel checker to expose Forecasts structure/validity/help counts only, without field values or API information. Existing panel identity/authentication remains required; no control actions.
- [x] Final full suite and independent packaging run: 505 passed each, zero failures/skips. ZIP: 65 source-matched production files, no order adapters/local configuration. Public audit: 183 indexed files, known local credentials and private exports excluded. Model sources/parameter functions unchanged.
- [x] Synthetic production-renderer preview: all six forms have help-linked fields; keyboard focus reveals help without changing values; General update check and read-only Portfolio observed, with no overflow at 360px. Updated synthetic screenshots reviewed.
- [x] Actual background diagnostic reached installed 1.63.0 SIDE_PANEL with native-view identity, one accepted reply, zero rejected/failed replies. Current 15m view was empty and consistent. Temporary check tab closed; no working website navigation or settings writes.
- [ ] Actual installed 1.64.0 Forecasts/tooltips/update notice require activation. Native access remained environment-blocked; fixtures and preview are not installed-panel evidence. See the versioned report.


## 1.65.0 history grouping and edition separation

- [x] Hockey appears once in History, with separate Pace only and Stats + pace model results. Rendered sidebar regression preserves both errors/counts and model identities. No forecast or archive changes.
- [x] Public source and personal installation are separate; package only reviewed `src/`. Verify private execution modules, local config and exports are excluded from Git/index/ZIP.
- [x] Preserve installed directory/extension ID and browser storage. Private live exits require a deliberate user enable; no maintenance orders or key/weight changes.
- [ ] Full tests, packaging/audit and actual installed behavior: record observed and unobserved cases in verification report.

- [x] Final local public package: 507 tests passed; public ZIP/index audit passed, 65 source-matched files. Eleven model/renderer/archive sources unchanged. Personal mocked suite: 110 passed; dormant legacy live state remains gated off. Actual installed UI activation remains unobserved; no public release yet.
- [x] Clean public indexed-source checkout without either personal directory: locked dependency install, 507 tests through packaging and public ZIP/index audit passed. New release remains local pending installed UI verification.


## 1.66.0 local asset search

- [x] Added local 15m asset search and a compact no-match state, without additional providers, requests, model changes or settings writes.
- [x] Mapped rendered search/favorites/order/focus/scroll, availability inspector, chart and pace regressions passed through all 509 public tests during packaging. Personal mocked suite: 111 passed.
- [x] Rebuilt the personal overlay in the original path and reloaded the same installed extension ID. Actual 1.66.0 sidebar: Copper query retained across automatic checks; EUR/USD matched; no-match text and Escape clearing observed. Native Forecasts keyboard tooltip and a single grouped Hockey heading observed. User subsequently changed their own website and query; left that current view in place.
- [x] Public index/ZIP audit passed: 186 indexed files, 65 source-matched production ZIP members; no private installation/configuration/exports. Native helper recovery and installed 1.66.0 search, automatic-update persistence, no-match/Escape, History grouping and Forecast tooltip evidence are recorded in the versioned report.


## 1.67.0 chart range context

- [x] Checked actual sports History: no ready sports comparison. No export or weight/API change. Existing gates and review checkpoints retained.
- [x] Verified display-only range calculations, bounded/gap-aware markers, original model inputs and stable chart nodes. Full package: 511 public tests; personal mocked suite: 111 tests. Actual installed 1.67.0 overlay observed through automatic updates; narrow synthetic layouts retain the original chart height. See verification-1.67.0.md for limits.


## 1.68.0 compact RSI and chart zoom

- [x] Verified RSI calculation, gaps/warm-up, local timeframe changes, right-gutter labels, persistence and stable updates. Final package: 514 public tests; personal mocked suite: 112 tests. Actual 1.68.0 reload, RSI on/off and 30m/1h zoom observed through automatic updates; final tight margin visually checked. No live weight or API change. Versioned report distinguishes installed, synthetic and unobserved cases.


## 1.69.0 always-open Stoch RSI

- [x] Verified Stoch RSI calculation/warm-up/gaps, blue value, no toggle, persistent zoom and stable updates. Full package: 515 public tests; personal mocked suite: 112 tests. Actual installed 1.69.0 mini charts, blue values and automatic updates observed. Weights/API settings unchanged; see versioned report for limits.


## 1.70.0 Stoch RSI recording and hour warm-up

- [x] Verified prospective archive/export retention, unchanged first anchors and live weights, source identity/age, full-hour warm-up, persistent bounded seed history, nonblocking quota-aware lead-in, delta transport and sidebar stability. Final package: 524 public tests; personal mocked suite: 114 tests. Actual 1.70.0 reload, full-hour BTC trace and new Stoch RSI fields in a private export verified. Personal export now tolerates legacy records without exit arrays; archive data is untouched. Versioned report records genuine feed gaps and unobserved cases.


## 1.71.0 optional NBA

- [x] Basketball remains hidden by default. Unchecking it enables NBA discovery immediately, top-row NBA and shared All/Favorites/Entered/Combos cards. Rechecking hides them without deleting favorites. No NBA discovery requests while hidden; healthy discovery is reused after toggling. NBA uses real Kalshi period/remaining clocks, 48 regulation minutes, pts/min and no regulation forecast in overtime. ESPN backup uses matched NBA teams, dates and season IDs; Compare retains available scoreboard/history. Existing sport model weights and API settings are unchanged. Focused worker/feed and rendered checkbox regressions passed.
- [x] Full package: 528 public tests; personal overlay: 114 tests. Installed 1.71.0 NBA tab/live/upcoming cards, automatic clock updates, point pace and Grizzlies–76ers Compare verified. Restored 15m → All; existing Basketball/API/weight settings unchanged. Versioned report distinguishes tested hide cycling from observed live behavior.


## 1.72.0 NBA stream matching

- [x] Added NBA to existing Tim Streams, Polymarket, LiveTV and fallback schedule matchers. Exact franchise aliases, competition, both opponents and kickoff remain required; unrelated/premium/ambiguous listings fail closed. Kalshi > Polymarket > Tim > LiveTV priority and compact alternatives remain. Default basketball hiding, all existing forecast weights, provider cooldowns and persistent request limits are unchanged. Focused stream regressions passed; versioned report separates observed provider matches from unavailable playback proof.
- [x] Full package: 533 public tests; personal suite: 114 tests. Installed 1.72.0 direct NBA Tim Streams buttons and alternative schedules verified through automatic updates. Restored original Basketball hidden state and 15m → All. Versioned report records provider/playback limits; weights/API settings unchanged.


## 1.73.0 durable 15m history and comparison evidence

- [x] Removed automatic count/age deletion without rewriting existing forecasts, anchors, outcomes or retry deadlines. Additive IndexedDB v3 upgrade preserves rounds and pending stores. Completed comparisons seal original replay inputs atomically in a separate store; no source mutation or promotion.
- [x] Summary/comparison reads retain compact original fields instead of holding motion journals; large export comparison reader streams individual records and validates sealed and still-retained sources. Existing frozen comparison configuration and all model/weight/API/cache sources remain unchanged. Focused retention/migration/atomic-failure/recovery/large-export regressions passed.
- [x] Full package: 540 public tests; personal suite: 116 tests. Installed 1.73.0 migration/export preserved 5,084 original records, 5,066 first forecasts and 24,642 checkpoints; 28 new records were appended. Recovered frozen comparison inputs replayed from the actual new export against the original hash and scored result. Weights/API settings unchanged. See versioned report for storage limits and unobserved cases.


## 1.74.0 prospective blue cohorts

- [x] Shared renderer/recorder selection retains original qualification, tracking, order and model outputs. First Ready and first final-two-minute blue are immutable, with exact prices and timestamps; late Tracking is labeled separately. Uses the existing local archive/result resolver and visible-sidebar updates with no new timer, provider request or model/weight change. Existing forecasts and frozen comparison evidence are retained.
- [x] Focused renderer/archive/owner-message regressions passed, including filter-independent logging, bounded original-sample retries and exact two-minute crossing. Historical export has no blue cohort; no old percentage is claimed as blue accuracy.
- [x] Full package: 547 public tests; personal suite: 120 tests. Frozen model/settings sources and personal/public archive/scoring parity checked. Offline price strata preserve 100-cent Tracking observations separately from below-100 results.
- [x] User activated the build; actual sidebar export verified seven first-blue and seven final-two-minute entries, priced 94–99 cents, with exact timestamps/sides/probabilities. All first qualified inside the late window, so stages overlap. No confirmed outcomes yet in that export. A subsequent live watch verified the same market first blue at 4:59 remaining / 86-cent ask, then blue again at 42 seconds / 97-cent ask. Independent early and later actual exports proved distinct stage timestamps and an unchanged original first record. Real restart persistence and expanded cohort UI remain unobserved; see the versioned report. Installed runtime and live weights are unchanged by offline price-stratification work.


## 1.75.0 automatic first-blue timing comparison

- [x] Disjoint original-first timing cohorts, frozen future protocol, mature observation-based selection, complete selected settlements, immutable replay and no automatic promotion verified. Additive indexed migration/rollback/atomicity, incremental source reads, post-commit notifications and rendered compact History states passed. No added provider requests; live model/qualifier/weight sources unchanged.
- [x] Full public package: 561 tests; personal suite: 123 tests. User activated the build. Actual History showed Early 4/100, Late 13/100 and 2/100 rounds; its export independently reproduced the counters and preserved all earlier markets/firsts/anchors/blue samples. Collection verified without browser input or weights/API changes; completed scoring and a second post-upgrade reload remain unobserved live. See verification-1.75.0.md.
