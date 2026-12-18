# Matchday 1.78.13 soccer coverage verification

1.78.12 actual runtime showed eight live collector pages but no upcoming links while existing live pages repeatedly refreshed. Reserve a pregame turn every two minutes ahead of known-page refreshes, with unknown live games first and successful search handoff continued. The turn survives restart; cooldowns and original feed timestamps remain intact.

Final tests and installed observations pending.

## Automated checks

Full source package: 733 passed, zero failures/skips. Personal overlay: 177 passed. Public audit: 291 indexed files, no private credentials or exports; 84 ZIP files match src exactly. All eight protected model/local-config hashes match the pre-maintenance baseline. No storage was cleared, key changed, exit enabled or trade submitted.

## Actual installed observations

Personally reloaded 1.78.13 in Brave; Soccer → All is open. Collector remains an exclusive minimized window. Earlier source-page delivery and ownership failures are retained in reports 1.78.6–1.78.12.

| Match | Actual Compare observation | Source identity |
|---|---|---|
| Atromitos–AEK | Ranks #13/#2, 0.9/2.5 scored and 1.6/0.6 allowed per game, xG, shots, possession, lineups | 17486940 |
| GVVV–Feyenoord | Shots/on-target/possession, lineups, named player details; live card advanced to 37 minutes and 2–8 shots | 17472386 |
| Enppi–El Gaish | Ranks/season rates, shots/possession/xG, lineup/player sections | 16739032 |
| Madeira–Lourosa | Correct Marítimo matchup, score and lineups; source currently lacks Statistics, Standings and Player stats tabs | 17616020 |
| Castellon–Albacete | Shots/on-target/possession, lineup/player sections | 17625375 |
| Girona–Alaves | Shots/on-target/possession, lineup/player sections | 17625397 |
| Reus–Real Sociedad | Shots/on-target/possession, lineup/player sections | 17625396 |
| Al Masry–El Mahallah | Ranks #11/#12, season rates, 2–3 shots, 0–2 on target, 51–49 possession, 0.04–0.23 xG, lineups/player sections | 16739029 |

Opened a separate Kalshi Atromitos page: heading contains #13/#2 with Sofascore source/points/played tooltips. Closed that temporary page. Observed open GVVV Compare advance from minute 29 to 30 while its expanded player section stayed open.

The initial GVVV source was opened manually during diagnosis; later ownership/link verification is automatic. Enppi, Reus, Castellon, Girona and corrected Marítimo were collected automatically without manually navigating their collector tabs. Cup pages without a standings table do not establish a common league ranking. Missing injury reports and season starter history remain missing; current lineups are not passed off as returning-starter counts.

At 13:28 ET, the collector automatically searched Jagiellonia/Pogon, verified event 17711253 against its 19:00 UTC kickoff, saved the link and read ranks #8/#7. Actual upcoming Compare then displayed both ranks, W/D/L, and scored/allowed season rates before kickoff. It remained future/non-live, and the now-unneeded collector tab was retired after its cached standings arrived. No manual source navigation was used for this match.

At 13:30 ET, the existing Al Masry negative-search deadline expired naturally. The corrected installed reader automatically accepted the current Al-Masry/Ghazl El Mahalla result, opened event 16739029, verified the 18:00 UTC kickoff, and captured both 11-player lineups, 11 player-stat rows per side, shots, possession, xG and standings. Actual Compare then visibly displayed ranks #11/#12, 1.0/0.7 scored and 1.1/1.2 allowed per game, live metrics, lineup/player sections and direct source links. No manual source navigation supplied this capture.

All eight current live soccer matchups were verified in the actual sidebar/Compare, plus one automatic pregame fixture. Restored the previously viewed Atromitos Compare and closed the temporary diagnostic, manual source and extension-management tabs. The exclusive minimized collector stays running.

Not observed: every worldwide league/name alias, another full restart after the final capture, and missing-provider metrics becoming available later. Those are not claimed from fixture tests. Current cup matches with no standings tab remain without invented ranks. No Sofascore injuries or historical returning-starter coverage is claimed.

Distributable SHA-256: `9525b32438fa714ae0de933023383bd9002263dd7545df73164f60e2bfdd1322`.
