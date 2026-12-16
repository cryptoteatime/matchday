# Matchday 1.78.5 verification

## Scope

Includes the Saudi cautions and exact Al Suqoor / NEOM identities documented in verification-1.78.4.md. Saudi games remain visible at every minute. Descriptive scoring flags use available completed-game history, separate goals scored from allowed, and show the sample on hover. The prior forecast cache is reused directly; no cache-key migration or clearing is required. Opening Compare also publishes a usable scoring profile from its already-loaded history fragments. Missing profiles retry through the existing bounded enrichment path.

Adds compact overall soccer league positions beside team names in companion cards, Compare and the Kalshi match heading. Hover shows points, games played and league. Positions are provider standings, not model strength ratings. Missing, stale, ambiguous and group/conference-only standings remain blank. Exact shared club aliases, competition paths and authentic season boundaries are required. Cup/group positions are not mislabeled as overall league ranks.

Standings use the existing persistent context cache, request coalescing, provider cooldowns and original source timestamps. One table serves all matches in the competition for six hours, with a three-competition enrichment budget per pass and a four-per-minute/eighty-per-day provider ceiling. Supplement publication retains the table's original time. No new timers, permissions, credentials, model weights or archive changes. Page annotations retain the original React heading node/text and only add a scoped display copy; order forms and prices are untouched. Only the authenticated top-frame Kalshi content script can ask for page standings, matched to a discovered related event.

## Public evidence and observed behavior

The [ESPN Saudi league standings](https://site.api.espn.com/apis/v2/sports/soccer/ksa.1/standings?season=2026) returned a single overall 2026–27 table. Al-Fayha: #12, 15 points, 15 played. Al Nassr: #3, 37 points, 15 played. Al Shabab: #6; NEOM SC: #7. These are the observed December 16 standings, not permanent values.

Installed 1.78.5 in Brave, December 16 around 17:00–17:06 UTC:

- Actual Kalshi Al-Fayha/Al Nassr page displayed #12 / #3 beside the names. Badge title attributes showed the correct points/games/league. Saudi warning displayed and was dismissed using Got it.
- Actual companion All cards showed the same ranks and the Saudi caution. Scoring metadata now rendered: both teams' previous five averaged 2.0 scored / 1.4 allowed. Upcoming Saudi cards remained present with available Al-Riyadh/Al-Hilal scoring context.
- Actual Compare displayed Al-Fayha #12 and Al Nassr #3 alongside existing 15-game season histories. Returned to All after inspection.
- Own temporary match/management tabs and DevTools were closed. Working market/portfolio/PWA tabs were not navigated or reloaded. No order/cashout actions or settings writes were performed.

The initial scoring-label gap in 1.78.4 is preserved in that report. Finished Al Shabab/NEOM was not observed as a live sidebar card; exact matching and its historical scoring profile were verified with real public payload replay and regressions. Actual six-hour expiration, a new league table transition, SPA/BFCache reentry and every supported league were not observed live; relevant parser/cache/page cases are covered by tests. Earlier actual page exit/reentry warning was observed under 1.78.4.

## Validation

Initial expanded package: 712 public tests passed; personal overlay: 177 passed. Final package: **713 public tests passed**; rebuilt personal overlay: **177 tests passed**. Focused source-time/page/cache suite: 46 passed before the final package. Public audit passed for 281 indexed files. The final installed companion was reopened after the cache freshness rebuild at approximately 17:05 UTC and retained the correct ranks/scoring warnings. Eight protected model/local-configuration hashes remain unchanged. Public ZIP contains source-only files; no private adapters, keys, local configuration or raw exports.

Final public ZIP: 83 entries, all byte-matched to src/. SHA-256: `728702e6e943d85aa917bbc1e5ce9df002521f01fe79b97037bba147b1f2b3b3`. No publication was performed for this update.
