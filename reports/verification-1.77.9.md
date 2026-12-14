# Matchday 1.77.9 verification

2026-12-08. Automatic soccer source discovery extends the existing inactive-page collector. No model, production weight, API setting, key, order capability, timer or sidebar UI is changed.

Inspected Sofascore's rendered public football directory in Brave: observed exact event-ID links and full team names in each row's accessible Favourite control. The Live view exposed its complete small live list. Next day navigated to `/football/2026-12-09` and showed upcoming match links. A real event kept its event ID when Statistics changed the hash to `#id:17701829,tab:statistics`.

The worker caches the shared directory for five minutes and failed/ambiguous per-game attempts for ten. Candidate URLs never become verified from names alone: both ordered clubs and exact kickoff must match public SportsEvent metadata on the candidate page. One inactive page is shared between discovery and existing stats reads, with at most one new page per minute. Live/entered/favorites get priority; original timestamps, known links, negative attempts and page ownership survive reloads. A user activating the temporary page stops controls and automatic closure. Metadata-only upcoming pages cannot create forecasts. Existing sources continue independently. Missing, unrendered and ambiguous listings remain coverage gaps.

Seven new regressions exercise public DOM extraction and event IDs, cold closed-sidebar lookup through fresh-stat capture and reload, migration without re-aging history, metadata-only upcoming evidence, wrong-date/opponent/event/sender rejection, duplicate/youth ambiguity, persistent backoff and fair discovery, and execution of the actual directory content-script controller. Existing sports/feed/pace/layout/history regressions remain.

## Final checks

The final source-only package passed all 631 public tests. All 176 personal-overlay tests also passed. Eight preserved model/local-configuration hashes are unchanged; all 83 personal installed files match the build manifest. The loaded version is 1.77.9. Staged and working-tree whitespace checks pass. A privacy audit started while packaging was still replacing the prior ZIP and correctly rejected that older ZIP; the completed artifact then passed the public index/ZIP audit for 247 indexed files, with no local credentials, personal paths or excluded exports.

## Actual installed observations

With the sidebar closed, the existing monitor opened a directory worker at `1796791710481`. It collected 106 candidate URLs by source time `1796791741016` and closed the temporary page. No manual collector call or source-state write was used to trigger this.

The worker then automatically found **Odisha vs Goa** in that catalogue and opened its exact event page without a user visit. Public metadata verified Odisha FC, FC Goa and kickoff `1796815800000`, accepting event `17212477` at `1796791809708`. The worker returned to `null` after the owned page closed. A read-only runtime inspection at `1796791833278` confirmed zero SIDE_PANEL contexts, that saved link, 106 directory candidates and four negative attempts. This proves installed automatic discovery and match validation, not just DOM fixtures.

Reloaded the existing personal installation without clearing any storage. At `1796791858563`, the directory still had its original source timestamp and 106 rows, and the accepted link retained its original acceptance timestamp and exact event ID. The forecast/API configuration fingerprint matched before and after reload. Subsequent existing monitor work resumed with another match worker; it did not discard the directory or start it again. No credentials or setting values were exported.

Restored the original stream and actual sports All → All sidebar. Its entered hockey card, shots, Min / goal, forecast and upcoming soccer cards rendered normally. Closed the task's inspector and management tab. No new sidebar controls or explanatory text were added.

The verified soccer lookup was upcoming; a newly discovered page supplying new live soccer statistics in this version was **not observed**, because no monitored soccer match was live during this check. The prior 1.77.8 live team/player capture remains historical evidence, and cold discovery-to-stat capture is covered by current integration regressions. Date rollover, large virtualized directories, real storage failure and a user activating the worker page remain unobserved live. There is no claim that every listed game has shots, xG, lineups or injuries.
