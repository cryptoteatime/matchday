# 1.72.0 — NBA stream matching

December 1, 2026. Local personal activation; no public upload.

## Changes

NBA Compare was verified in 1.71.0, including available season records, scored/allowed averages, recent games and scoreboard facts. This update fixes separate stream matchers which still excluded basketball. Existing Kalshi stream detection remains sport-independent. NBA now participates in Tim Streams, Polymarket, LiveTV and the existing public fallback catalogues/learned listing routes. Thirty explicit NBA franchise aliases reconcile Kalshi abbreviations with full provider names. Generic basketball catalogue rows require recognized NBA franchises; ambiguous or unrelated teams remain rejected.

Preserve provider preference: Kalshi, Polymarket, Tim Streams, LiveTV, then matched alternatives. Existing compact split button/dropdown remains. Upcoming games without a verified direct NBA listing link to the labeled Tim schedule; it is not asserted to be a working match stream. Listings require both opponents, compatible league and kickoff checks; private video URLs, player tokens, embeds and chat are not collected.

No new provider endpoint, permissions, timers or faster fetch cadence. Persistent source caches, original timestamps, cooldowns and budgets are reused without clearing or re-aging them. Existing filtered cache entries can remain until their ordinary expiry. Eleven sport/configuration/model/archive sources are byte-identical to 1.71.0; weights, forecasts, APIs and execution settings are untouched.

## Verification

- Full public package: **533 passed**, no failures/skips. Personal mocked suite: **114 passed**, no failures/skips. New regressions cover NBA franchise aliases, exact league/opponent/kickoff, absent stream proof, duplicate/premium rejection, LiveTV competition separation, fallback catalogue/intent and named alternatives/provider priority. Existing unrelated-basketball privacy tests remain.
- A credential-free Tim Streams metadata request showed Basketball / National Basketball Association listings and the matching Grizzlies–76ers and Pacers–Cavaliers public match pages. Raw video URLs were not saved or displayed.
- Reloaded the original installed **Matchday Personal 1.72.0**, same extension ID/path/storage. Closed the temporary management tab and returned to the user's YouTube page without operating its player or website controls. Live update guards interrupted a few initial actions; no working website tab was navigated or closed.
- Basketball was initially hidden. Temporarily unchecked only that setting to inspect NBA, allowing normal automatic discovery without manual Refresh. Actual NBA cards showed direct Tim Streams links for Hawks–Heat, Knicks–Bulls, Raptors–Rockets, Clippers–Suns and the upcoming Jazz–Warriors match at **9:29:32 PM ET**. Unverified future games showed Tim schedule links, with explicit schedule tooltips.
- Opened Clippers–Suns alternatives: direct Tim match link plus separately labeled LiveTV, Fantastic Soda, DaddyLive, Streamic, SportsBite, ScoreZone and other schedule alternatives. Did not launch any player or claim playback availability. Restored Basketball to its initial checked/hidden state, closed Settings and restored **15m → All**, checked **9:30:17 PM ET**.
- Kalshi/Polymarket/LiveTV NBA selection is regression-tested; no newly matched NBA stream from those providers was observed live. All-game stream coverage and successful playback are not claimed. Compare data can remain partial; missing injuries are not fabricated.

## Package

Public ZIP SHA-256: `64debabfa83ff05e80464cb254a75e6b95f47c7519fa47d8e7f6e82c2b5bd47d`. Only public src is packaged. Personal configuration, credentials and raw exports remain ignored. Final public audit passed for 193 indexed files and source-matched ZIP contents, with no local credentials, personal paths or excluded exports.
