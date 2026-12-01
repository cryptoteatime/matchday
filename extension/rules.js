/* Shared by the content script and the local regression checks. */
(() => {
  "use strict";
  const league = /\b(?:NBA|WNBA|NCAAMB|NCAAWB|NCAAB|CBB|basketball|ebasketball)\b|national basketball association|march madness|\bFIBA\b|\bEuroLeague\b/i;
  const ticker = /(?:^|[^a-z0-9])(?:kx)?(?:w?nba|ncaa(?:mb|wb|b)|w?marmad|makemarmad)[a-z0-9]*/i;
  const series = globalThis.MatchdayBasketballSeries || new Set();
  const teams = /\b(?:Atlanta Hawks|Boston Celtics|Brooklyn Nets|Charlotte Hornets|Chicago Bulls|Cleveland Cavaliers|Dallas Mavericks|Denver Nuggets|Detroit Pistons|Golden State Warriors|Houston Rockets|Indiana Pacers|Los Angeles (?:Lakers|Clippers)|LA (?:Lakers|Clippers)|Memphis Grizzlies|Miami Heat|Milwaukee Bucks|Minnesota Timberwolves|New Orleans Pelicans|New York Knicks|Oklahoma City Thunder|Orlando Magic|Philadelphia (?:76ers|Sixers)|Phoenix Suns|Portland Trail Blazers|Sacramento Kings|San Antonio Spurs|Toronto Raptors|Utah Jazz|Washington Wizards)\b/i;
  const nicknames = /\b(?:Hawks|Celtics|Nets|Hornets|Bulls|Cavaliers|Cavs|Mavericks|Nuggets|Pistons|Warriors|Rockets|Pacers|Lakers|Clippers|Grizzlies|Heat|Bucks|Timberwolves|Pelicans|Knicks|Thunder|Magic|76ers|Sixers|Suns|Trail Blazers|Blazers|Kings|Spurs|Raptors|Jazz|Wizards)\b/gi;
  function blockedText(value = "") {
    if (league.test(value) || teams.test(value)) return true;
    // Two team nicknames in a matchup, rather than ambiguous words like "Heat" alone.
    return /\b(?:vs\.?|versus|at)\b|\s@\s/i.test(value) && new Set((value.match(nicknames) || []).map(s => s.toLowerCase())).size >= 2;
  }
  function blockedReference(value = "") {
    let text = String(value);
    try { text = decodeURIComponent(text); } catch { /* A malformed URL can still contain a ticker. */ }
    return ticker.test(text) || /basketball/i.test(text) ||
      /(?:^|[/?#=&_-])(?:w?nba|fiba|euroleague)(?:$|[/?#=&_-])/i.test(text) ||
      (text.match(/[a-z0-9]+/gi) || []).some(token => series.has(token.toUpperCase()));
  }
  function blockedPage(value) {
    try {
      const url = new URL(value, "https://kalshi.com");
      if (blockedReference(url.pathname) || (/^\/(?:markets?|combos\/games)\//i.test(url.pathname) && blockedText(url.pathname.replaceAll("-", " ")))) return true;
      // Do not treat an NBA search query as a dedicated NBA page.
      return [...url.searchParams].some(([key, val]) => /^(?:event_?ticker|market_?ticker|ticker|event|market)$/i.test(key) && blockedReference(val)) || blockedReference(url.hash);
    } catch { return false; }
  }
  globalThis.MatchdayRules = Object.freeze({ blockedText, blockedReference, blockedPage });
})();
