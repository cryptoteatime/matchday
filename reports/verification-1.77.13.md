# Matchday 1.77.13 verification

2026-12-11. Investigated Adelaide United vs Sydney FC (A-League Women). Actual installed sidebar showed DATA DELAYED / Upcoming / Pace unavailable while Sofascore rendered an active clock, score, shots and possession. Two verified blockers: delayed placeholders were excluded from source collection, and the reader used exact panel IDs while current Sofascore IDs have generated prefixes. The original native inspection attempt timed out and another was interrupted by user activity; kept these failures separate from source evidence.

Use full-match suffix-qualified Statistics/All panels, wait for metadata/stats rendering, and retain the existing bounded player-table collection. Past-start missing-scoreboard placeholders can use existing source lookup limits. Only exact ordered teams/kickoff and a validated explicitly live rendered clock no older than 90 seconds recover a missing/delayed scoreboard. Directory rows, SportsEvent metadata (which still says EventScheduled during play), and a scheduled kickoff cannot establish a live score. Preserve fresh primary scores, conflicts, future/explicit pauses and confirmed finishes. Score captures retain original times across restart; unchanged clock/score evidence is not re-aged. No weights, keys, order, exit or additional direct-API changes.

Focused mapped parser/discovery/background tests: 42 passed, including actual prefixed Adelaide markup and full delayed-card ingestion/push/next-refresh/finish protection. Full source-only packaging: **646 public tests passed**.

## Actual installed observations

Reloaded installed Matchday Personal to 1.77.13. Before reload the Adelaide card had no score, live=false, paused=true, delayed=true, and no source worker. After reload the ordinary collector automatically read the directory and retained the exact Adelaide/Sydney event candidate, then opened and verified that match through the existing source cadence. No fake capture, forced collector call, manually seeded link or cache clear was used. The earlier manually inspected temporary source tab was closed before activation.

Actual sidebar then showed **Soccer ENTERED LIVE**, **0–2**, **1st - 18′**, on target **0–2**, total shots **0–2**, possession **58%–42%**, all labeled Sofascore page. Min / goal and the existing total/winner displays rendered. Compare also showed each team's available shots/possession instead of an empty result. Returned to Games; a subsequent automatic update advanced the visible clock to 19′ while unchanged team stats retained their original source time. This establishes real background discovery, live-score recovery, stat ingestion, card/Compare rendering and a subsequent clock update for this match. It does not establish all-league coverage, calibrated forecast accuracy or player-table rendering in this case.

Forecast/API settings fingerprint was unchanged before and after activation. All eight preserved model/local-configuration hashes and all 84 personal build-file hashes match. Task DevTools, management tab and temporary source tab were closed; left the current browser page and All game list available. No orders, cash-out, exit controls or API keys were touched.

Personal overlay: **176 tests passed**. Public index/package privacy audit passed for 253 indexed files; working-tree and staged whitespace checks passed.
