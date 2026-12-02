# 1.71.0 — Optional NBA sidebar

December 1, 2026. Local activation; no public upload.

## Changes

Basketball remains hidden by default. Unchecking the existing Basketball hide setting enables NBA discovery, an NBA top-row tab and shared All/Favorites/Entered/Combos cards. Other basketball leagues remain outside sidebar support. Rechecking hides NBA without deleting favorites or tracking. Hidden NBA adds no basketball discovery requests; enabling it fills the missing discovery category immediately and reuses healthy lists across toggles. Existing provider caches, original timestamps, cooldowns, API settings and history storage remain intact.

Kalshi NBA uses `basketball_game`, league NBA, `period` and `period_remaining_time`. Normalization now supports those fields, four 12-minute quarters, 48 regulation minutes, home/away scores and pts/min. Overtime does not produce a regulation pace projection. ESPN backup uses basketball/nba, exact teams/home-away/kickoff and validated season history. On-demand Compare keeps current scoreboard, available Kalshi recent games and ESPN history. NBA uses simple current scoring pace; existing football scoring priors are not applied to NBA. No NBA win model or calibrated accuracy claim is introduced.

Eleven existing forecast configuration/model/archive sources, including all 15m calculation and recording code, remain byte-identical. Soccer/hockey Min / goal contracts, football pts/min, prediction stages and archives are unchanged.

## Verification

- Full package: **528 passed**, no failures/skips. Personal mocked suite: **114 passed**, no failures/skips.
- New worker regression covers default no NBA requests, immediate opt-in discovery, re-hiding and re-enabling without redundant discovery. Rendered settings regression covers All/Favorites/Entered/Combos, NBA selection, favorites retention, point pace and unchanged API/weight values. Feed tests cover NBA regulation/overtime/final and matched ESPN backup. Existing website hide/restore tests remain.
- A direct public Kalshi sample confirmed NBA milestone type/league and scoreboard period fields; no credentials were used.
- Reloaded the existing installed Matchday Personal to **1.71.0**, preserving extension ID/storage. Closed the temporary management tab. The user's working tab changed during observation; only Matchday controls were used after returning.
- Actual Basketball was already unchecked. NBA appeared in the top row and All view. Selected NBA: live and upcoming cards, entered markers, home icons and regulation clocks were visible. Checked time advanced **7:36:41 → 7:36:59 PM ET**; live first-quarter clocks advanced to 0:00 and point-pace/total strips were present. No manual feed refresh.
- Actual Grizzlies–76ers Compare showed both current scores, 21-game season records, scored/allowed averages, recent games and matched ESPN/Kalshi sources. Returned to Games and restored **15m → All**, checked **7:37:05 PM ET**. No hide setting, favorite, API, model, trading or execution control was changed.
- Actual recheck/uncheck cycling and every NBA matchup/provider failure were not reproduced in the installed browser; they have automated coverage. Not all streams or NBA forecasts are supported. No public/private settings were cleared and no orders were submitted.

## Package

Public ZIP SHA-256: `2cc5d24e6ed07c3e7128a96b80673cd37390e328693ec03078f7f9c5de118fc1`. Only public src is packaged; personal build, configuration, credentials and exports are ignored. Final public audit passed for 192 indexed files, including source-matched ZIP contents and exclusion of local credentials, personal paths and raw exports.
