<p align="center"><img src="src/icons/icon128.png" alt="Matchday logo" width="80"></p>
<h1 align="center">Matchday</h1>
<p align="center">A focused Kalshi companion for Chrome and Brave.</p>
<p align="center"><a href="https://github.com/cryptoteatime/matchday/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/cryptoteatime/matchday/actions/workflows/ci.yml/badge.svg"></a> <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-65d9ed"></a> <img alt="Manifest V3" src="https://img.shields.io/badge/extension-Manifest_V3-a991ed"></p>

Hide basketball, follow games in a native side panel, and inspect sports and 15-minute asset forecasts without losing your place on Kalshi.

**[Install](#install) · [Forecasts](#forecasting) · [Privacy](docs/PRIVACY.md) · [Contribute](CONTRIBUTING.md)**

<p align="center"><img src="docs/screenshots/sports.jpg" alt="Sports sidebar with scores, shots, possession and projections" width="340"> <img src="docs/screenshots/fifteen.jpg" alt="15-minute asset cards with EMA lines and strike prices" width="340"></p>
<p align="center"><sub>Screenshots use invented teams, synthetic prices and demo tracking. They show the production sidebar renderer, not an account or trading results.</sub></p>

## Features

- **Basketball hiding:** NBA, WNBA, college and international basketball across recognizable navigation, cards, search, carousels and direct market pages. Visibility is configurable.
- **Sports side panel:** Soccer, NFL, NCAA Football, hockey and tennis, plus NBA when Basketball hiding is unchecked, with live scores, upcoming games, favorites and ending-soonest sorting. Keep using the full Kalshi page beside it.
- **Portfolio awareness:** optional read-only holdings connection, including supported combo legs. Green entered live games lead; entered upcoming games stay chronological. A page visit never establishes ownership.
- **Compact match context:** available shots, possession, cards, corners, substitutions, lineups, scorer-off alerts and partial team/player comparisons. Coverage varies.
- **Soccer context:** available league positions beside team names in the companion and Kalshi match heading, with points and games played on hover. Saudi matches remain visible with a compact caution and a warning on page entry; high-scoring cautions use at least five games and ≥2 scored goals/game from verified season history or fresh standings. Live-inclusive tables are labeled on hover; a bottom-quarter opponent is identified only with a known size for its own league. Standings share a six-hour cache and do not affect forecasts.
- **Forecasts:** scoring pace, projected totals and soccer/tennis winner estimates where fresh evidence permits. Soccer/hockey display **Min / goal**; football displays **pts/min**.
- **15m tracking:** underlying asset charts, strike, EMA 9/21, premium/discount range context, Stoch RSI, 15m/30m/1h chart zoom, asset-based probabilities, favorites and confirmed opportunity screens. Unavailable contracts can disappear and return without losing history.
- **Stable updates:** shared feeds, streaming where supported, incremental DOM updates, preserved scroll/focus and persistent caches, quotas and cooldowns.
- **Local research:** restart-safe archives, fixed-stage forecasts, outcome matching, exports and separate prospective comparisons. No automatic promotion of experimental weights.
- **Stream shortcuts:** named provider button and alternatives menu, with matched listings distinguished from schedule directories.

This is a visual filter, not an account restriction or hard block. Mobile apps remain accessible. New Kalshi layouts and provider changes can require parser updates.

StreamEast is available in the stream dropdown, with matched game links when its public schedule can be read. Existing provider priority is unchanged.

For soccer matches, Matchday finds links in Sofascore's public daily/live listings and uses its search in the owned hub when a listing is missing. Both teams and kickoff must verify before a match is adopted. Available shots, possession, xG, lineups, player match stats and overall standings are read in one dedicated minimized window. When a match has no league table, each club’s own current league standings are collected independently, retaining different leagues and partial coverage. Club tables are cached for six hours and temporary club tabs close after collection. Optional Gemini Google Search discovers missing club-page URLs; rank and goal numbers still require the actual source table. Standings also support upcoming fixtures without treating them as live; season scoring labels use completed-game history, with recent-five form on hover. One directory hub expands the football league sections. Separate match tabs stay outside your working tab strip and are reused without reloading the same match. The collector retains at most 12 match tabs, retires finished matches, closes when no eligible games remain, preserves cached data across reloads, and stops controlling a window you restore or use. Missing listings or statistics remain gaps; existing feeds continue as fallbacks.

Sports scores and their existing background enrichments warm automatically after reload and update without an open sidebar. Shared score reads run about every fifteen seconds; slow sports sources do not block 15m monitoring. Existing caches, provider limits and browser-alarm fallback remain in use.

The 15m view has a local asset search that works within All, Favorites, Entered and Combos. Names and symbols filter instantly; Escape clears the search. Each chart shows a compact Stoch RSI strip with a blue %K value and blue/pink %K/%D lines. −/+ timeframe choices are remembered per asset. Stoch RSI uses 14/14/3/3 on one-minute closes from available observations, with a provisional current minute and a new warm-up after gaps; insufficient or flat RSI ranges show —. A separate two-hour minute-close cache provides warm-up before the visible hour. Missing lead-in loads from a validated prior-round Kalshi chart in the background, using the existing rate limits and persistent retry state. Premium, EQ and Discount use the selected visible range and sit outside the price plot. These display tools do not change model probabilities.

## Install

Requires **Chrome or Brave 120+** with Chromium's side panel API. Safari and Firefox are not supported. There is no Chrome Web Store listing at this release.

1. Download the extension ZIP from [Releases](https://github.com/cryptoteatime/matchday/releases/latest) and extract it into a permanent folder. Alternatively clone this repository and use `src/`.
2. Open `chrome://extensions` or `brave://extensions`.
3. Enable **Developer mode** → **Load unpacked** → select the folder containing `manifest.json`.
4. Pin Matchday's **M** icon and click it to open the side panel.
5. Refresh existing Kalshi tabs once to activate the content scripts.

In a Kalshi app/PWA window, the toolbar opens a reusable Matchday companion window. The companion remembers its size, position, filters and list scroll. Kalshi links for every sport and 15m return to the app window that launched it; external streams open normally. Normal browser windows keep the native side panel.

```sh
git clone https://github.com/cryptoteatime/matchday.git
```

Loading `src/` requires no Node installation. Node/npm are development tools only.

### Updating

Replace files in the same folder, then click **Reload** on the extensions page. Refresh existing Kalshi pages for new content scripts. Keep storage: uninstalling or clearing extension data can remove credentials, settings and history. Moving an unpacked extension to another path may change its identity and storage.

## Defaults

Fresh installations contain **no API keys, trading credentials, positions, favorites or prediction exports**. The public ZIP does not import the maintainer's account.

| Setting | Default |
| --- | --- |
| Hidden sports | Basketball |
| Upcoming games | On |
| Extra-market filter | On; tennis allows winner-only matches |
| Keyless backup scores | On |
| Forecasts | Original model settings |
| API/portfolio connections | Not connected |
| Forecast history | On; local recording |
| Order submission | **Not implemented** |

See [docs/defaults.json](docs/defaults.json) for preference/forecast values. Updates preserve an existing installation's settings.

## Using the sidebar

The top row selects a sport or **15m**. The second row selects **All**, **Favorites**, **Entered** or **Combos**. Stars identify favorites. Green identifies tracked/verified entry; verified portfolio syncing is optional. Upcoming games remain chronological even when entered. Explicit pregame games stay in Up next after their listed start until actual live status arrives.

Timed sports can sort by game-clock time remaining. Tennis has no reliable countdown and keeps a stable order within its priority group. Delayed/paused games are muted behind active games. Explicit final results retire games and clear tracking/favorites; missing data, scheduled end time and failed responses do not establish completion or financial payout.

**Compare** shows available live facts immediately, then adds supported history. Missing history does not mean zero wins, no injuries or an entirely changed roster. Streams prefer matched Kalshi, Polymarket, Tim Streams and LiveTV listings, then other supported providers. An unverified schedule link is a directory, not a confirmed stream. Access, subscriptions and regional availability belong to the provider. Matchday does not host broadcasts or bypass restrictions.

In 15m, green entered cards lead. Fresh buyable displayed-side quotes come next, led by confirmed 96–99¢ Ready screens in the final two minutes, then other blue/purple screens, favorites and confidence order; 100¢, missing or stale quotes follow. Blue and purple are limited to the final two minutes (0 < time remaining ≤120 seconds); earlier candidates remain neutral. Reading order is held while you inspect or scroll; **Reorder** deliberately applies current priorities. A retained blue tracking state is distinct from a new entry screen. Contract asks are compared with the model; they are not its probability input. Fees, spread, depth and settlement still matter.

## Forecasting

**Settings → Forecasts** selects a model, profile and bounded weights. Edit a draft, then **Apply**. **Reset model** fills that model's original values; Apply saves the reset. Other sports and API connections are preserved.

<p align="center"><img src="docs/screenshots/forecasts.jpg" alt="Compact forecast settings with profiles and bounded weights" width="340"></p>

| Model | Adjustable inputs |
| --- | --- |
| 15m | Probability temperature; volatility multiplier |
| Soccer | History, shots/xG, possession and lineup weights; winner-probability temperature |
| Hockey | Scoring-history, shots and power-play/empty-net weights |
| NFL / NCAA Football | Scoring-history weight, separately per league |
| Tennis | Player-history weight, serve prior points and probability temperature |

**Default** preserves original parameters. **Cautious** uses temperature 1.25 where supported, moving non-terminal probabilities toward neutral; 15m also uses volatility multiplier 1.25. These are experimental presets, not validated improvements. Hockey/football have custom weights but no temperature preset.

Custom forecasts have distinct model IDs and recorded numeric settings. They cannot inherit an old model's confirmed 15m blue state and are excluded from frozen default-model comparison cohorts. First forecasts and existing anchors remain unchanged. Settings reuse cached inputs and subsequent normal updates; applying a profile does not reset feeds or force new provider requests.

Blue research records the first confirmed Ready observation and, separately, the first fresh blue observation in the final two minutes. Each saves its original side, ask/bid, model probability, time remaining and feed timestamps. Late Tracking observations are labeled separately from Ready. Since 1.77.6 the background observer uses the same watchlist qualification with no sidebar required, while visible sidebar recording still covers sports/search/list filters. Capture origin distinguishes background from sidebar observations. Both paths preserve the original first/late records; older missed activations are never reconstructed. **Settings → History → Forecast checks** shows confirmed-outcome rates by model and cohort. Export history for `node scripts/review-blue.js history.json report.json`; prices are observed asks, not fills.

An automatic prospective review compares **first blue before 2 minutes** with **first blue inside the final 2 minutes** as mutually exclusive groups. The frozen [protocol](reports/blue-timing-plan-1.json) starts with rounds opening December 2, 2026 at 2:15 PM ET. It requires 100 mature rounds across at least 24 hours and three dates, plus 100 markets from 30 rounds on three dates in each group. Selection uses observations, then waits for every selected settlement. Results stay in History; collection continues and weights never promote automatically. Since 1.79.2, new blue signals qualify only inside the final two minutes; existing early signals and comparison evidence remain preserved. The timing groups differ in asset, price and screening conditions, so their rates do not prove that waiting improves a trade. Replay a completed export with `node scripts/read-blue-comparison.js history.json comparison.json`.

Signal-time EMA, Stoch RSI and contract-volume warnings have a separate [prospective offline protocol](reports/blue-indicator-plan-1.json), checked automatically by the background worker. Progress/results appear under **History → Forecast checks → Signal indicators**. The review waits for enough distinct mature rounds and every selected settlement, then compares caught losses with rejected winners and original-price gross returns on held-out data. Early/late/follow-up observations stay separate. No additional feed requests, alarms or live-weight changes. For independent local review, use **Export checks**, then `node scripts/review-blue-indicators.js export-checks.json NEW-report.json`. See [forecast research](docs/FORECASTING.md) for the fixed coverage and validation rules.

Hover or focus a forecast field for a short explanation. Tooltips also clarify the relevant settings and pace values.

See [docs/FORECASTING.md](docs/FORECASTING.md) for formulas, parameter scope and research. Percentages are **uncalibrated estimates**, not guarantees, market prices or financial advice. A high probability does not establish a favorable trade at a high ask. Goal ranges are scoring scenarios, not calibrated confidence intervals.

## Optional connections

Keyless sources work without registration. Feeds can lag, disagree, rate-limit or lack coverage. Successful receipt time is not proof of an up-to-date score.

NHL cards and Compare show official overall league positions beside team names; hover a rank for conference/division positions, points and games played. They reuse the existing NHL standings cache; missing or stale ranks stay blank.

NBA Compare includes automatically refreshed ESPN availability reports. Enabled NBA games share one league-wide read cached for two minutes, with original report/note times and persistent backoff across reloads. An open comparison updates its availability section without resetting history, scroll or collapsed reports. Missing reports remain unknown, conflicting statuses are marked uncertain, and older reports are marked cached. This context does not change forecast weights.

| Connection | Purpose | Setup |
| --- | --- | --- |
| Gemini | Optional soccer club-page discovery; local key, at most 12 search calls/day; provider pricing/quota applies | Settings → Data; [get key](https://aistudio.google.com/api-keys) |
| football-data.org | Supported soccer results/history | Settings → Data; [register](https://www.football-data.org/client/register) |
| API-Sports | Supported soccer, hockey and American football statistics | Settings → Data; [provider dashboard](https://dashboard.api-football.com/register) |
| CollegeFootballData | NCAA football context | Settings → Data; [provider keys](https://collegefootballdata.com/key) |
| Kalshi read-only key | Portfolio/combos tracking; supported authenticated data transport | Settings → Portfolio; import your own read-only key ID/private key file |

Plans, scopes and free-tier availability can change. Use your actual entitlement and provider terms. Matchday preserves budgets/cooldowns across reloads and falls back only where access and coverage permit. It does not rotate keys or bypass limits.

### Read-only scope

Matchday is an aid: filtering, scores, statistics, forecasts, portfolio markers and local research. It has **no order-submission code, trading-key form, live-exit toggle or paper-exit simulation**. The optional Kalshi connection is read-only. Trades are made by you on the platform.

### Update notices

The sidebar checks the public GitHub release at most twice daily, with persistent caching/backoff. A compact **Update** link appears only when a newer stable release is known. Settings → General shows the installed version and **Check updates**. No keys, portfolio data or model settings are sent to GitHub; nothing is installed automatically.

For this unpacked installation, download the release, replace files in the same folder and reload the extension while keeping browser storage. A future Chrome Web Store build can use the browser's automatic-update system; the current GitHub ZIP is a manual installation. Never clear storage just to update.

## Privacy and permissions

No analytics, telemetry or remote executable code. Preferences, caches and history remain in local extension storage/IndexedDB. Optional sports keys go only to their provider. Kalshi signing keys use non-exportable Web Crypto material in extension-origin IndexedDB. Anyone able to control your browser profile may still access the extension's account capabilities.

Permissions support storage, side panel, alarms, offscreen monitoring, WebSocket handshake authentication and declared provider hosts. Content scripts filter Kalshi and inspect supported watch pages; they cannot read the signing-key vault. See the [permission/storage breakdown](docs/PRIVACY.md) and [manifest](src/manifest.json).

Local bootstrap files, prediction exports, personal captures and build output are excluded from Git. Review staged files and run the public-data audit before sharing a fork.

## Development

Use **Node.js 24.15+**.

```sh
npm ci
npm test
npm run preview      # synthetic UI at 127.0.0.1:8768; no provider calls
npm run package      # tests, then dist/matchday-kalshi-focus.zip
npm run audit:public # checks staged/tracked files and ZIP exclusions
```

Plain JavaScript, HTML and CSS; no bundler or runtime dependencies. Tests use Node's runner, jsdom and fake-indexeddb. CI runs regressions, packaging and public-data checks. See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for architecture and preview details.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Sidebar did not update | Reload the extension and existing Kalshi tabs. Keep storage. |
| Match is missing | Visibility, extra-market/Combo filter, provider status and market availability. Schedule alone is not live evidence. |
| No shots/possession/lineup | Coverage or freshness/identity checks. Compare still shows known facts. |
| Entered state is delayed | Portfolio sync status. Partial/failed reads retain the last complete snapshot. |
| Chart works but model does not | Forecast additionally needs recognized rules, strike/rounding, continuous history and fresh data. |
| Card doesn't immediately move | Reading order is held while inspecting; use Reorder. |
| Quota exhausted | Wait for the provider cooldown or available keyless coverage. Reloading does not reset a quota. |

## Contributing and license

Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, tests, privacy and research requirements. Use [issues](https://github.com/cryptoteatime/matchday/issues) for reproducible bugs and proposals; see [SECURITY.md](SECURITY.md) for sensitive reports.

MIT for project source. Provider data, fixtures, trademarks and broadcasts retain their owners' rights. Matchday is independent and not affiliated with or endorsed by Kalshi or the listed providers.

15m forecast records are retained without automatic count or age deletion. Completed automatic comparisons keep a separate immutable copy of their original inputs, included in history exports for replay. Browser storage still depends on available disk space; keep exports as backups. The comparison reader processes large exports one record at a time.

Stoch RSI values, zones, slopes, crossover intervals and source times are recorded prospectively with new 15m forecast anchors and motion observations. Older records remain unchanged; these features are available in history exports for later flip/continuation reviews and do not affect live probabilities.
