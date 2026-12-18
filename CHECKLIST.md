# Matchday acceptance checklist

Use after every logical edit. Check affected rows against the mapped tests; before releasing, run the full suite through `npm run package` and observe affected flows in the actual sidebar. Record results in `reports/verification-VERSION.md`. An older pass is not current verification. Mark live cases that did not occur as **not observed**.

## Required behavior

- [ ] **Filtering:** basketball stays hidden across Kalshi navigation, discovery, lists and search. Soccer, NFL, NCAA football, hockey and tennis remain available. Settings control visibility. Unchecking Basketball enables NBA discovery, its top-row tab and All/Favorites/Entered/Combos cards; rechecking hides them. Default remains hidden, with no NBA discovery requests. NBA uses 12-minute quarters and pts/min.
- [ ] **PWA launch:** disable automatic native action opening. Only verified normal windows enter the native panel under the toolbar gesture; app/popup/unknown windows reuse an owned companion. Kalshi links route to the exact launching app tab after rechecking its window, URL and ownership; external links and normal-sidebar navigation retain their behavior. Closed/repurposed sources fall back to a new tab. Remember owned companion normal bounds through close/reopen and restarts; reject minimized/foreign/invalid geometry and fall back safely if a display disappears. Companion filters/search/list scroll persist separately from native-panel state. Preserve storage, links, updates and strict document ownership; never navigate or adopt user tabs. Map to `tests/panel-launcher.test.js`, background/sidebar and private ticket regressions.
- [ ] **Navigation:** top-row sports and 15m tabs; All, Favorites, Entered and Combos below. No redundant Live/Favorites section headings or sorting/polling banners.
- [ ] **Settings:** General, Data, Forecasts, Portfolio and History tabs retain their relevant fields and values, without execution controls. Opening General does not query provider checks or history; History loads local reports.
- [ ] **Appearance:** black/gray with restrained neon, transparent logo corners, orange badge, red LIVE. Compact Compare/stream controls; no redundant market links or explanatory card bloat.
- [ ] **Positions:** only verified open portfolio holdings count as entered, including supported combo legs. Visiting a market never marks it entered. Multiple positions reconcile together; sales and settlement remove active entry state.
- [ ] **Sports order:** entered live games lead. Entered upcoming games remain green in chronological Up next. Exited live games are orange and follow active live games, before upcoming games. Favorites retain stars and priority; confirmed finished games automatically lose favorites.
- [ ] **Settled match retirement:** the existing event batch includes finalized results. Only the exact complete outright winner event with one confirmed winner retires a stale card; missing/closed/suspended books and early settled totals/halves do not. Clear finished favorites/tracking and persisted followed-card metadata without changing forecast outcomes or archives. Map to `tests/markets.test.js` and `tests/background.test.js`.
- [ ] **15m order:** Entered/green first; then fresh buyable displayed-side quotes below displayed 100¢, with confirmed final-two-minute 96–99¢ Ready cards first, then other blue, purple, favorites and fresh displayed confidence order within that group. 100¢/missing/stale quotes follow buyable candidates even when favorited or retaining a blue tracking state. Favorites lead within colored groups. Red/orange price-watch flags and priority are removed; sports red-card alerts remain. Equal displayed percentages retain deterministic order; no ranking by fluctuating model gap. Coin Race never appears, including restored cards and filters.
- [ ] **15m background research:** retain price-watch observations (ask ≥85¢, same-side model <20% or 20–30%) in the archive only. Two independent fresh checks; no cached/stale signals. No visible flag, price-watch verdict or sorting priority. Fixed tracked direction and blue badge stay unchanged. Record first confirmed side/color with source times in the existing archive, preserve through restart and score only confirmed settlement. No feed/order requests for recording.
- [ ] **Blue history:** log the first confirmed Ready blue and the first fresh blue at 0–120 seconds remaining, once per market/model/cohort. Keep exact observed side, ask/bid, probability, source/quote/observation times and time remaining. Distinguish late Ready and Tracking; no tracking-only first activation, cached confirmations or retrospective inference. Record across visible-sidebar sports/search/list filters without provider/order requests. Retry the original pending sample; failed writes cannot replace old anchors or first blue. Preserve records through reload/export and score only proven outcomes, with overlapping stages/model versions kept separate.
- [ ] **Automatic blue timing:** mutually exclusive original first-Ready groups (>120s vs ≤120s), new default-model rounds only. Freeze the earliest mature prefix meeting the published coverage gates independently of outcomes; wait for every selected native settlement. Seal replayable inputs/results once, preserve pending selection across restart, and never change weights. Additive blue index preserves archive/cooldowns/settings and avoids repeated chart-journal scans; no new timer/provider requests. Map to `blue-review`, `fifteen-blue`, `fifteen-history` and rendered `sidebar` regressions.
- [ ] **Offline blue quote returns:** use the original same-side ask and confirmed settlement, normalized to one contract per observation. Only settled observations enter cost/return denominators; exclude 100-cent observations. Keep first-early, first-late, final2m Ready, Tracking and model versions separate; overlapping stages are never additive. Report fees/slippage/fills as unmeasured, retain pending observations and never mutate saved evidence or simulate exits. Map to `tests/blue-quote-returns.test.js` and `tests/fifteen-blue.test.js`.
- [ ] **15m availability:** hide explicitly paused/inactive contracts and omissions confirmed by complete discovery across All/Favorites/Entered/Combos and the badge. Partial lists, failed requests and missing charts never prove unavailability. Preserve favorites, held-position tracking, archived history and fixed direction; restore resumed contracts without rebuilding other cards or inventing fresh readiness. Persist status with original timestamps across worker/sidebar restarts, reject older proof and add no requests.
- [ ] **15m search:** compact name/symbol input appears only in 15m, intersects All/Favorites/Entered/Combos, normalizes case/accents/separators and clears with Escape. Local filtering adds no requests or settings writes; automatic updates retain the query, focus and matching card/chart identity. Explicit search resets scroll; ordinary updates do not. Global opportunity badge and recording remain unfiltered.
- [ ] **15m favorites:** stars target the intended asset, save correctly, lead ordinary non-favorites, survive updates, filters, sidebar reopen and round rollover. Unstar preserves unrelated favorites; failed saves roll back with compact error status.
- [ ] **15m colors:** both Up and Down show blue or purple only at 0 < remaining time ≤120 seconds; blue retains independent fresh confirmation and existing settlement/price/model checks. Earlier candidates remain neutral. Apply the same gate to rendered cards, tracking, badges and background recording, including restored legacy early-blue state. Cached data cannot confirm a signal. Preserve fixed tracked direction. Fresh adverse evidence removes readiness; stale estimates never masquerade as fresh blue.
- [ ] **Blue tracking:** only within the final two minutes, a previously confirmed blue can retain blue with compact Tracking status after its entry gap closes, only while fresh same-side model ≥95% and underlying remains beyond the strike. Entry assessment/badge stay separate. Clear on adverse evidence, expiry, changed contract or invalid proof; never promote an unconfirmed/merely high-confidence card. Preserve bounded evidence across restart without re-aging cached timestamps.
- [ ] **Range overlay:** premium/discount are the upper/lower halves of available observations in the selected 15m/30m/1h window, with a 50% equilibrium. Show observed high/low and at most three current-midpoint crossing markers; never bridge known gaps, include future ticks, fake a flat range or claim fixed historical levels. Keep the current price/EMA/strike paths, chart height, node identity, models and archives unchanged.
- [ ] **Chart controls:** always-visible compact Stoch RSI with a blue %K number and blue/pink %K/%D lines; no toggle; 15m/30m/1h zoom, tight right-gutter range labels without SVG letterboxing. Stoch RSI 14/14/3/3 uses one-minute closes, provisional current minute, sufficient warm-up and honest gaps. Zoom preserves card, focus, scroll and model/archive inputs; persist only bounded display preferences. Keep two hours of separate minute-close indicator history so a full-hour Stoch RSI has real warm-up; fetch a validated prior-round lead-in only for missing coverage, off the refresh path, with persistent retry state and existing request limits.
- [ ] **Charts:** show matching Kalshi price charts independently of forecast availability. Default to the rolling hour, with 15m/30m/1h local zoom, current-round marker and honest gaps; preserve unchanged full-resolution model inputs. EMA 9/21 overlays use elapsed-time-adjusted one-minute periods of the plotted series, restart at source gaps and add no feed requests, stored payload or model changes. Keep the price line, legend, strike and current-round marker within the existing chart height; retain all SVG paths during updates. Match exact asset/event/round. Resolve settlement source, method, strike and rounding before estimating; never substitute contract price for the underlying model.
- [ ] **Automatic updates:** sports update from background pushes, with a visible 15-second fallback. Returning from 15m shows current sports data. Older responses cannot overwrite newer scores. 15m polls and countdowns continue without manual Refresh.
- [ ] **15m streaming/badge:** one authenticated read-only socket while the sidebar is visible, filtered quotes and crypto averages, no paid Pyth subscription. Reconnect backoff survives restarts; cached REST fallback repairs missing data. Visibility lease renews independently of slow fetches; stalled sockets recover with durable backoff and cached fallback. Red tab count matches confirmed fresh blue cards across sports, clears stale/expired signals and never rebuilds sports cards.
- [ ] **Stability:** keep last usable cards, charts, estimates, focus and scroll while fetching. Countdown ticks do not rebuild the list. No blank/loading flashes or arbitrary reordering; 15m card positions stay fixed while scrolled, hovered or keyboard-focused, even when confidence, entry or qualification changes; values and colors still update. New assets append, expired contracts retire and round replacements retain their asset position. Return to top or Reorder applies current order; explicit filter/star actions at top can reorder. Reorder stays visible throughout the 15m view, including when the current order already matches; ranking updates must not toggle it or shift the toolbar.
- [ ] **Pace:** soccer and hockey always show **Min / goal**; zero goals show `—`. Football remains pts/min. Forecasts still use per-minute rates internally.
- [ ] **Soccer clocks:** keep totals and winner estimates during added time. Show reported allowance compactly, e.g. `+3′ added`; do not invent a confirmed final-whistle time.
- [ ] **Saudi cautions and aliases:** games remain visible at every minute. Exact Al Suqoor/Al Suqor/Neom spellings resolve through shared identity in Compare and Sofascore without mixing women/youth/opponents/kickoffs. A compact Saudi caution and evidence-based scoring line retain original source times and sample scope. Page modal appears on each Saudi football market entry (including SPA/back navigation), never on ordinary price/query updates or non-Saudi pages. No order inputs, forecasts or stake limits change. Map to `tests/soccer-caution.test.js`, live-backup/forecast/background/sidebar regressions.
- [ ] **Soccer facts:** home icon, red/yellow cards, substitution markers, corners, shots/on-target and possession when available. Include reds in event summaries/timelines. Put team-specific roster and scorer-off details on the correct side, with player names and tooltips. Use partial starter history; unknown is `—`, not zero.
- [ ] **Hockey facts:** scores/clocks/stats refresh; use shots, power plays and empty-net evidence where available and fresh. Do not substitute old match state for current evidence.
- [ ] **Tennis:** remains an exception to extra-market filtering. Active matches precede delayed matches, followed by muted paused/postponed matches without a separate Paused heading. No finish-time estimate. Match format is automatic; compact win bar, available rankings/history/H2H/live facts and partial Compare data remain visible. Do not invent injury reports.
- [ ] **Compare:** every supported sport shows available local/live facts immediately, then adds reliable history/stat sources. A missing provider or partial league coverage does not erase known data.
- [ ] **NBA availability:** enabled NBA Compare shows team-owned ESPN reports with original source/note times; one shared persistent two-minute league cache updates without blocking scores or reopening Compare. Mark old/conflicting/missing data honestly; never infer health from an omitted team. Hide NBA means no injury requests. Reports do not change forecast weights. Map to `tests/nba-availability*.test.js` and Compare/sidebar/background regressions.
- [ ] **Streams:** named provider button plus compact alternatives dropdown. Prefer matched Kalshi, Polymarket, Tim Streams, LiveTV, then other matched providers, including ATP where applicable. Support aliases and upcoming listings, including NBA franchise names and abbreviations; unmatched directories are not labeled confirmed game streams. Google is a last fallback.
- [ ] **15m motion research:** recorder-only momentum, strike crossings, range position and settlement-method/raw-average evidence. Record prospective Stoch RSI 14/14/3/3 values, zones, slopes, crossover intervals and source times alongside new anchors and motion samples; never backfill old records or use display-only cached estimates as fresh proof. Record shared EMA 9/21 values, one-minute slopes, strike distances, physical/settlement-side alignment and continuous warm-up evidence; a gap or insufficient warm-up cannot qualify an observation. Preserve original timestamps, immutable first forecasts/anchors and bounded restart-safe snapshots. No added requests/timers/sidebar copy or model/highlight/order changes. Evaluate only prospectively recorded features at fixed stages with confirmed outcomes, confidence/method strata and independent settlement-window coverage; never reconstruct missing EMA proof for old forecasts or automatically promote a filter.
- [ ] **History/export:** pull-driven chunked export preserves complete records and redaction without oversized runtime messages or new provider requests. Retain 15m records without automatic count/age deletion and preserve immutable comparison inputs in a separate IndexedDB store. Preserve separate IndexedDB archives, first forecasts, fixed-stage anchors, pending outcome retries, model versions and atomic writes. Confirm outcomes from authoritative results. Distinguish model ranges from calibrated confidence; do not fit weights to a small sample.
- [ ] **Stage accuracy:** History uses archived first checkpoint observations, with separate total/winner sample counts and signed bias in tooltips. NBA uses 48-minute checkpoints. New completed-match winner research remains distinct from live forecasts; overtime winners do not validate excluded regulation totals. Preserve independent shadow anchors, model versions, original evidence and outcome retries. Map to prediction-log/archive, winner-research and rendered sidebar tests.
- [ ] **Automatic soccer coverage:** fill live stats in the background using existing matched feeds and backup preference. Preserve per-source time and same-score checks; never re-age stale fragments or overwrite newer facts with failed/partial data. Persistent scheduling, priority, concurrency and quota bounds survive restart. No new timers, credentials or provider. Map to soccer-coverage, soccer-model/events and background tests.
- [ ] **Public read-only scope:** no order endpoint, trading-key form, execution callback, live-exit messages or paper-exit simulation. Preserve portfolio tracking and all legacy forecast/archive evidence; do not delete credentials or reset user settings to remove a feature.
- [ ] **Efficiency/privacy:** coalesce requests; fetch only missing/expired resources. Preserve original source timestamps, caches, quotas and cooldowns across restarts. Do not reset storage to activate updates. Skip empty interim scans and unchanged cache writes. Full-sized sidebar snapshots must fit the byte budget without silently skipping the entire restart cache. Keep credentials and raw prediction exports out of releases and logs.

- [ ] **Final-minute crypto settlement:** use fresh matched raw RTI samples for the exact [close−60s, close) average. Preserve the old horizon-return uncertainty as a floor, add the raw-increment uncertainty, retain the existing Student tails and user settings. Earlier forecasts and non-averaged assets keep their arithmetic. Missing/gapped/mismatched raw inputs retain the visible baseline estimate but cannot qualify or retain blue. No probability smoothing that delays adverse evidence. Version new forecasts separately; preserve old anchors, blue prices, archives, feed ages and all settings. Record original conditional-mean/known-window evidence at checkpoints and blue signals. Map to `tests/fifteen-settlement.test.js`, fifteen/feed/wire/history/blue/sidebar regressions.

## Verification map

- Core acceptance: `npm run package` (runs all tests before replacing the ZIP).
- 15m/chart/order changes: `tests/fifteen.test.js`, `tests/fifteen-stream.test.js`, `tests/sidebar.test.js`, `tests/portfolio.test.js`. Rendered regressions assert inspected-card pixel position, DOM/chart/focus identity, hover/scroll hold and intentional Reorder; star persistence across views/reopen/rounds; removed flags still record without display priority.
- Score recovery: `tests/score-cache.test.js`, `tests/score-recovery-sidebar.test.js` cover persisted public boards, stale timestamps/projection suppression, recovery after restart, finished removal and badge/storage failures.
- Sports/update changes: `tests/sofa-window.test.js`, `tests/sofascore-discovery.test.js`, `tests/sofascore.test.js`, `tests/peru-coverage.test.js`, `tests/sports-monitor.test.js`, `tests/background.test.js`, `tests/sidebar.test.js`, plus affected sport/feed tests.
- Blue history: `tests/fifteen-blue.test.js`, `tests/blue-observer.test.js`, `tests/blue-observer-worker.test.js`, `tests/sidebar.test.js`, `tests/background.test.js`; verify both sides, actual renderer selection, independent confirmation, exact final-two-minute boundary, unfiltered collection, one write per stage, original-price retries, restarts and strict settled denominators.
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

## 1.76.0 checkpoint accuracy, quote returns and sports coverage

- [x] Reviewed affected archive/anchor retention, separate total/winner scope and sample counts, NBA clocks, research-only winner candidates, original blue quotes, soccer source freshness/identity, persistent quota/cooldown bounds and settings isolation. Mapped recording/archive, winner-research, blue-return, soccer-coverage/model/events, background and sidebar regressions passed.
- [x] Final public package: 574 tests passed; personal suite: 123 passed. Source-only package and public index/ZIP audit passed. Existing live weights, keys, personal exit gates, provider state and frozen comparison definitions were preserved.
- [x] Reloaded the existing installed 1.76.0 sidebar. Observed compact checkpoint tables, separate sample counts/tooltips, original-ask blue returns and asset/price breakdowns, automatic soccer stats and hockey updates. Two fresh actual exports preserved prior first forecasts/results and proved new football/hockey winner research and soccer stat recording. Restored the original 15m All/BTC search view. The frozen soccer cohort replayed from the new export without changing weights.
- [ ] New NBA live recording and prospective winner accuracy, overtime settlement, API-limit recovery and storage-failure behavior were not observed live. Fixture coverage and remaining live cases are recorded separately in verification-1.76.0.md.

## 1.77.0 final-minute settlement correction

- [x] Replayed matched original raw-index anchors against the unchanged original forecasts. Later/new-export subsets reported separately with hour-cluster uncertainty. No fitted weights, unobserved fills, retroactive blue signals or guaranteed win claims.
- [x] Public 581/private 176 regressions pass. Exact window, both directions, custom profiles, stale/gapped evidence, clearing unsupported blue, transport and atomic history tests added; existing layout/pace/quote/trade guards retained.
- [x] Actual local History export saved and existing personal 1.77.0 reloaded; 15m → All forecasts and charts observed. Keys/settings/weights and cash-out untouched. No provider/cache/history reset.
- [ ] Actual final-minute corrected observation and subsequent new-model blue settlement remain to be observed; verification-1.77.0.md distinguishes them from tests.

## 1.77.1 continuous transition

- [x] Phase in the corrected target/uncertainty over the preceding minute; preserve exact old arithmetic at >=120 seconds and full correction at <=60. No temporal smoothing of new adverse prices. Endpoint/continuity regression and independent original-anchor replay pass.
- [x] Full package 582 public/private 176 tests pass. Actual installed version 1.77.1 and automatic 02:44 ET updates observed. Nine final-minute pending-data states retained nine estimates/charts and withheld blue during raw warm-up. A warm applied live sample and new-model settled blue remain unobserved, explicitly recorded in verification-1.77.1.md.

## 1.77.2 sports feed recovery

- [x] Reviewed persistent-cache/freshness, sports filters/pace, forecast and settings isolation, atomic history and public read-only contracts. Captured HTTP-200 null score batches; parsing regressions retain healthy matches across empty batches and still reject malformed data. Focused recovery tests cover cold restart/outage, original timestamps, stale rendering, normal retry/finish, bounded snapshots and storage/badge failures.
- [x] Public package 587 tests; personal suite 176; public audit 218 indexed files. Final installed 1.77.2 All and Soccer views loaded, then Soccer retained 64 cards across three automatic check timestamps with no errors. Model/local configuration hashes matched. Persistent outage recovery remains fixture-tested rather than independently observed in production; see verification-1.77.2.md.

## 1.77.3 compact forecast checks

- [x] Reviewed original immutable forecasts/anchors, blue side/price/cohort integrity, strict settlements, model/time separation, history/privacy, owner-only exports, bounded transport and settings/weights isolation. New analytic and export regressions verify settled-only original-price returns, 100-cent/Tracking exclusions, duplicate and malformed rejection, compact/full protocol and preserved source data.
- [x] Full source-only package: 591 public tests; personal suite: 176. Actual installed 1.77.3 compact export saved using computer use, original evidence independently recomputed, pre-task model/config hashes retained and public privacy audit passed. Restored actual 15m → All/BTC search/30-minute chart; no dialog remains. No live weights/settings/order changes. Limits and fixture-only cases are recorded in verification-1.77.3.md.

## 1.77.4 blue-time indicator evidence

- [x] Reviewed original blue/cohort/side/price/source-time contracts, exact stage boundary, retries/atomic writes/restarts, old-record preservation, bounded transport/export privacy, chart/scroll stability, persistent caches and live-weight/settings isolation. Capture EMA/Stoch/volume only when an unseen stage is queued; keep one original snapshot through retries, separate first and late observations, and never backfill older blue entries. No new provider requests or model/signal changes.
- [x] Full package: 595 public tests; private overlay: 176; public index/ZIP audit: 222 files. Actual installed 1.77.4 saved first and final-two-minute blue observations with original 71-cent price, matching EMA/Stoch/volume and source timestamps; canonical records independently verified. Eight model/local-config hashes unchanged. Restored Soccer → All and closed task diagnostics. Separate early/later live qualification, real write-failure/restart and missing-indicator cases remain fixture-only; see verification-1.77.4.md.

## 1.77.4 prospective offline blue warning review

- [x] Reviewed original prices/source identity, no retrospective journals, separate stages/models, complete native settlements, outcome-independent whole-round selection, causal training/held-out volumes, missingness, correlated-hour uncertainty, private outputs and no live/runtime/configuration edits. Focused offline regressions verify those contracts, false alarms, lost/winning signals, collection/settlement gates and immutable input.
- [x] Full public suite: 600 passed; focused offline suite: five passed. Existing saved compact export correctly has no prospective cohort. Eight preserved model/config hashes match; runtime sources, installed build and existing ZIP unchanged. Public index/ZIP audit and whitespace checks passed. Actual prior collection and unobserved future scoring are distinguished in verification-1.77.4-blue-indicator-review.md. No extension release or reload.

## 1.77.5 automatic signal-indicator comparison

- [x] Reviewed original indicator/source/price identity, unchanged frozen protocol, outcome-independent whole-round selection, independent timing groups, strict native settlements, immutable evidence/restart/retry behavior, bounded changed-ID reads, existing timers only, private outputs and no settings/model/order changes. Shared pure math keeps the CLI and automatic runner identical. Mapped offline/automatic, background and rendered History regressions cover these contracts.
- [x] Source-only package: 609 public tests; private overlay: 176; public privacy audit: 232 indexed files. Actual installed 1.77.5 History showed Signal indicators collecting all three timing groups, with no error and prior history retained. Restored 15m → All and closed the task tab. Eight model/local-config hashes unchanged; 80 personal installed files match the build manifest. Production completion/restart/failure cases remain fixture-only, explicitly recorded in verification-1.77.5.md.
- [x] Actual collecting-state reload follow-up: all 12 original blue observations and comparison/settings hashes survived unchanged; eight fresh accepted observations with EMA/Stoch/volume were recorded after restart without manual refresh. Existing 30-second collection alarm verified; mature counters matched archive-derived counts. Seven focused regressions passed again. Pending-selection restart, completed cohort and real storage failures remain unobserved live; verification-1.77.5.md records the distinction.

## 1.77.6 closed-sidebar blue recording

- [x] Found and scoped the missing closed-sidebar detector; prior live verification only proved recording with a visible sidebar. Preserve shared blue thresholds/model math, exact signal-time snapshots, immutable first/late stages, persistent original retries and provenance. Use the existing offscreen tick/stream, coalesced cache-backed reads and unchanged quota/cooldown limits. No model/key/settings/order changes. Separate background watchlist origin from actual sidebar captures; preserve old comparison evidence and never backfill missed signals.
- [x] Full package: 615 public tests; personal overlay: 176; public privacy audit: 236 indexed files. Eight model/local-config hashes and all 81 installed build-file hashes match. Actual 1.77.6 Soccer updates/observer checks observed; with the sidebar closed, six original-price/EMA/Stoch/volume stages across three markets were committed, four while the inspector was also closed. All six and forecast/API setting hashes survived another reload unchanged; background checks resumed. Restored 15m → All, closed diagnostics. A new blue specifically during the visible sports interval, early-first/later-stage separation, real failure recovery and completed comparison remain unobserved live, explicitly distinguished in verification-1.77.6.md.

## 1.77.7 background sports startup

- [x] Reviewed shared score reads, sports/15m isolation, normal versus forced refresh, hockey enrichment, persistent original timestamps, quota/cooldown preservation, model/key/settings isolation and archive/blue capture contracts. The existing offscreen worker now starts sports reads immediately and checks every fifteen seconds without waiting for a sidebar. Score work is single-flight and does not delay the monitor's five-second 15m work. Existing browser alarms remain fallback; no timer/provider/order path or forced refresh added.
- [x] Package 619 public tests; personal overlay 176; index/ZIP privacy audit 239 files. Eight preserved model/local-config hashes and all 81 installed files match. User reloaded; installed 1.77.7 observed and actual sports/shot updates seen. Native timeouts blocked an independent closed-panel sports trace and live dropdown check; these remain explicitly unobserved in verification-1.77.7.md.

- [x] StreamEast scope review: retain provider priority, match both teams/sport/kickoff, reject college-basketball and unsafe/ambiguous links, use original explicit-zone start times, persist normal feed caching/cooldowns and learn only public schedule rows. Add one bounded credential-free catalogue request to the existing stream job and the requested domain to host/content-script allowlists. No player/iframe extraction or playback-latency claim.

## 1.77.8 soccer page coverage

- [x] Reviewed source identity, exact kickoff/home/away mapping, score agreement, partial/missing versus zero, independent original stat/player timestamps, immutable forecast settings, bounded credential-free page reads and user-tab ownership. Confirmed Peru Liga 1 exists on the existing ESPN feed; add its exact competition mapping. Add a public Sofascore DOM collector and persistent single-page/global-minute/per-match attempt bounds for inactive-page refresh for previously matched source URLs; never automate the user's visible source pages or infer missing players/ratings.
- [x] Live source-format follow-up: ESPN reports a red-card minute as `45'+2'`; normalize the provider's minute notation before the unchanged shared model sees it. Peru integration regression verifies both apostrophe styles, unchanged projected totals and continued withholding for unknown clocks; retain shared pace/layout and original freshness contracts.
- [x] Final source-only package: 624 public tests; personal overlay: 176. Actual installed 1.77.8 refreshed 327 sports games with the sidebar closed, captured independent Sofascore team/player fragments, and rendered shots/possession plus player details in Compare. StreamEast matched NHL link observed in the actual dropdown. Final added-time-card normalization rebuilt/reloaded; numeric soccer projection observed again. Eight model/config hashes and 83 installed build hashes retained; privacy audit and live limits recorded in verification-1.77.8.md. No weights, API settings, order or exit changes.

## 1.77.9 automatic soccer source discovery

- [x] Reviewed read-only/public isolation, source identity, exact event IDs, both ordered clubs/kickoff, youth and rematch ambiguity, original stat/player freshness, upcoming non-forecast evidence, shared single inactive worker, fair bounded attempts, persistent directory/miss/ownership state, unchanged models/settings/keys and existing background startup. Seven discovery regressions plus prior page/Peru/background tests pass, including executing the real hidden-page directory controller. No UI added.
- [x] Source-only package: 631 public tests; personal overlay: 176; eight model/config hashes and 83 installed hashes unchanged. Actual installed 1.77.9 collected 106 directory candidates and automatically verified Odisha–Goa's exact event/kickoff with zero side-panel contexts. Link/source timestamps and API/forecast fingerprint survived reload; normal All → All cards restored. Completed-artifact privacy audit and remaining live coverage gaps are recorded in verification-1.77.9.md.

## 1.77.10 live-only page collection

- [x] Reviewed no-request idle startup/reload, existing live discovery, shared pace, exact event/score/source proofs, original caches/quotas/attempts, user-tab ownership, model/settings isolation and public read-only packaging. Remove upcoming-game page opens and next-day prewarming; retain automatic live lookup. Test cold/restarted upcoming/paused/delayed/hidden states without writes or page creation, plus confirmed-live transition and all original source/stat regressions.
- [x] Final source-only package: 632 public tests; personal overlay: 176; eight model/config and 83 installed hashes retained. Actual 1.77.10 worker reported zero live soccer and preserved nine links/lastRun with no new source worker across 72 seconds of updates. Actual offscreen iframe was blocked by Sofascore's frame-ancestors policy; removed probe without modifying security headers or monitor code. API/forecast fingerprint unchanged; restored 15m → All. Completed-artifact privacy and remaining limits are in verification-1.77.10.md.
- [ ] A new live soccer capture and actual rendered player/team stats remain pending a live monitored match; fixtures alone cannot complete that check. Next listed matches in the observed cache start at 03:30 ET on December 9.

## 1.77.11 dedicated minimized source window

- [x] Reviewed source identity/freshness, live-only work, original persistent caches/cooldowns, exact exclusive popup ownership, focus/minimize behavior, user takeover, restart recovery, idle cleanup, source navigation bounds, settings/weights isolation and public read-only packaging. Six new window regressions plus original source/Peru/background checks pass (21 focused tests). The real source manager now uses the window transport, never a working-window tab fallback.
- [x] Actual Brave ignored minimized state on creation while remaining unfocused; explicit minimization succeeded without changing focused window or its four-tab count. Add a creation-only preparation step restricted to the new unfocused exclusive tokenized idle page. A dedicated regression keeps this exception separate from restored/reused user windows, which must never be minimized again.
- [x] Follow-up exposed a pending idle-page URL during window creation. Accept only that exact pending idle URL on an empty/about:blank fresh page; wait at most two seconds for the initial minimize transition before loading a source. Preserve the initial failed observation separately; the asynchronous-startup regression passes without weakening restored-window checks.
- [x] Final source-only package: 640 public tests; personal overlay: 176; eight model/config and 84 current build hashes match. Actual minimized/unfocused creation, unchanged working-tab count/focus, 55-link source read, static idle loading, park/reuse across reload and isolated test cleanup observed. Production popup independently minimized/unfocused and live Al-Rayyan player capture observed (11 per team); full team-stat/actual-sidebar proof remains open. API/forecast fingerprint unchanged; completed privacy audit and startup failures are recorded in verification-1.77.11.md.


## 1.77.12 no logo collector window

- [x] Removed idle image navigation. Match pages remain unchanged between checks; same-match jobs skip reload. Directory completion closes its isolated popup; completed match windows close when no live games remain.
- [x] Focused transport/source/monitor regressions: 23 passed, including exact legacy logo cleanup, user takeover guards, no working-tab fallback, restart/cache/settings preservation.
- [x] Full package: 642 public tests; private overlay: 176 passed. Installed 1.77.12 removed the recorded logo, production used a minimized real match, and an isolated lifecycle check proved unchanged URL/reuse/closure. Eight model/config and 84 build hashes match. Full new live stat/sidebar coverage remains unobserved; see verification-1.77.12.md.


## 1.77.13 Sofascore missing-score recovery

- [x] Dynamic prefixed Statistics/All panels read full-match shots/possession. The source controller waits for metadata and rendered stats before switching to players.
- [x] Past-start missing-scoreboard placeholders can discover sources; future and explicit pauses remain excluded. Only exact teams/kickoff plus a fresh explicitly live page clock recover scores. No directory-only activation, stale re-aging, canonical finish reversal or fresh-primary override.
- [x] Mapped parser/discovery/background integration: 42 passed. Original field timestamps, restart persistence, user-window guards and Min / goal remain covered.
- [x] Full package: 646 public tests; private overlay: 176. Actual 1.77.13 automatically discovered Adelaide–Sydney, recovered LIVE 0–2 and rendered shots/possession in the sidebar and Compare. Subsequent automatic clock update observed; weights/API fingerprint and eight preserved hashes unchanged. Coverage limits: verification-1.77.13.md.


## 1.77.16 halftime continuity

- [x] Explicit source-header Halftime works without MM:SS. Existing bounded owned probes re-confirm status separately from unchanged score/stat timestamps; passive repeats and wrong nonces do not extend freshness. Restart preserves confirmation, which expires without checks and has a bounded halftime duration.
- [x] Verified newer source progress can lead delayed Kalshi data; score/half regression, newer primary timestamps, explicit pause/future/conflict and finish guards stay covered. Focused source/background regressions: 45 passed. Min / goal and production model weights remain unchanged.
- [x] Full package: 652 public tests; personal overlay: 176 passed. Installed 1.77.16 observed; current weights/API fingerprint and eight model/config hashes preserved. Actual halftime/card stats observed; final-version ordinary scheduled source job saved owned proof and rendered minute 55, shots 3–9/on target 2–4/possession 52%–48%, delayed=false. Repeated unchanged halftime cycles remain fixture-tested; see verification-1.77.16.md.

- [x] Source reader version migration reloads only the owned page once per installed build. Actual primary tab anchors activate before reading; return to Statistics after players for ongoing updates. Mapped source/window/controller regressions: 29 passed.

- [x] Brave can report document.visible in a minimized popup. Source controls and confirmation now require a nonce-scoped background permission check against the transport's actual minimized/unfocused ownership. Recheck before controls, reject restored/moved/foreign pages and stop on denial; no new provider requests. Focused source/window/background suite: 58 passed.

## 1.77.17 soccer discovery and public match details

- [x] Reviewed missing-score discovery, explicit scheduled/paused/finished guards, safe women-name matching, fair persistent scheduling, original freshness and quota/cooldown preservation. New unfollowed soccer fixtures remain eligible for independent verification; scheduled kickoff alone never establishes live play.
- [x] Confirmed XI is separate from usual-starter/season evidence. Team-owned live General player stats retain missing values, original timestamps and matchup order. Existing compact Compare sections are reused. Models, pace and public read-only scope remain unchanged.
- [x] Full packaging: 658 public tests and 176 personal tests passed. Observed normal automatic directory and new-alias match captures, actual team stats, both confirmed XIs and expanded player details in the installed sidebar. Forecast/API fingerprint and all model/local-config hashes unchanged; see verification-1.77.17.md for evidence and limits.

## 1.77.18 entered soccer and source-window reuse

- [x] Reviewed verified portfolio identity, primary/execution account isolation, separate account caches and original timestamps, complete snapshot reconciliation, shared cooldowns and restart behavior. Sports can combine primary and the non-primary account identified on the actual Positions page; default 15m/private execution snapshots stay primary.
- [x] Reviewed single-window ownership, minimized/focus guards, directory/match reuse, user-close backoff, source cache/retry preservation and no working-tab fallback. Repeated directory jobs now reuse the same source popup. An externally closed collector is not immediately recreated.
- [x] Focused account/discovery/window regressions: 85 passed, including non-primary signing/cache isolation, failed reads preserving entry markers and restart-safe window reuse. Models, pace, weights, keys and archives are unchanged.
- [x] Full source package: 663 public tests; rebuilt personal edition: 176 tests. Public privacy audit: 256 files. Actual Sub-account 1 holding appeared entered at the top; primary cache remained account 0, API/forecast fingerprint and all model/local-config hashes matched. Observed the same minimized/unfocused source window/tab across normal match transitions. Removed diagnostics; see verification-1.77.18.md for live limits.

## 1.77.19 all-subaccount entered markers

- [x] Read-only discovery of all existing account IDs (including zero-cash accounts), deduplicated across exchange rows; persist identities only, original directory time and retry deadlines. Cache the directory for five minutes and reuse independent per-account position caches. No account mutations or extra timers.
- [x] Combine held event identities for sports and 15m display without netting opposing positions across accounts or merging execution quantities/capital. Primary snapshots, manual orders and private exits retain their original account. Prices/primary execution evidence do not wait for all-account display reads.
- [x] Reviewed entry/sale reconciliation, malformed/partial/failed reads, cache/restart behavior, shared rate limits, unchanged pace/models/settings and the single minimized source window. Focused tests: 43 passed.
- [x] Full public/private/package/privacy checks: 666 public tests, 176 personal tests; 257-file public audit; eight protected hashes and 84 installed file hashes matched. See verification-1.77.19.md.
- [x] Activated 1.77.19 and verified authenticated discovery plus complete independent caches for accounts 0–4. Aggregate returned 13 event identities without execution positions. Actual All sidebar showed nine primary football combo legs entered; subaccount 1 soccer holdings remained cached after their matches finished and left the game catalog. Forecast/API fingerprint matched. Accounts 2–4 were empty; new non-primary live/15m entries and sale/settlement cases remain unobserved, recorded in verification-1.77.19.md.

## 1.77.20 Sofascore hub and match tabs

- [x] Reviewed one directory hub, bounded owned match tabs, reuse across restart, manual-close cooldown, minimized/focus/foreign-page guards, no working-tab fallback, and finished/hidden/idle cleanup. Preserve source caches, freshness, directory/provider backoff, account tracking and weights/keys.
- [x] League controls are limited to collapsed disclosures labelled by football tournament links; never toggle calendar, profile, favourites or already-open sections. Only nonce-authorized background collector pages receive controls.
- [x] First focused suite: 68 passed; first full package: 669 public tests. Initial installed observation showed separate match tabs in the retained collector. Fixed migration to create the hub even when the next scheduled job is a known match; directory probes now revisit the retained hub at the existing five-minute bound even when all current matches have links.
- [x] Final transport/discovery, package/private and installed dedicated-window checks completed in 1.77.22. See verification-1.77.20.md for intermediate failures and verification-1.77.22.md for final evidence and limits.

- [x] Actual Brave popup tab creation redirected into the working window. Replaced that legacy transport with an idle/exclusive one-time migration to a minimized normal window; wrong-window new tabs are immediately retired using their exact returned ID and source URL. No adoption/movement of user tabs. Recheck final full suite and activation.

- [x] Actual hub had no receiving reader after page creation. Add one scoped recovery reload only for a complete, verified owned page with a missing receiving end; persist ten-minute recovery backoff across restarts and never recover a restored/foreign/moved source. Existing caches and original observation times are untouched.

- [x] Directory probes retain bounded public expansion counts and the original probe time for read-only verification without attaching a browser debugger to the source page. No player/account payload is added to diagnostics.

## 1.77.21 final hub reader activation

- [x] Version the final source reader separately so owned pages reused from the development build reload their reader once. Preserve all source/cache/retry times, account tracking, model/configuration hashes and archives.
- [x] Intermediate 671-test package and 176 personal tests passed; activated and observed dedicated minimized window. Final live hub-layout and packaging checks are recorded in verification-1.77.22.md; the final live layout has no league disclosure controls.

## 1.77.22 explicit owned hub verification

- [x] An explicit setup hub probe reuses the normal owned worker/nonce, coalesces with active work and leaves automatic directory/cache/quota deadlines unchanged. Read-only public expansion counts persist with their original time. No extra UI, timer, account action or weights/settings change.
- [x] Final package: 672 public and 176 personal tests passed; eight protected hashes and 84 installed build hashes matched. Actual one minimized/unfocused window contains hub plus five matches, with no Sofascore pages in working windows. Live selected/lower leagues enabled; current live layout renders league groups directly (no disclosures). Final report distinguishes observed behavior from fixture-only coverage; see verification-1.77.22.md.

- [x] Reproduced minimized/background timer starvation in the directory reader. Expansion and quiet-render passes now yield through existing permission IPC instead of timer sleeps. The expander regression deliberately never fires page timers; protected controls and denied ownership remain covered.

## 1.77.23 settled-game retirement

- [x] Existing batched event read includes finalized winner markets; retire only an exact, complete mutually exclusive finalized match result with one winner and valid settlement times. Closed/suspended/missing markets, partial results and settled totals/halves never prove completion. No forecast outcome is manufactured.
- [x] Finished favorites/tracking and followed-card metadata clear together; recovery board is updated. Restart/outage, independent accounts, live hockey, market filters and Min / goal contracts remain covered. Focused market/background suite: 36 passed; full public package: 674 passed; personal overlay: 176 passed. Eight protected hashes and 84 installed build hashes matched.
- [x] Installed 1.77.23: actual All sidebar removed both December 11 Australian women's matches while retaining current games. Read-only checks confirmed their tracking/favorite/followed/recovery rows were gone; later automatic sidebar refresh kept them absent. Forecast/API fingerprint unchanged; diagnostics closed. Observed evidence and unobserved live cases: verification-1.77.23.md.

## 1.78.0 NBA availability in Compare

- [x] Exact NBA matchup/team identity, one shared two-minute keyless league cache, persistent source/note timestamps and cooldowns, missing/conflicting/stale reports and safe text rendering are covered. Report updates do not change weights, keys, forecast/archive inputs or public read-only scope.
- [x] Focused suite: 40 passed. Background reports do not block scores, refresh after TTL and survive restart without new requests; hidden NBA makes no injury requests. Rendered Compare updates preserve history nodes, scroll and collapsed reports. Full package and clean public-index checkout: 679 passed each; personal overlay: 176 passed. Public audit: 266 files; eight protected and 85 build hashes matched.
- [x] Actual installed 1.78.0 NBA Compare showed Nets/Pistons injury names, status, reason, original note dates and ESPN time beside existing history. New live status transitions and actual closed-sidebar/restart cases were not observed and are distinguished from tests in verification-1.78.0.md.

## 1.78.1 safe PWA launch

- [x] Reviewed guarded native launch, owned single companion, restart reuse, normal sidebar behavior, companion link navigation and strict personal ticket document ownership. No cache reset, new polling, permissions, keys or weight changes.
- [x] Full package: 686 public checks; personal overlay: 177 checks. Eight protected hashes matched. Installed 1.78.1 PWA launch/reuse/minimize-restore and normal native sidebar observed, with automatic refreshes and no new crash report. User confirmed the view. Restart/navigation-away and private ticket cases are fixture-only; see verification-1.78.1.md.

## 1.78.2 companion links

- [x] Reviewed exact original app tab/window routing, owned companion sender checks, restored app focus, external-link behavior, stale source fallback and persisted launch origin. No new permissions, timers, model/key changes or feed requests.
- [x] Final package: 691 public checks; personal overlay: 177 checks. Eight protected hashes matched. Actual 1.78.2 companion soccer and 15m links navigated the original Kalshi PWA while preserving the companion. Initial live URL-redaction fallback was corrected using the existing top-frame reader, with no new permission. Other routing cases are regression-tested; see verification-1.78.2.md.

## 1.78.3 companion persistence

- [x] Reviewed shared routing for all supported sports and 15m, durable owned normal-window bounds, safe missing-display fallback and companion-only view/filter/search/scroll persistence. No new permissions/feed requests or model/key/cache changes.
- [x] Final package: 697 public tests; personal overlay: 177 tests. Eight protected hashes matched. Actual 1.78.3 saved the user-selected placement; both close/reopen and extension reload/reopen matched all four position/size values exactly and retained Hockey. Hockey link opened the same Kalshi PWA. Initial default placement was reported by the user and is distinguished from final proof; other fixture-only cases are documented in verification-1.78.3.md.

- [x] 1.78.3 public release preparation: clean public-index package passed 697 tests and privacy audit; ZIP source entries matched the tested public source. Private directories remain untracked and eight protected hashes unchanged. Release digest is recorded in verification-1.78.3.md.

## 1.78.4 Saudi cautions and team names

- [x] Verified exact aliases and Saudi ESPN fixture/history matching; no fuzzy club matching. Compact scoring labels separate recent-five attack from season attack and goals allowed, require at least five completed games, preserve source times and exclude the current match. Saudi games remain visible; the earlier requested 70-minute hide rule was removed before activation.
- [x] Initial package: 706 public and 177 personal tests passed. Installed 1.78.4 popup entry/reentry and sidebar caution observed; Compare season history loaded. A cached-history metadata gap was found and is being corrected.
- [x] User-requested compact league positions are covered by 1.78.5 below; actual Saudi cautions/page entry and Compare were observed.

## 1.78.5 league positions

- [x] Shared six-hour persistent league table cache; exact team/competition/season checks; group standings are not mislabeled as league positions. No keys, permissions, model weights or archive changes. Page annotations preserve the original React heading and leave all ticket controls untouched. Missing ranks stay blank.
- [x] Initial final package: 712 public checks and 177 personal checks passed. Actual 1.78.5 Kalshi heading, companion cards and Compare show Al-Fayha #12 / Al Nassr #3; tooltip points/games and Saudi scoring labels observed.
- [x] Final package: 713 public tests; rebuilt personal overlay: 177 tests. Original-source time regression passed; 8 protected hashes unchanged; public audit 281 files; 83 source-matched ZIP entries. Actual installed final rebuild retained #12/#3 and scoring labels after reload. Remaining fixture-only cases and initial scoring gap are documented in verification-1.78.5.md.

## 1.78.6 shared soccer coverage

- [x] Initial diagnosis: shortened club names rejected; no search fallback; standings never collected; player header abbreviations/colspans differed from the parser. Supplied South African fixture has visible stats and a full standings table.
- [x] Added shared name-token matching with youth/women guards, bounded owned-hub search, current stat/player columns, independent persisted standings and season-first scoring labels. Source/window ownership, both opponents and kickoff remain required; no live weights or keys changed.
- [x] Completed through final 1.78.13: 733 public/177 private checks, eight actual current Compare matchups, automatic upcoming standings and Kalshi heading ranks. Initial failures retained in versioned reports.

## 1.78.7 source delivery follow-through

- [x] Found a runtime scheduling gap: a newly opened probe did not receive instructions until the next sports refresh, when its 30-second lease could already be expired. Dispatch now occurs on creation; document-idle readiness recovers a missed initial message using the exact owned tab and current lease.
- [x] Reader handshake, 30-second cadence, restart, foreign/expired/user-active rejection and public-only source diagnostics have mapped regressions in `tests/sofascore-discovery.test.js`.
- [x] Actual current directory inspection found the favourite control is a sibling of the event link. Read the two rendered team labels as a fallback; fixture and kickoff verification still follows.
- [x] Live Atromitos inspection verified team-image IDs disambiguate the short player-table label AEK. Owned waits use a bounded background delay rather than rapid IPC loops or throttled page timers.
- [x] Actual PSG source showed 19–2 shots and 69–31 possession in added time. Added-time header format was rejected by the old snapshot clock parser; normalized it while preserving score/minute matching, with 45+ and 90+ regression cases.
- [x] Verified rank output uses the matched Kalshi display names after source identity checks, so shortened page headings can render the same ranks as the companion. Original provider names remain in stored evidence.
- [x] Final 1.78.13 packaging and multi-game observations passed. The user's reloaded 1.78.6 still lacked PSG, Atromitos and Polokwane data; preserved as an observed failure, not a successful activation.

## 1.78.8 collector ownership recovery

- [x] Actual background diagnostic confirmed 1.78.7, but its host still had a 1.78.0 page and reported in-use. No collector window existed separately in the current window inventory.
- [x] A changed/mixed/moved collector window is now relinquished untouched, and replaced by one fresh minimized isolated collector. A persisted 30-minute bound prevents replacement loops. An exclusive restored/focused source window still pauses without replacement. Mapped regressions: `tests/sofa-window.test.js`.
- [x] Final minimized/exclusive collector and automatic multi-game capture verified in 1.78.13; original ownership failure retained.

## 1.78.9 search continuation

- [x] 1.78.8 actual collector is minimized, exclusive and searching. Current Compare still lacks Atromitos/GVVV data. Successful search candidates could wait behind every untouched upcoming fixture before the follow-up match read. Prioritize an eligible same-class continuation before a new search. Preserve live-before-upcoming and retry deadlines.
- [x] Add bounded public-only collection stages and eligibility facts to the existing diagnostic, including identity rejection and error class; no settings, positions, nonces or HTML. Correct directory diagnostic timestamp ordering.
- [x] Eight current source-to-Compare matchups plus an upcoming source handoff observed in final 1.78.13.

## 1.78.10 open Compare updates

- [x] Observed GVVV and Atromitos Compare populated in the actual sidebar; Greek #12/#3 season rates, match stats, lineup and player sections verified. Found open soccer Compare did not consume subsequent enrichment/score pushes.
- [x] Recompose open soccer Compare from existing cached data on render; patch existing DOM and preserve open details, focus and scroll. Shared Compare composition now owns fresh rank/season augmentation, removing duplicated background logic. Correct direct source links for live stats. No additional requests or live model changes.
- [x] Full checks and installed verification complete through 1.78.13; open Compare clock update preserved its expanded player section.

## 1.78.11 remaining club mappings

- [x] Actual source checks identify El Mahallah as Ghazl El Mahalla FC (event 16739029) and Madeira as CS Marítimo (event 17616020), both Dec 16 at 18:00 UTC against the expected opponent. The Madeira-name search returned a historical União da Madeira match, which the kickoff gate correctly rejected.
- [x] Map and search verified provider names; reject Baladiyet/União lookalikes. A distinct corrected query can run once without shortening the previous deadline; its own query/deadline persists. Nearer upcoming kickoffs precede farther untouched searches, while live work and ready continuations stay first. Upcoming games with an ESPN rank still discover their missing Sofascore fixture link.
- [x] Final package/private checks and all eight current Compare observations complete through 1.78.13; missing Madeira metrics confirmed absent from the actual source tabs.

## 1.78.12 identical source-page identities

- [x] Actual minimized hub contains today's correct Al-Masry/Ghazl El Mahalla result, but page reader did not accept it. Manifest omitted context.js although the worker and parser fixtures loaded it. Load shared normalization first in the source content world; test the exact manifest script sequence against Al Masry, PSG and Madeira plus wrong-club guards.
- [x] Manifest-script regression, full public/private checks and actual Al Masry automatic discovery/capture/Compare verified in final 1.78.13.

## 1.78.13 pregame collection fairness

- [x] Actual 1.78.12 repeatedly refreshed the eight live pages while no upcoming match link was prepared. Reserve one upcoming search turn every two minutes ahead of known live refreshes, continue successful searches promptly, and keep unknown live matches first. Persist the reservation across restarts. Existing 15-second global and per-match retry limits remain.
- [x] 733 public/177 private tests, 291-file public audit and 84 source-matched ZIP members. All eight protected hashes unchanged. Installed 1.78.13 verified all eight current matchups, automatic Jagiellonia pregame ranks and actual Kalshi rank badges. Temporary tabs closed; prior Compare restored. Unobserved cases retained in verification-1.78.13.md.

## 1.79.0 team standings fallback

- [x] Shared team-table parser uses public SportsTeam identity, exact club URL, current season, full All table and W/D/L arithmetic. Separate club league/source/time; partial sides remain visible without invented ranks. Existing live weights and local API configuration preserved.
- [x] Owned minimized collector accepts only verified team paths, bounded jobs and persistent per-club retry/cache; team tabs retire after capture. Match metadata supplies club links. Optional Gemini proposes only source URLs via cited Google Search; numeric standings require actual source-table validation. No key means no Gemini requests; persisted daily/global/fixture bounds survive restart.
- [x] Final 744 public / 177 private checks; 295-file privacy audit, 85 source-matched ZIP files, eight protected hashes unchanged. Initial actual Palace card/Compare partial standings verified; ten independent club tables across five fixtures captured automatically.
- [x] After user reload, the authenticated background checker observed actual SIDE_PANEL card ranks for both teams across Majadahonda/Osasuna, GVVV/Feyenoord, Palace/Sunderland, Hoek/Alkmaar and PSV/Vitesse with separate league labels. Compare was not open in that follow-up. Actual read exposed an older cache mismatch, tracked and corrected separately in 1.79.1.

- [x] Native Mac reads repeatedly timed out after initial actual Palace card/Compare observation. Add a fixed read-only soccer DOM report to the existing authenticated SIDE_PANEL checker: bounded public title/rank/league/record/stat labels only, no portfolio/filters/favorites/settings/HTML. Mapped parser/worker/window/Compare/Gemini regressions in team-standings, gemini-clubs, sofa-window, league-ranks, feed-checks and sidebar-check tests.

## 1.79.1 stale club-rank correction

- [x] Actual final 1.79.0 SIDE_PANEL checker now works after the user's reload. Both ranks rendered for Majadahonda/Osasuna, GVVV/Feyenoord, Palace/Sunderland, Hoek/Alkmaar and PSV/Vitesse with their own league tooltips. Found older 1.79.0 cached Liverpool men's rank still displayed on Burnley Women/Liverpool despite strict new URL matching.
- [x] Validate existing per-club rank supplements against this exact fixture's verified club URLs whenever applied or attached. Remove only mismatched rank sides, retain correct independent ranks, all other cached fields, original timestamps, provider quotas, settings and archives. Regression checks cover persisted-cache replay.
- [x] Full package 746 public / personal overlay 177 tests passed; 296-file privacy audit and 85 source-matched ZIP members. Eight protected hashes unchanged.
- [x] Activated through 1.79.2: actual native SIDE_PANEL background checker observed the incorrect women-fixture Liverpool rank removed and correct men's/cross-league pair ranks retained. Prior 1.79.0 activation failure remains in the versioned reports.

## 1.79.2 final-two-minute blue window

- [x] Initial background check still observes actual SIDE_PANEL 1.79.0, including the incorrect Liverpool men's #4 on Burnley Women/Liverpool. Palace/Sunderland and Majadahonda/Osasuna both retain their proper league ranks. This is activation evidence, not proof of the 1.79.1 correction.
- [x] Restrict visible blue, tracking, badge and new background observations to 0 < time remaining ≤120 seconds. Earlier strong candidates remain purple. Preserve probability/model source, settings, original history, pending records, feed caches and all quota timestamps.
- [x] Boundary/restart/recording/rendering regressions passed. Full package 748 public / 179 personal checks passed; all eight protected hashes unchanged and 85 ZIP members match src.
- [x] Final privacy audit passed for 298 indexed files; diff whitespace checks passed.
- [x] Actual native SIDE_PANEL now reports 1.79.2 after reload. Women-fixture mismatch gone; both-team badges preserved across six verified pairs, including legitimate men's Liverpool. Agent-owned background tab only, closed after read. Natural live 15m boundary not observed during the soccer-only check; exact-window public/personal regressions pass.

## 1.79.3 reserve-club discovery

- [x] Own background source tab confirmed Beerschot / Club NXT U23 at the expected Dec 16 19:00 UTC kickoff, with full table ranks #1 / #12. Actual 1.79.2 diagnostic showed the collector already had that source table but could not match Kalshi's Club Brugge KV II (NXT) name.
- [x] Add exact verified Beerschot/NXT aliases across shared identities and source searches; keep Club Brugge first team, other youth and women's identities separate. Search fallback tries the full matchup, then either team's name, at most three queries inside the existing 15-second owned job. Both opponents, exact source event and kickoff validation remain mandatory. Persistent job quotas/deadlines and the minimized source window remain unchanged.
- [x] 72 focused identity/discovery/source-page/cache/Compare checks pass. Senior/youth/women/opponent/kickoff rejection remains; original cache times survive restart without fetching or writing settings.
- [x] Completed-route package: 754 public / 179 personal tests passed; 299-file public audit, 85 source-matched ZIP entries, all eight protected model/config hashes unchanged.
- [ ] Activated actual Beerschot #1 / Club NXT #12 card proof; 1.79.3 personal build ready and reload requested.
- [x] Real source check found single-club All search returns a team rather than its live fixture. Added a bounded owned club-page continuation: public SportsTeam identity and exact canonical URL first, then both-opponent fixture rows, prefer explicitly Live over historical/postponed rows, final match metadata/kickoff validation unchanged. Persist at most two team candidates/tried URLs; close team tabs through existing minimized-window ownership. No extra timer or shortened retry deadline.
- [x] Expanded focused suite: 93 passed, including the observed club-page DOM, current Live versus postponed event, restart-safe worker continuation and exact final metadata rejection.

## 1.79.4 scoring warnings from standings

- [x] Own source tabs verified Atlético Madrid #3: 37 scored / 22 allowed in 17 LaLiga games, and Arosa #15 of 18: 20 scored / 26 allowed in 15 Segunda Federación games. The scoring warning used only completed-match history despite verified source table totals being available. Actual diagnostic currently reports 1.79.2; working tabs/settings were untouched.
- [x] Use fresh, exact-team season standings as an automatic warning fallback, preserving the existing ≥2 scored/game high-scoring threshold. Keep scored/allowed separate, original timestamps and honest includes-live scope. Add opponent rank context only when its own complete table proves bottom-quarter placement; never compare raw ranks across different leagues. New optional league size preserves old caches and adds no requests.
- [x] Final package: 760 public / 179 personal checks passed; targeted suite 43, 300-file privacy audit, 85 source-matched ZIP files and eight protected model/config hashes unchanged.
- [x] Initial activation was blocked; retained in the versioned report. Dec 16 follow-up: agent used Brave's native Window menu to select its own secondary-monitor Extensions window, clicked Matchday Reload and observed the explicit Reloaded status. Opened actual SIDE_PANEL; native AX and authenticated background checker confirmed 1.79.4 scoring warnings. Sporting CP displayed 2.2 scored / 1.1 allowed; Al Hilal displayed 2.9 / 0.9 with Abha #18/18 opponent context. Both own temporary windows/tabs closed. No settings, trades or cache resets.
- [ ] Natural actual Atlético/Arosa warning remains unobserved because the finished fixture had retired. Source rates and renderer regression are separate evidence. Native computer use recovered enough for reload/open/verification, but intermittent slow native reads and focus-change guards remain; no claim of a permanent host-service fix.
- [x] Initial 41 warning/standings/diagnostic regressions pass. Added complete versus gapped table-size persistence and fixed read-only warning text/visibility inspection. Completed-history labels retain precedence; zero/minute-goal pace contract unchanged.
- [x] Keep full completed-season rates when available, but prefer the verified larger season table over a recent-only/smaller fragment. A five-game spell cannot hide a two-goal season or become mislabeled as the season rate.
- [x] Do not shrink the inferred league when a displayed team row lacks a usable record (e.g. unplayed/zero games). League size requires every All-table club row plus complete distinct ranks.


## 1.79.5 strict 15m color window

- [x] User requests both blue and purple only inside the final 120 seconds. Previous blue gate intentionally converted early Ready to purple; now renderer suppresses both colors and color priority before the exact boundary, preserving model calculations, quotes, direction history and independent confirmation.
- [x] Boundary/legacy tests cover both sides, 120001/120000/119999 ms, restored Ready/Tracking flags, original probabilities, badge/recording, favorites and DOM/scroll stability. Old early-purple expectations updated to the new requested contract.
- [x] Full public 761/personal 180 tests; source-only ZIP 85 matching entries, eight protected hashes unchanged. Agent reload explicitly observed 1.79.5; actual 15m All at 3:19 remaining showed neutral regular cards and retained green entered position. Actual HYPE Ready/blue observed at 1:56 in the same round; background SIDE_PANEL checker confirmed 1.79.5 and 23/23 cards. Exact millisecond boundary is regression evidence; no natural inside-window purple case observed. Both own temporary tabs/window closed; see verification-1.79.5.md.


## 1.79.6 buyable market ordering

- [x] Rank entered positions first, then fresh displayed-side asks below displayed 100¢ ahead of 100¢, missing or stale quotes. Preserve blue/purple/favorite priority and confidence ordering inside each group. 99.9¢ stays buyable; quotes displayed as 100¢ are demoted. Never switch the displayed tracked direction merely because the opposite side is cheap.
- [x] Model outputs, color-window gating, recording, caches and API settings unchanged. Existing scroll/hover/focus order freeze remains; apply latest order on deliberate Reorder or return to the top.
- [x] Both-direction 100¢/rounded100/favorite demotion, 99.9¢, held exception, selected-side restoration and final-window 96–99¢ confirmed priority regressions passed. Targeted 136, full public 763, personal 180; eight protected hashes unchanged. Agent Reload 1.79.6 and actual 23-card SIDE_PANEL fresh-versus-delayed/confidence ordering observed through updates. Natural 100¢ and final-window target cases not observed; report distinguishes tests and live evidence.

- [x] Latest user clarification: prioritize confirmed existing Ready signals at 96–99¢ in the final 120 seconds; no new signal, lower confidence threshold or entry qualification. Other buyable cards remain below that group; 100¢ remains demoted.


## 1.79.7 NHL league rank badges

- [x] NHL overall rank uses provider leagueSequence only. Conference/division names and ranks appear in the compact badge tooltip, never substituted for overall rank. Exact two-sided identity, season, table date and source age required; unknown sides remain blank.
- [x] Reuse existing nhl:standings raw cache and original timestamps, existing auxiliary enrichment and Compare; no new timer/key or forced cache invalidation. Scope the Sofascore attachment hook to soccer so hockey ranks survive score refreshes. Keep NHL rank metadata out of soccer scoring-history fallbacks and live weights.
- [x] Parser/cache/restart/partial/identity and rendered card/Compare/pacing checks pass: focused 54, full public 768, personal overlay 184. All eight protected model/config hashes unchanged. Agent reloaded Personal 1.79.7 and verified actual SIDE_PANEL: 9 NHL cards, 18 badges, conference/division tooltips and Calgary/Tampa Bay Compare. Badges persisted as the automatic Checked timestamp advanced from 6:58:47 to 6:59:27 PM. Initial asynchronous empty-rank state and unobserved cases retained in verification-1.79.7.md.
