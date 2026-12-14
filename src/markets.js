(() => {
  'use strict';
  const labels={total:'Totals',spread:'Spread',half1:'1st half',half2:'2nd half',period1:'1st period',period2:'2nd period',period3:'3rd period',quarter:'Quarters',teamtotal:'Team totals',other:'More markets'};
  const priority=['total','spread','half1','half2','period1','period2','period3','teamtotal','quarter','other'];
  const valid=t=>typeof t==='string'&&/^[A-Z0-9-]+$/i.test(t);
  function mainTicker(m) {return m.details?.main_game_event_ticker||m.primary_event_tickers?.find(t=>/GAME|MATCH|DOUBLES/.test(t));}
  function related(m) {return [...new Set([mainTicker(m),...(m.primary_event_tickers||[]),...(m.related_event_tickers||[])].filter(valid))];}
  function extraTickers(m) {return related(m).filter(t=>t!==mainTicker(m));}
  function kind(e) {
    const series=e.series_ticker||e.event_ticker?.split('-')[0]||'';
    if(/SETWINNER/.test(series)) return 'other';
    if(/1HFT/.test(series)) return 'other';
    if(/1H/.test(series)) return 'half1';
    if(/2H/.test(series)) return 'half2';
    const period=/([123])P(?:$|SPREAD|TOTAL|BTTS)/.exec(series);
    if(period) return 'period'+period[1];
    if(/[1234]Q/.test(series)) return 'quarter';
    if(/TEAMTOTAL/.test(series)) return 'teamtotal';
    if(/TOTAL/.test(series)) return 'total';
    if(/SPREAD|WINMARGIN|MOV$/.test(series)) return 'spread';
    const title=e.title||'';
    if(/total (?:points|goals|games|sets)|over\/under/i.test(title)) return 'total';
    if(/spread|win.*by (?:over|more)|margin of victory/i.test(title)) return 'spread';
    if(/points|goals|yards|touchdowns|aces|assists|overtime|both.*score|exact score|tiebreak|set(?:\s+\d+)?\s+winner|total sets|receptions/i.test(title)) return 'other';
    return null;
  }
  function openMarket(m,now) {
    return /^(active|open)$/.test(m.status||'')&&!m.result&&
      (!Number.isFinite(Date.parse(m.close_time))||Date.parse(m.close_time)>now)&&
      (!Number.isFinite(Date.parse(m.open_time))||Date.parse(m.open_time)<=now);
  }
  function completed(m,events,now=Date.now()) {
    const ticker=mainTicker(m),event=events.get(ticker),markets=event?.markets;
    // Only the complete outright winner event proves retirement. An expired
    // quote, missing listing, suspended book or settled half/total does not.
    if(!valid(ticker)||event?.event_ticker!==ticker||event.mutually_exclusive!==true||!Number.isFinite(Date.parse(m.start_date))||Date.parse(m.start_date)>now||!Array.isArray(markets)||markets.length<2||markets.length>3||m.type?.startsWith('soccer_')&&markets.length!==3)return false;
    return new Set(markets.map(r=>r?.ticker)).size===markets.length&&markets.filter(r=>r?.result==='yes').length===1&&markets.every(r=>typeof r?.ticker==='string'&&r.ticker.startsWith(ticker+'-')&&r.status==='finalized'&&['yes','no'].includes(r.result)&&Number.isFinite(Date.parse(r.settlement_ts))&&Date.parse(r.settlement_ts)>=Date.parse(m.start_date)&&Date.parse(r.settlement_ts)<=now);
  }
  function summarize(m,events,comboEvents,now=Date.now()) {
    const main=mainTicker(m),links=[];
    for(const ticker of extraTickers(m)) {
      const event=events.get(ticker),category=event&&kind(event);
      if(!category||!event.markets?.some(market=>openMarket(market,now))) continue;
      const series=(event.series_ticker||ticker.split('-')[0]).toLowerCase();
      links.push({kind:category,label:labels[category],ticker,url:`https://kalshi.com/markets/${series}/${series}/${ticker.toLowerCase()}`});
    }
    // Prefer a plain half/period winner over a half spread/total for its shortcut.
    links.sort((a,b)=>priority.indexOf(a.kind)-priority.indexOf(b.kind)||a.ticker.split('-')[0].length-b.ticker.split('-')[0].length||a.ticker.localeCompare(b.ticker));
    const shortcuts=[...new Map(links.map(l=>[l.kind,links.find(x=>x.kind===l.kind)])).values()];
    return {mainMarketOpen:events.get(main)?.markets?.some(market=>openMarket(market,now))===true,marketKinds:shortcuts.map(l=>l.kind),marketLinks:shortcuts.slice(0,6),comboEligible:related(m).some(t=>comboEvents.has(t)&&events.get(t)?.markets?.some(market=>openMarket(market,now))),mainEventTicker:main};
  }
  function include(game,preferences) {
    const mode=preferences.marketMode||'expanded';
    return mode==='all'||(mode==='combos'?game.comboEligible===true:(game.sport==='tennis'&&game.mainMarketOpen===true)||Array.isArray(game.marketKinds)&&game.marketKinds.length>0);
  }
  globalThis.MatchdayMarkets=Object.freeze({related,extraTickers,summarize,include,completed});
})();
