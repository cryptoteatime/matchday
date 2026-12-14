# Matchday 1.77.8 verification

2026-12-08. Found a concrete Peru coverage gap: Kalshi's Universitario vs Alianza Lima milestone names Peru Liga 1, which had no existing ESPN competition mapping. Verified ESPN per.1 scoreboard event 401936454 against both teams, home/away and 23:00 UTC kickoff. Its summary at 61 minutes had shots 0–7, shots on target 0–1 and possession 39.2–60.8. Added that league mapping without any model-weight change.

Inspected the supplied Sofascore page in Brave. It exposes full-match shots/possession and player General tables (goals, minutes and ratings), with standard SportsEvent metadata and a live match clock. Its direct event-statistics HTTP endpoint returned 403; this implementation reads the rendered page instead. The page adapter learns exact match URLs from visited pages and refreshes only those known links in one temporary inactive tab, at most once per two minutes per match and one new page per minute overall. It cannot yet discover every match link automatically. No token, iframe player, account data, hidden app store, form submission or direct blocked endpoint is collected or accessed.

Page captures require both clubs, kickoff, same score and compatible minute. Team-stat and player fragments retain independent original times/score proof; unchanged or partial updates cannot refresh old statistics. Only full-match team stats qualify, and missing values stay missing. Fresh player fields enter the existing compact comparison details, not starter counts or season history. No player/injury-driven model weight is added. Only an owned inactive collector page can have its tab controls changed or be closed, and ownership/attempt bounds survive reload.

Validation: all 624 public tests and all 176 personal-overlay tests passed after the final source-format correction. Packaging reads only `src/`. The eight preserved model/local-configuration hashes are unchanged; all 83 installed files match the private build manifest. Public index/ZIP privacy audit passed for 245 indexed files; staged and working-tree whitespace checks passed.

## Actual installed observations

Reloaded the existing personal installation in Brave and observed version 1.77.8. With zero side-panel contexts, the background cache contained 327 games and advanced from `1796777458035` to `1796777477521`; no manual refresh or collector call was injected. This closes the earlier 1.77.7 closed-sidebar sports verification gap.

Reloaded only the task's public Sofascore research page to inject the new content script. Its validated cache recorded full-match shots 1–9, on target 0–3 and possession 36–64, with original stat timestamp `1796777504292`. The extension's inactive collector then captured 16 player rows per team at `1796777539977`, relinquished its worker (`worker: null`), and merged the player fragment into the live game's `soccerPage`. The sidebar was still closed. Stat and player times remained separate.

Opened the actual All → All sidebar. Universitario–Alianza displayed shots, on target and possession. Compare displayed both team histories, lineups, and a Sofascore source link. Expanding Player match stats showed Williams Riveros, Anderson Santamaría and other players with goals, minutes and available ratings; missing assists remained a dash. This proves the installed page collector and comparison rendering, independently of ESPN filling the same team-stat fields. The live card subsequently advanced from minute 85 to 89 and shots from 1–9 to 1–11 without pressing Refresh.

The actual Anaheim–Ottawa stream dropdown contained a direct **StreamEast Match link**, below the existing preferred provider. No playback or latency claim was tested. This closes the earlier 1.77.7 dropdown verification gap.

The live check also exposed ESPN red-card notation `45'+2'` temporarily withholding the projection. Normalized that provider notation to the already-supported `45+2'` without editing shared model arithmetic or weights. The Peru integration regression tests both apostrophe styles and keeps unknown clocks unavailable. Rebuilt and reloaded the final correction; the actual card again displayed a numeric total and winner estimates at minute 89. That final observation used a Kalshi dismissal, so a new ESPN-selected dismissal after the correction remains unobserved live.

## Limits and retained state

Known-link collection is not universal Sofascore discovery; other competitions, xG, multiple simultaneous source pages, real timeout/restart recovery and a user activating a collector page remain fixture-only. Injury reports are still unavailable for this observed match. Do not treat player match ratings as season ability or feed them into production weights. Existing stats may change source normally as ESPN and the page update; source timestamps are retained.

No API/key/forecast setting, live-exit toggle, order, cash-out, cache or prediction archive was changed or cleared. The All → All sidebar was restored and the task's management tab closed. Native control was interrupted during an attempt to restore the user's Portfolio foreground tab; no portfolio action was performed. Closing the remaining research tab would also permanently delete its saved browser group, so that destructive confirmation was cancelled rather than accepted. No confirmation dialog was left open during the last successful observation.
