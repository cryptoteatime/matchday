# Matchday 1.78.6 soccer coverage

## Original failure and scope

The user supplied the Polokwane/Arrows match page while the companion lacked its ranks and statistics. The previous release verified Saudi tables, not this fixture. Inspection confirmed visible South African standings and statistics, and the exact Kalshi name returned the current fixture in Sofascore search.

Shared fixes apply across soccer leagues: bounded short/full club-name matching with distinct women/reserve/youth identities; an owned-hub search fallback when the directory cannot identify one match; verification of both opponents and kickoff before adopting a candidate; support for standings hashes; collection of actual statistics progressbar values; player header labels and colspans; independent standings ingestion and storage. Search ranking alone does not verify a fixture. Existing negative directory evidence receives one separate search attempt, with the original cache/quota state retained and search deadlines persisted.

Standings feed the existing rank badges in cards, Compare and Kalshi headings, and available season context in Compare. Source labels distinguish Sofascore from ESPN. Missing or group-only tables stay blank. Upcoming fixtures may be visited for standings without producing a live score or a forecast. Live games precede upcoming source work. The single minimized owned window and its twelve-match limit remain; user pages/windows are never adopted. Probes yield through authenticated permission IPC rather than waiting on throttled page timers, with deadline/pass bounds.

Scoring cautions now display completed-season rates first. Recent-five rates remain in the tooltip and cannot independently label a season as high scoring. The Saudi popup and all-minute visibility remain. No forecast weights, API keys, orders, exit controls, historical archives or original source timestamps were reset.

## Evidence

[Supplied Sofascore fixture](https://www.sofascore.com/football/match/polokwane-city-lamontville-golden-arrows/oddscak#id:16663472,tab:standings), inspected December 16 around 17:17–17:22 UTC: Polokwane City #15 / Golden Arrows #9. Live table showed 12 played each, 9 / 12 points. The statistics pane showed 34% / 66% possession and 11 / 9 total shots at the observed stage. Player stats displayed named players, goals, minutes, ratings and duel/pass fields; its header abbreviations and colspan differed from the earlier reader. These source-page observations alone do not establish installed ingestion.

## Checks and activation

Full public package: **718 passed**. Personal build: **177 passed**. The final player-name extraction also passed its focused parser test before the final package. Eight protected model/local-configuration hashes matched the prior baseline. Tests retain wrong-opponent/kickoff/event/nonce/frame rejection, source times across restarts, no forecasts from upcoming standings, minimized-window ownership, Min / goal and sports/15m contracts. Existing discovery tests were updated to expect a bounded search after failed/ambiguous directory candidates while retaining their verification and backoff assertions.

The user reloaded 1.78.6. The actual side panel inspector confirmed version 1.78.6. The season-first Al Nassr/Al-Fayha labels appeared, but the actual PSG/Mamelodi, Atromitos/AEK and Polokwane/Arrows cards still lacked Sofascore statistics and ranks. This is a failed live check, not a verified release. Continued diagnosis found that new source jobs waited until the next sports update before instructions were sent, allowing the 30-second lease to expire first. Follow-through is recorded in verification-1.78.7.md. Native input repeatedly timed out, including a simple New Tab click, so no successful native activation was assumed.

Subsequent fixes and consolidated installed observations are recorded in verification-1.78.13.md; the failures above remain part of the evidence.
