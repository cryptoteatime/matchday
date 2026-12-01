import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const c=vm.createContext({});vm.runInContext(readFileSync(new URL('../extension/markets.js',import.meta.url),'utf8'),c);const {summarize,include}=c.MatchdayMarkets;
const now=Date.now();
const event=(ticker,status='active',patch={})=>({event_ticker:ticker,series_ticker:ticker.split('-')[0],title:ticker,markets:[{status,close_time:new Date(now+3600000).toISOString(),...patch}]});
test('extra-market filtering uses open markets, not winner outcomes or scheduled metadata',()=>{
  const m={details:{main_game_event_ticker:'KXNHLGAME-TEST'},related_event_tickers:['KXNHLGAME-TEST','KXNHLTOTAL-TEST','KXNHLSPREAD-TEST']};
  let inventory=new Map([['KXNHLGAME-TEST',event('KXNHLGAME-TEST')],['KXNHLTOTAL-TEST',event('KXNHLTOTAL-TEST','closed')],['KXNHLSPREAD-TEST',event('KXNHLSPREAD-TEST','unopened')]]);
  let g=summarize(m,inventory,new Set(['KXNHLGAME-TEST']),now);
  assert.equal(include(g,{}),false);assert.equal(include(g,{marketMode:'combos'}),true);assert.equal(include(g,{marketMode:'all'}),true);
  inventory.set('KXNHLTOTAL-TEST',event('KXNHLTOTAL-TEST'));
  g=summarize(m,inventory,new Set(),now);assert.equal(include(g,{}),true);assert.deepEqual(Array.from(g.marketKinds),['total']);assert.equal(g.marketLinks[0].label,'Totals');
  assert.match(g.marketLinks[0].url,/^https:\/\/kalshi.com\/markets\/kxnhltotal\//);
  inventory.set('KXNHLTOTAL-TEST',event('KXNHLTOTAL-TEST','active',{close_time:new Date(now-1).toISOString()}));assert.equal(include(summarize(m,inventory,new Set(),now),{}),false);
  inventory.set('KXNHLGAME-TEST',event('KXNHLGAME-TEST','closed'));assert.equal(summarize(m,inventory,new Set(['KXNHLGAME-TEST']),now).comboEligible,false);
});
test('verified half and period shortcuts prefer the winner event and stay within the exact matchup',()=>{
  const tickers=['KXNFLGAME-X','KXNFL1HSPREAD-X','KXNFL1H-X','KXNFL2H-X','KXNFLTOTAL-X','KXNFLSPREAD-X'];
  const m={details:{main_game_event_ticker:tickers[0]},primary_event_tickers:tickers,related_event_tickers:tickers};
  const events=new Map([...tickers,'KXNHLTOTAL-OTHER'].map(t=>[t,event(t)]));
  const g=summarize(m,events,new Set(),now);assert.deepEqual(Array.from(g.marketKinds),['total','spread','half1','half2']);assert.equal(g.marketLinks[2].ticker,'KXNFL1H-X');assert.ok(g.marketLinks.every(l=>!l.ticker.includes('OTHER')));
  const hockey=['KXNHLGAME-X','KXNHL1P-X','KXNHL2PTOTAL-X','KXNHL3PSPREAD-X'];
  const h=summarize({details:{main_game_event_ticker:hockey[0]},related_event_tickers:hockey},new Map(hockey.map(t=>[t,event(t)])),new Set(),now);
  assert.deepEqual(Array.from(h.marketKinds),['period1','period2','period3']);
});
test('numbered Challenger set-winner markets count as extra markets for active tennis',()=>{
 const m={details:{main_game_event_ticker:'KXATPCHALLENGERMATCH-26NOV24WILALV'},primary_event_tickers:['KXATPCHALLENGERMATCH-26NOV24WILALV','KXATPCHALLENGERSETWINNER-26NOV24WILALV-1','KXATPCHALLENGERSETWINNER-26NOV24WILALV-2']};
 const events=new Map(m.primary_event_tickers.map(t=>[t,{event_ticker:t,title:'Benjamin Willwerth vs Mateus Alves: Set 2 Winner',markets:[{status:'active'}]}]));
 const data=summarize(m,events,new Set());assert.deepEqual(Array.from(data.marketKinds),['other']);assert.equal(include(data,{marketMode:'expanded'}),true);
});
test('open winner-only tennis is an exception to expanded markets, while closed games and Combo Builder remain strict',()=>{
 const m={details:{main_game_event_ticker:'KXATPMATCH-TEST'}};let g={sport:'tennis',...summarize(m,new Map([['KXATPMATCH-TEST',event('KXATPMATCH-TEST')]]),new Set(),now)};
 assert.equal(g.mainMarketOpen,true);assert.equal(g.marketKinds.length,0);assert.equal(include(g,{marketMode:'expanded'}),true);assert.equal(include({...g,sport:'hockey'},{marketMode:'expanded'}),false);assert.equal(include(g,{marketMode:'combos'}),false);assert.equal(include({...g,mainMarketOpen:false},{marketMode:'expanded'}),false);
});
