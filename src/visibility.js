(() => {
  'use strict';
  const labels = {basketball:'Basketball',soccer:'Soccer',nfl:'NFL',ncaaf:'NCAA Football',hockey:'Hockey',tennis:'Tennis'};
  const textPatterns = {
    soccer:/\bsoccer\b/i,
    nfl:/\bNFL\b|\bsuper bowl\b|\bpro football\b/i,
    ncaaf:/\bNCAAFB?\b|\b(?:NCAA|college) football\b/i,
    hockey:/\bhockey\b|\b(?:NHL|AHL|KHL)\b/i,
    tennis:/(?<!table[ -])\btennis\b|\b(?:ATP|WTA|ITF)\b/i
  };
  const pathPatterns = {
    soccer:/\/soccer(?:[/?#-]|$)/i,
    nfl:/\/(?:nfl|pro-football)(?:[/?#-]|$)|(?:^|[^a-z0-9])kxnfl[a-z0-9]*/i,
    ncaaf:/\/(?:college-football|ncaa-football)(?:[/?#-]|$)|(?:^|[^a-z0-9])kxncaaf[a-z0-9]*/i,
    hockey:/\/(?:hockey|nhl|ahl|khl)(?:[/?#-]|$)|(?:^|[^a-z0-9])kx(?:nhl|ahl)[a-z0-9]*/i,
    tennis:/\/(?:tennis|atp|wta|itf)(?:[/?#-]|$)|(?:^|[^a-z0-9])kx(?:atp|wta|itf)[a-z0-9]*/i
  };
  function referenceFor(id, value = '') {
    if(id === 'basketball') return MatchdayRules.blockedReference(value);
    let text = String(value);
    try {text=decodeURIComponent(text);} catch {}
    return pathPatterns[id]?.test(text) || (text.match(/[a-z0-9]+/gi)||[]).some(t=>MatchdaySportSeries[id]?.has(t.toUpperCase()));
  }
  function textFor(id, text = '') {return id === 'basketball' ? MatchdayRules.blockedText(text) : textPatterns[id]?.test(text);}
  function reference(value, hidden) {return hidden.some(id=>referenceFor(id,value));}
  function text(value, hidden) {return hidden.some(id=>textFor(id,value));}
  function page(value, hidden) {
    try {
      const url = new URL(value,'https://kalshi.com');
      for(const id of hidden) {
        if(id === 'basketball' && MatchdayRules.blockedPage(value)) return labels[id];
        if(referenceFor(id,url.pathname)) return labels[id];
        if([...url.searchParams].some(([key,val])=>/^(?:event_?ticker|market_?ticker|ticker|event|market)$/i.test(key) && referenceFor(id,val))) return labels[id];
      }
    } catch {}
    return '';
  }
  globalThis.MatchdayVisibility = Object.freeze({labels,reference,text,page,textFor});
})();
