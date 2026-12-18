import {test} from 'node:test';
import {withSettlementRaw} from './helpers/settlement-raw.js';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
function setup(){const c=vm.createContext({URL,URLSearchParams,AbortSignal,Date,console,setTimeout});vm.runInContext(read('fifteen.js'),c);vm.runInContext(read('fifteen-indicators.js'),c);vm.runInContext(read('fifteen-view.js'),c);const f=c.MatchdayFifteen;c.MatchdayFifteen={...f,chart:(m,...args)=>withSettlementRaw(f.chart(m,...args),m.asset)};return c;}
const at=Date.parse('2026-11-27T15:14:00Z'),close=at+60000,open=close-900000;
const native=(over={})=>({ticker:'KXBTC15M-26NOV271015-15',event_ticker:'KXBTC15M-26NOV271015',market_type:'binary',status:'active',result:'',open_time:new Date(open).toISOString(),close_time:new Date(close).toISOString(),floor_strike:100,custom_strike:{round_digits:'2'},strike_type:'greater_or_equal',title:'BTC price up in next 15 mins?',yes_ask_dollars:'.95',no_ask_dollars:'.06',rules_primary:'If the simple average of the sixty seconds of CF Benchmarks BRTI is at least the starting value',rules_secondary:'60 RTI prices, rounded to the nearest 2 decimal places.',...over});
function points(end=at,value=102){return Array.from({length:1801},(_,i)=>[end-(1800-i)*1000,value+.35*Math.sin((i-1800)/27)+.15*Math.sin((i-1800)/7)]);}
const data=(m,p=points())=>({live_data:{type:'crypto',is_historical:false,details:{event_ticker:m.event,coin:'BTC',maturity_ts_ms:m.close,timeseries:p.map(([t,v])=>({t,v}))}}});
test('all active 15m offers remain visible; 92–99c and time bounds apply to highlighting only',()=>{
 const {MatchdayFifteen:f}=setup(),m=f.market(native(),at),c=f.chart(m,data(m),at);assert.equal(m.asset,'BTC');assert.equal(m.method,'average60');
 for(const ask of [.92,.925,.99])assert.equal(f.assess({...m,yesAsk:ask},c,at).find(a=>a.side==='yes').highlight,'ready');
 for(const ask of [.919,.991,1]){const a=f.assess({...m,yesAsk:ask},c,at).find(a=>a.side==='yes');assert.ok(a);assert.equal(a.late,false);}
 for(const ask of [.2,.5,.8])assert.ok(f.offers({...m,yesAsk:ask},at).some(a=>a.side==='yes'));
 assert.equal(f.assess({...m,yesAsk:.05,noAsk:.95},c,at).find(a=>a.side==='no').supported,false);
 assert.equal(f.offers(m,m.close).length,0);assert.equal(f.offers(m,m.close+1).length,0);assert.equal(f.offers(m,m.open-1).length,0);
 assert.equal(f.offers(m,m.close-120001).length,2);assert.equal(f.assess(m,c,at+12001).some(a=>a.supported),false);
 assert.equal(f.market(native({open_time:new Date(open-60000).toISOString()}),at),null);assert.equal(f.market(native({market_type:'scalar'}),at),null);assert.equal(f.market(native({result:'yes'}),at),null);
 const unsupported=f.market(native({floor_strike:null,strike_type:'functional',yes_sub_title:'Coin race side'}),at);assert.ok(unsupported);assert.equal(f.estimate(unsupported,null,at).ok,false);
});
test('asset-based probabilities are independent of contract prices; wrong-side and missing evidence never highlight',()=>{
 const {MatchdayFifteen:f}=setup(),m=f.market(native(),at),c=f.chart(m,data(m),at),e=f.estimate(m,c,at);assert.equal(e.ok,true);assert.ok(e.yes>.95);assert.equal(f.assess(m,c,at)[0].supported,true);
 assert.equal(f.estimate({...m,yesAsk:.01,noAsk:.99},c,at).yes,e.yes);
 const low=f.chart(m,data(m,points(at,98)),at);assert.ok(f.estimate(m,low,at).yes<.05);assert.equal(f.assess(m,low,at)[0].supported,false);assert.equal(f.assess({...m,yesAsk:.04,noAsk:.97},low,at).find(a=>a.side==='no').supported,true);
 const near=f.chart(m,data(m,points(at,100)),at);assert.ok(f.estimate(m,near,at).yes<.6);assert.equal(f.assess(m,near,at)[0].supported,false);
 for(const changed of [{strike:null},{method:null},{digits:null},{comparison:'between'}])assert.equal(f.estimate({...m,...changed},c,at).ok,false);
 for(const changed of [null,{...c,event:'foreign'},{...c,receivedAt:at-16000},{...c,points:points(at-13000)}])assert.equal(f.estimate(m,changed,at).ok,false);
 assert.equal(f.estimate(m,{...c,points:points().map(p=>[p[0],102])},at).ok,false);
 assert.equal(f.estimate(m,{...c,points:c.points.filter((p,i)=>i<1700||i>1710)},at).ok,false);
 assert.equal(f.estimate(m,{...c,points:c.points.slice(-100)},at).ok,false);
});
test('native chart schemas bind exact assets and rounds; rounding and opposite strike directions are respected',()=>{
 const {MatchdayFifteen:f}=setup(),m=f.market(native(),at),d=data(m),c=f.chart(m,d,at);
 assert.equal(f.chart(m,{live_data:{...d.live_data,is_historical:true}},at),null);
 for(const change of [{coin:'ETH'},{event_ticker:'foreign'},{maturity_ts_ms:close+1000}])assert.equal(f.chart(m,{live_data:{...d.live_data,details:{...d.live_data.details,...change}}},at),null);
 assert.equal(f.chart(m,data(m,[...points(),[at,103]]),at),null);
 const rounded=f.estimate({...m,strike:102},c,at),strict=f.estimate({...m,strike:102,comparison:'greater'},c,at);assert.ok(rounded.yes>strict.yes);
 assert.ok(Math.abs(f.estimate({...m,comparison:'less'},c,at).yes-(1-f.estimate(m,c,at).yes))<1e-10);
 const oil=f.market(native({ticker:'KXWTI15M-ROUND-15',event_ticker:'KXWTI15M-ROUND',rules_primary:'Pyth close price of the 1-minute candlestick',rules_secondary:'Rounded to the nearest 2 decimal places.'}),at);
 const commodity={live_data:{type:'commodity',details:{event_ticker:oil.event,asset:'WTI',cadence:'15min',timeseries:points().map(([t,v])=>({t,v}))}}};
 assert.equal(oil.method,'close');assert.ok(f.chart(oil,commodity,at));commodity.live_data.details.asset='BRENT';assert.equal(f.chart(oil,commodity,at),null);
});
test('compact asset chart has a strike, escapes names and links, and expires rows at close without another fetch',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),m=f.market(native({title:'BTC <script>alert(1)</script>'}),at),c=f.chart(m,data(m),at),board={rows:[{market:m,chart:c}],nextClose:close};
 const html=v.markup(board,at);assert.match(html,/fifteen-card supported/);assert.match(html,/strike-line/);assert.match(html,/Model/);assert.match(html,/Up <b>95¢/);assert.match(html,/60s avg/);assert.doesNotMatch(html,/<script>/);assert.match(html,/target="_blank"/);assert.match(v.markup(board,close),/No active 15m markets right now/);assert.match(v.markup(board,at+13000),/class="fifteen-card/);assert.doesNotMatch(v.markup(board,at+13000),/fifteen-card supported/);assert.match(v.markup(board,at+13000),/Quotes delayed/);
 const unsupported=v.markup({rows:[{market:m,chart:null}]},at);assert.match(unsupported,/Asset data unavailable/);assert.doesNotMatch(unsupported,/fifteen-card supported/);
});
test('minute-based EMAs match known values and elapsed time rather than tick counts',()=>{
 const {MatchdayFifteenView:v}=setup(),input=[[0,100],[60000,110],[120000,120]],copy=JSON.stringify(input),fast=v.ema(input,9),slow=v.ema(input,21);
 assert.deepEqual(JSON.parse(JSON.stringify(fast)),[[0,100],[60000,102],[120000,105.6]]);
 assert.ok(Math.abs(slow[1][1]-(100+10/11))<1e-12);assert.ok(slow[2][1]<fast[2][1]);assert.equal(JSON.stringify(input),copy);
 const dense=[[0,100],...Array.from({length:12},(_,i)=>[(i+1)*5000,110])];assert.ok(Math.abs(v.ema(dense,9).at(-1)[1]-fast[1][1])<1e-12);
 assert.deepEqual(JSON.parse(JSON.stringify(v.ema(dense,9,[],new Set([0,60000])))),JSON.parse(JSON.stringify(v.ema(dense,9).filter(p=>p[0]===0||p[0]===60000))));
 assert.equal(v.ema([[0,100],[0,1000],[NaN,5],[60000,110]],9).at(-1)[1],102);assert.equal(v.ema(input,0).length,0);
 const gap=v.ema([[0,100],[60000,110],[240000,200],[300000,210]],9,[[60000,240000]]);assert.equal(gap[2][1],200);assert.equal(gap[3][1],202);
});
test('EMA overlays use existing history, reset at gaps and leave model inputs and forecasts unchanged',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),m=f.market(native(),at),history=Array.from({length:3601},(_,i)=>[at-(3600-i)*1000,102+.1*Math.sin(i/25)]).filter(p=>p[0]<at-1800000||p[0]>at-1780000),c=f.chart(m,data(m,history),at),copy=JSON.stringify(c),before=JSON.stringify(f.estimate(m,c,at));
 const html=v.graph(m,c,at),paths=[...html.matchAll(/<path(?: class="([^"]*)")? d="([^"]*)"/g)];assert.equal(paths.length,3);
 assert.deepEqual(paths.slice(1).map(p=>p[1]),['ema-fast','ema-slow']);for(const path of paths)assert.ok((path[2].match(/M/g)||[]).length>=2,'EMA and price must break at the missing interval');for(const path of paths.slice(1))assert.ok((path[2].match(/[ML]/g)||[]).length<=80,'smooth overlay markup stays bounded');
 assert.match(html,/EMA 9/);assert.match(html,/EMA 21/);assert.match(html,/time-adjusted/);assert.match(html,/viewBox="0 0 320 80"/);assert.doesNotMatch(html,/NaN|Infinity|undefined/);
 assert.equal(JSON.stringify(c),copy);assert.equal(JSON.stringify(f.estimate(m,c,at)),before);
 const restored=v.createState();restored.prepare({rows:[{market:m,chart:c}]},at);const saved=restored.snapshot(at),roundtrip=v.createState().restore(saved,at+1000);assert.equal((v.markup(roundtrip,at+1000).match(/class="ema-(?:fast|slow)" d=/g)||[]).length,2);assert.doesNotMatch(JSON.stringify(saved),/ema-fast|ema-slow/);
 assert.doesNotMatch(v.graph(m,{...c,event:'foreign'},at),/ema-fast|ema-slow/);assert.doesNotMatch(v.graph(m,{event:m.event,points:[[at,1]]},at),/ema-fast|ema-slow/);
});
test('EMA graph prefers full-resolution points, caches unchanged data, and only includes future points when their time arrives',()=>{
 const context=setup(),{MatchdayFifteen:f,MatchdayFifteenView:v}=context,m=f.market(native(),at),t=at-120000,c={event:m.event,method:'close',points:[[t,100],[t+30000,120],[t+60000,110],[t+120000,120],[at+2000,1000]],historyPoints:[[t,100],[t+60000,110],[t+120000,120],[at+2000,1000]],historyGaps:[]};
 vm.runInContext('globalThis.emaSteps=0;const originalExpm1=Math.expm1;Math.expm1=x=>{emaSteps++;return originalExpm1(x);};',context);
 const html=v.graph(m,c,at),fast=html.match(/class="ema-fast" d="([^"]*)"/)[1],initial=v.ema(c.points.slice(0,-1),9).at(-1)[1];assert.ok(initial>105.6,'intermediate raw ticks must contribute');assert.doesNotMatch(html,/1000/);
 const steps=context.emaSteps;assert.ok(steps>0);assert.equal(v.graph(m,c,at),html);assert.equal(v.graph(m,{...c,receivedAt:at+1000},at),html);assert.equal(context.emaSteps,steps,'unchanged source arrays must reuse EMAs across quote/metadata updates');const later=v.graph(m,c,at+2000);assert.ok(context.emaSteps>steps);assert.notEqual(later.match(/class="ema-fast" d="([^"]*)"/)[1],fast);assert.equal(c.points.at(-1)[1],1000);
 const plain=v.graph(m,{...c,points:c.historyPoints},at);assert.notEqual(plain.match(/class="ema-fast" d="([^"]*)"/)[1],fast);
});
test('15m worker caches survive restarts, requests are keyless, circuits persist and sports storage is untouched',async()=>{
 const {MatchdayFifteen:f}=setup(),store={matchdayContextCache:{keep:'sports'},matchdayDataKeys:{keep:'private'}},calls=[];let time=at,limited=false;
 const storage={get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))};
 const fetch=async(url,opt)=>{calls.push({url,opt});if(limited)return {ok:false,status:429,headers:{get:k=>k==='Retry-After'?'45':null}};return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/markets?')?{markets:[native()],cursor:''}:data(f.market(native(),time),points(time))};};
 let feed=f.create({fetch,storage,now:()=>time}),r=await feed.read();assert.equal(r.rows.length,1);assert.equal(calls.length,2);assert.ok(calls.every(c=>c.opt.credentials==='omit'&&!c.opt.headers));
 feed=f.create({fetch,storage,now:()=>time});await feed.read();assert.equal(calls.length,2);assert.equal(store.matchdayContextCache.keep,'sports');assert.equal(store.matchdayDataKeys.keep,'private');
 time+=6000;limited=true;await assert.rejects(feed.read());const count=calls.length;feed=f.create({fetch,storage,now:()=>time});await assert.rejects(feed.read());assert.equal(calls.length,count);assert.ok(store.matchdayFifteenLimits.cooldown>=time+45000);
});
test('watching early rounds loads every market, reuses fresh charts, and preserves missing-data cards',async()=>{
 const {MatchdayFifteen:f}=setup();let time=close-300000;const calls=[],store={},missing=native({ticker:'KXBTC15M-26NOV271015-OTHER',floor_strike:null,strike_type:'functional'});
 const feed=f.create({now:()=>time,storage:{get:async()=>store,set:async d=>Object.assign(store,structuredClone(d))},fetch:async url=>{calls.push(url);return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/markets?')?{markets:[native({yes_ask_dollars:'.55'}),missing],cursor:''}:data(f.market(native(),time),points(time))};}});
 let r=await feed.read();assert.equal(r.markets,2);assert.equal(r.rows.length,2);assert.equal(calls.length,2);assert.ok(r.rows.some(row=>row.chart));assert.ok(r.rows.some(row=>row.market.id===missing.ticker&&!row.chart));
 await feed.read();assert.equal(calls.length,2);time+=6000;await feed.read();assert.equal(calls.length,4);time+=5000;await feed.read();assert.equal(calls.length,6);
});

test('15m Favorites, Entered and Combos use verified market/event identities and expire stale holdings/eligibility',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),m=f.market(native(),at),c=f.chart(m,data(m),at),board={rows:[{market:m,chart:c}],nextClose:close};
 const render=o=>v.markup(board,at,false,'',o);
 assert.doesNotMatch(render({view:'favorites',favorites:[m.event]}),/class="fifteen-card/);assert.match(render({view:'favorites',favorites:[m.id]}),/fifteen-star saved/);
 assert.match(render({view:'entered',configured:true,portfolioReady:true,holdingsAt:at,enteredEvents:[m.event]}),/fifteen-card supported entered/);
 assert.doesNotMatch(render({view:'entered',configured:true,portfolioReady:true,holdingsAt:at-65001,enteredEvents:[m.event]}),/class="fifteen-card/);
 assert.match(render({view:'combos',combosAt:at,comboEvents:[m.event]}),/class="fifteen-card/);assert.doesNotMatch(render({view:'combos',combosAt:at-120001,comboEvents:[m.event]}),/class="fifteen-card/);
});

test('model-gap candidates outside the late price window highlight, while modest/low-confidence/stale gaps do not',()=>{
 const {MatchdayFifteen:f}=setup(),time=close-300000,m={...f.market(native({yes_ask_dollars:'.70',floor_strike:101.5}),time)},c=f.chart(m,data(m,points(time,102)),time);
 const a=f.assess(m,c,time).find(a=>a.side==='yes');assert.equal(a.late,false);assert.equal(a.highlight,'model');assert.ok(a.probability>=.85);assert.ok(a.gap>=.05);
 assert.equal(f.assess({...m,yesAsk:.98},c,time).find(a=>a.side==='yes').supported,false);
 const near=f.chart(m,data(m,points(time,101.5)),time);assert.equal(f.assess({...m,yesAsk:.01},near,time).some(a=>a.supported),false);
 assert.equal(f.assess({...m,quoteAt:time-13000},c,time).some(a=>a.supported),false);assert.equal(f.assess(m,null,time).some(a=>a.supported),false);
});
test('one card per market shows both sides through the whole round; highlighted cards sort ahead of ordinary watched cards',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),time=close-300000;
 const make=(name,strike,ask)=>{const market={...f.market(native(),time),id:'KXBTC15M-'+name+'-00',event:'KXBTC15M-'+name,title:name,strike,yesAsk:ask,noAsk:1-ask+.01};const chart={...f.chart(f.market(native(),time),data(f.market(native(),time),points(time,102)),time),event:market.event};return {market,chart};};
 const normal=make('A watched',102,.6),highlight=make('Z highlighted',100,.7),missing=make('B missing',100,.4);missing.chart=null;
 const html=v.markup({rows:[normal,missing,highlight],nextClose:close},time);
 assert.equal((html.match(/<article /g)||[]).length,3);assert.ok(html.indexOf('Z highlighted')<html.indexOf('A watched'));assert.doesNotMatch(html,/class="fifteen-card[^"]*(?:supported|model-gap)/);assert.doesNotMatch(html,/>Ready</);assert.match(html,/Down 31¢/);assert.match(html,/5:00/);assert.match(html,/Asset data unavailable/);
 const blank={...normal,market:{...normal.market,yesAsk:null,noAsk:null}};assert.match(v.markup({rows:[blank]},time),/Up <b>—/);assert.doesNotMatch(v.markup({rows:[blank]},time),/fifteen-card supported/);
});

test('a full watchlist keeps its warm in-memory charts even when the durable cache must trim to its size limit',async()=>{
 const c=setup();c.setTimeout=fn=>{fn();return 0;};const f=c.MatchdayFifteen,store={},markets=Array.from({length:24},(_,i)=>native({ticker:`KXBTC15M-R${i}-15`,event_ticker:`KXBTC15M-R${i}`}));let calls=0;
 const feed=f.create({now:()=>at,storage:{get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},fetch:async url=>{calls++;const event=new URL(url).pathname.split('/').at(-1),m=f.market(markets.find(m=>m.event_ticker===event)||markets[0],at);return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/markets?')?{markets,cursor:''}:data(m)};}});
 const r=await feed.read();assert.equal(r.rows.length,24);assert.equal(calls,25);assert.ok(JSON.stringify(store.matchdayFifteenCache).length*2<1010000);assert.ok(Object.keys(store.matchdayFifteenCache.entries).length<25);
 await feed.read();assert.equal(calls,25);
});

test('Treasury chart aliases match only their exact maturity and event',()=>{
 const {MatchdayFifteen:f}=setup();for(const maturity of [2,5,10,30]){
  const m=f.market(native({ticker:`KX${maturity}YRRATE15M-ROUND-00`,event_ticker:`KX${maturity}YRRATE15M-ROUND`,rules_primary:'Pyth close price of Treasury yield',rules_secondary:'Rounded to the nearest 5 decimal places.'}),at);
  const ld={type:'commodity',details:{asset:`US${maturity}Y`,event_ticker:m.event,cadence:'15min',timeseries:points(at,4.5).map(([t,v])=>({t,v}))}};
  assert.ok(f.chart(m,{live_data:ld},at));assert.equal(f.chart(m,{live_data:{...ld,details:{...ld.details,asset:'US99Y'}}},at),null);assert.equal(f.chart(m,{live_data:{...ld,details:{...ld.details,event_ticker:'OTHER'}}},at),null);
 }
});
test('early candidates remain neutral below favorites and become blue only inside the window',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),early=close-300000;
 const m={...f.market(native({yes_ask_dollars:'.70',floor_strike:101.5}),early),title:'Highlighted'},c=f.chart(m,data(m,points(early,102)),early);
 const favorite={market:{...m,id:'KXBTC15M-FAVORITE-00',title:'Favorite',yesAsk:.99},chart:c};
 const markup=v.markup({rows:[{market:m,chart:c},favorite]},early,false,'',{favorites:[favorite.market.id]});assert.ok(markup.indexOf('data-fifteen-card="'+favorite.market.id)<markup.indexOf('data-fifteen-card="'+m.id));assert.doesNotMatch(markup,/class="fifteen-card[^"]*(?:supported|model-gap)/);
 assert.equal(f.assess(m,c,early).find(a=>a.side==='yes').highlight,'model');
 const fresh={...m,quoteAt:at},freshChart=f.chart(fresh,data(fresh,points(at,102.4)),at);
 assert.equal(f.assess(fresh,freshChart,at).find(a=>a.side==='yes').highlight,'ready');assert.doesNotMatch(v.markup({rows:[{market:fresh,chart:freshChart}]},at),/supported model-gap/);
 assert.equal(f.assess({...fresh,quoteAt:at-13000},freshChart,at).some(a=>a.highlight),false);
});
test('coin races are excluded from discovery and every view, including older saved cards',async()=>{
 const c=setup();c.setTimeout=fn=>{fn();return 0;};const f=c.MatchdayFifteen,v=c.MatchdayFifteenView,store={},race=native({ticker:'KXCRYPTOLEAD15M-ROUND-BTC',event_ticker:'KXCRYPTOLEAD15M-ROUND',yes_sub_title:'BTC',floor_strike:null,strike_type:'functional'});let calls=0;
 const feed=f.create({now:()=>at,storage:{get:async()=>store,set:async d=>Object.assign(store,d)},fetch:async url=>{calls++;return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/markets?')?{markets:[native(),race],cursor:''}:data(f.market(native(),at))};}});
 const board=await feed.read();assert.equal(calls,2);assert.equal(board.rows.length,1);assert.equal(f.market(race,at),null);
 const legacy={...board.rows[0].market,id:race.ticker,event:race.event_ticker,series:'KXCRYPTOLEAD15M',raceCoin:'BTC',title:'Coin race'};
 for(const view of ['games','favorites','entered','combos'])assert.doesNotMatch(v.markup({rows:[{market:legacy,chart:board.rows[0].chart}]},at,false,'',{view,favorites:[legacy.id],assetFavorites:['KXCRYPTOLEAD15M:BTC'],portfolioReady:true,holdingsAt:at,enteredEvents:[legacy.event],combosAt:at,comboEvents:[legacy.event]}),/<article /);
 assert.equal(v.createState().restore({schema:1,at,rows:[{market:legacy,tracked:true}]},at).rows.length,0);
});

test('changing model gaps and purple-to-blue transitions do not reshuffle cards within their priority group',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),time=close-300000;
 const row=(name,strike)=>{const market={...f.market(native({yes_ask_dollars:'.70'}),time),id:'KXBTC15M-'+name+'-00',title:name,strike};return {market,chart:f.chart(market,data(market,points(time,102)),time)};};
 const a=row('A stable',100),b=row('B stable',99),board={rows:[b,a]};
 let html=v.markup(board,time);assert.ok(html.indexOf('A stable')<html.indexOf('B stable'));a.market.yesAsk=.5;b.market.yesAsk=.85;html=v.markup(board,time);assert.ok(html.indexOf('A stable')<html.indexOf('B stable'));
 const starred=v.markup(board,time,false,'',{favorites:[a.market.id,b.market.id]});assert.ok(starred.indexOf('A stable')<starred.indexOf('B stable'));
});

test('watch state retains charts and estimates through gaps without giving unconfirmed history priority',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),time=close-300000,state=v.createState();
 const make=(name,value)=>{const market={...f.market(native({yes_ask_dollars:'.70'}),time),id:'KX'+name+'15M-ROUND-00',event:'KX'+name+'15M-ROUND',series:'KX'+name+'15M',title:name};return {market,chart:f.chart(market,data(market,points(time,value)),time)};};
 const a=make('A',100),z=make('Z',102);let board=state.prepare({rows:[a,z],checkedAt:time},time),html=v.markup(board,time);
 assert.ok(html.indexOf('data-fifteen-card="'+z.market.id)<html.indexOf('data-fifteen-card="'+a.market.id));
 board=state.prepare({rows:[a,{market:{...z.market,quoteAt:time+20000},chart:null}],checkedAt:time+20000},time+20000);html=v.markup(board,time+20000);
 assert.match(html,/Updating · last estimate/);assert.match(html,/last-estimate/);assert.doesNotMatch(html,/fifteen-card supported/);assert.equal(board.rows[1].chart.receivedAt,time);assert.equal(board.rows[1].lastModel.at,time);assert.equal((html.match(/<svg class="fifteen-chart"/g)||[]).length,2);
 assert.ok(html.indexOf('data-fifteen-card="'+a.market.id)<html.indexOf('data-fifteen-card="'+z.market.id));
 const snapshot=JSON.parse(JSON.stringify(state.snapshot(time+20000))),reopened=v.createState(),restored=reopened.restore(snapshot,time+21000);
 assert.equal(restored.checkedAt,time+20000);assert.equal(restored.rows[1].chart.receivedAt,time);assert.equal(restored.rows[1].tracked,true);assert.match(v.markup(restored,time+21000),/Updating · last estimate/);assert.doesNotMatch(v.markup(restored,time+21000),/fifteen-card supported/);
 const absent=state.prepare({rows:[a],checkedAt:time+22000},time+22000);assert.equal(absent.rows.length,2);assert.equal(absent.rows[1].market.quoteAt,0);assert.match(v.markup(absent,time+22000),/Market update pending/);
 assert.doesNotMatch(v.markup(state.prepare(null,time+120001),time+120001),/last-estimate/);assert.equal(state.prepare(null,close).rows.length,0);assert.equal(reopened.restore(snapshot,close).rows.length,0);
});
test('asset favorites survive round identity changes and coin races cannot become favorites',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),m=f.market(native(),at),key=f.favoriteKey(m),next={...m,id:'KXBTC15M-NEXT-00',event:'KXBTC15M-NEXT'};
 assert.equal(f.favoriteKey(next),key);assert.match(v.markup({rows:[{market:next,chart:null}]},at,false,'',{view:'favorites',assetFavorites:[key]}),/fifteen-star saved/);
 const race={...m,series:'KXCRYPTOLEAD15M',raceCoin:'BTC'},other={...race,id:'OTHER',raceCoin:'ETH'};
 assert.equal(f.favoriteKey(race),null);assert.equal(f.favoriteKey(other),null);const html=v.markup({rows:[{market:race,chart:null},{market:other,chart:null}]},at,false,'',{view:'favorites',assetFavorites:[f.favoriteKey(race)]});assert.equal((html.match(/<article /g)||[]).length,0);
});
test('incomplete chart refresh preserves original successful cache timestamps across worker restart and cooldown',async()=>{
 const {MatchdayFifteen:f}=setup(),store={};let time=at,bad=false,calls=0;
 const storage={get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},fetch=async url=>{calls++;return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/markets?')?{markets:[native()],cursor:''}:bad?{}:data(f.market(native(),time),points(time))};};
 let feed=f.create({fetch,storage,now:()=>time});await feed.read();bad=true;time+=6000;const r=await feed.read();assert.equal(r.rows[0].chart.receivedAt,at);assert.equal(store.matchdayFifteenCache.entries['chart:'+r.rows[0].market.event].at,at);
 const count=calls;feed=f.create({fetch,storage,now:()=>time});await feed.read();assert.equal(calls,count);assert.equal(store.matchdayFifteenLimits.failures['chart:'+r.rows[0].market.event],time+15000);
});
test('Down candidates use the same early-blue and late-blue checks as Up',()=>{
 const {MatchdayFifteen:f}=setup();for(const time of [close-300000,at]){const m=f.market(native({yes_ask_dollars:'.31',no_ask_dollars:'.70'}),time),c=f.chart(m,data(m,points(time,98)),time),down=f.assess(m,c,time).find(a=>a.side==='no');assert.equal(down.supported,true);assert.equal(down.highlight,'ready');}
});

test('a tracked direction never silently flips to its opposite as its chance falls; fresh evidence still controls highlights',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),time=close-300000;
 for(const firstSide of ['yes','no']){
  const state=v.createState(),m=f.market(native({yes_ask_dollars:'.70',no_ask_dollars:'.70'}),time),chart=value=>f.chart(m,data(m,points(time,value)),time);
  let board=state.prepare({rows:[{market:m,chart:chart(firstSide==='yes'?102:98)}]},time);assert.equal(board.rows[0].trackedSide,firstSide);assert.match(v.markup(board,time),/fifteen-card tracking/);
  board=state.prepare({rows:[{market:m,chart:chart(firstSide==='yes'?98:102)}]},time);let html=v.markup(board,time);assert.equal(board.rows[0].trackedSide,firstSide);assert.doesNotMatch(html,/fifteen-card supported/);assert.match(html,/Model <b>&lt;1%/);assert.ok(html.includes((firstSide==='yes'?'Up':'Down')+' <b>70¢'));
  const reopened=v.createState(),restored=reopened.restore(JSON.parse(JSON.stringify(state.snapshot(time))),time);assert.equal(restored.rows[0].trackedSide,firstSide);
  board=state.prepare({rows:[{market:{...m,[firstSide+'Ask']:null},chart:chart(firstSide==='yes'?98:102)}]},time);html=v.markup(board,time);assert.ok(html.includes((firstSide==='yes'?'Up':'Down')+' <b>—'));assert.doesNotMatch(html,/fifteen-card supported/);
 }
});

test('paper exit orderbook reads use native bid depth, retain original freshness across restarts and reject wrong settled identities',async()=>{
 const {MatchdayFifteen:f}=setup(),store={};let clock=at,calls=0;
 const options={storage:{get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},now:()=>clock,fetch:async(url,opt)=>{calls++;assert.equal(opt.credentials,'omit');assert.equal(opt.method,undefined);return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/orderbook')?{orderbook_fp:{yes_dollars:[['0.8000','8.50'],['0.9000','10.25']],no_dollars:[]}}:{market:{ticker:'WRONG',status:'settled',result:'yes'}}};}};
 let feed=f.create(options),b=await feed.book('KXBTC15M-ROUND-00');assert.equal(b.yesBid,.9);assert.equal(b.yesBidSize,10.25);assert.equal(b.noBid,null);assert.equal(b.at,clock);feed=f.create(options);clock+=1000;assert.equal((await feed.book(b.ticker)).at,at);assert.equal(calls,1);await assert.rejects(feed.result(b.ticker),/identity/);
});

test('Student predictive distribution matches analytic tails and acknowledges limited horizon-length history',()=>{
 const {MatchdayFifteen:f}=setup();for(const z of [-8,-2,-.5,0,.5,2,8]){assert.ok(Math.abs(f.student(z,1)-(.5+Math.atan(z)/Math.PI))<1e-9);assert.ok(Math.abs(f.student(z,2)-(.5+z/(2*Math.sqrt(z*z+2))))<1e-9);}
 const m=f.market(native({floor_strike:100.1}),at),trend=Array.from({length:1801},(_,i)=>[at-(1800-i)*1000,100.2-(1800-i)*.001+.002*Math.sin(i/13)]),c=f.chart(m,data(m,trend),at);
 const early=f.estimate({...m,close:at+600000},c,at),late=f.estimate(m,c,at);assert.equal(early.ok,true);assert.ok(early.baselineYes>.99);assert.ok(early.yes<.8);assert.ok(late.yes>early.yes);assert.ok(early.sigma>.5);assert.ok(early.effective<late.effective);assert.equal(early.calibrated,false);
});
test('currently blue cards lead favorites and purple candidates; favorites only break ties within the same readiness group',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),m=f.market(native(),at),c=f.chart(m,data(m),at),rows=[{market:{...m,id:'FAV',title:'Saved',yesAsk:1,noAsk:.01},chart:c},{market:{...m,id:'BLUE',title:'Ready'},chart:c},{market:{...m,id:'PURPLE',title:'Early',close:at+300000,yesAsk:.7,strike:101.5},chart:c}];
 const ids=[...v.markup({rows},at,false,'',{favorites:['FAV']}).matchAll(/data-fifteen-card="([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(ids,['BLUE','PURPLE','FAV']);
});
test('readiness requires independent source updates; stale data keeps direction history but removes blue',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),m=f.market(native(),at),state=v.createState(),c=f.chart(m,data(m),at);let b=state.prepare({rows:[{market:m,chart:c}]},at);assert.equal(b.rows[0].ready,false);assert.match(v.markup(b,at),/Confirming/);state.prepare({rows:[{market:m,chart:c}]},at+1000);b=state.prepare({rows:[{market:{...m,quoteAt:at+5000},chart:f.chart(m,data(m,points(at+5000)),at+5000)}]},at+5000);assert.equal(b.rows[0].ready,true);assert.match(v.markup(b,at+5000),/tracking supported/);b=state.prepare(null,at+20000);assert.match(v.markup(b,at+20000),/fifteen-card tracking/);assert.doesNotMatch(v.markup(b,at+20000),/tracking supported/);
});
test('native finalized status with an actual settlement timestamp verifies outcomes; unconfirmed finalization does not',async()=>{
 const {MatchdayFifteen:f}=setup(),store={};let stamp=new Date(at-1000).toISOString();const feed=f.create({now:()=>at,storage:{get:async()=>store,set:async d=>Object.assign(store,d)},fetch:async url=>({ok:true,headers:{get:()=>null},json:async()=>url.includes('?tickers=')?{markets:[{ticker:'KXBTC15M-ROUND-00',status:'finalized',result:'no',settlement_ts:stamp},{ticker:'OTHER',status:'finalized',result:'yes',settlement_ts:stamp}]}:{market:{ticker:'KXBTC15M-NOSETTLEMENT-00',status:'finalized',result:'yes'}}})});const r=await feed.results(['KXBTC15M-ROUND-00']);assert.equal(r.length,1);assert.equal(r[0].result,'no');assert.equal((await feed.result('KXBTC15M-NOSETTLEMENT-00')).result,null);
});

test('rate limits slow future requests durably and preserve original cached data across restart',async()=>{
 const c=setup();c.setTimeout=fn=>{fn();return 0;};const f=c.MatchdayFifteen,store={};let clock=at,calls=0;
 const options={now:()=>clock,storage:{get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},fetch:async()=>{calls++;return {ok:false,status:429,headers:{get:k=>k==='Retry-After'?'45':null}};}};
 let feed=f.create(options);await assert.rejects(feed.read(),/rate-limited/);assert.equal(store.matchdayFifteenLimits.pacingMs,400);const count=calls;feed=f.create(options);await feed.ready;assert.equal(feed.status().pacingMs,400);clock+=1000;await assert.rejects(feed.read(),/rate-limited/);assert.equal(calls,count);
});

test('confirmed neutral candidate becomes blue at exactly two minutes without restarting confirmation, and gaps do not erase evidence',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),state=v.createState(),time=close-130000;
 const row=(t,value=102)=>{const m=f.market(native({yes_ask_dollars:'.70',floor_strike:101.5}),t);return {market:m,chart:f.chart(m,data(m,points(t,value)),t)};};
 let b=state.prepare({rows:[row(time)]},time);assert.equal(b.rows[0].ready,false);
 for(let i=1;i<5;i++){b=state.prepare({rows:[row(time)]},time+i*1000);assert.equal(b.rows[0].signal.count,1);assert.equal(b.rows[0].ready,false);}
 b=state.prepare({rows:[row(time+6000)]},time+6000);assert.equal(b.rows[0].ready,true);assert.doesNotMatch(v.markup(b,time+6000),/class="fifteen-card[^"]*(?:supported|model-gap)/);
 b=state.prepare(null,close-120001);assert.doesNotMatch(v.markup(b,close-120001),/class="fifteen-card[^"]*(?:supported|model-gap)/);
 b=state.prepare(null,close-120000);assert.match(v.markup(b,close-120000),/tracking supported\"/);assert.doesNotMatch(v.markup(b,close-120000),/class="fifteen-card[^"]*model-gap/);
 b=state.prepare(null,time+20000);assert.equal(b.rows[0].ready,false);assert.equal(b.rows[0].signal.count,2);assert.doesNotMatch(v.markup(b,time+20000),/tracking supported/);
 b=state.prepare({rows:[row(time+21000,102.4)]},time+21000);assert.equal(b.rows[0].ready,true);
 const reopened=v.createState();b=reopened.restore(JSON.parse(JSON.stringify(state.snapshot(time+21000))),time+22000);assert.equal(b.rows[0].ready,false);assert.equal(b.rows[0].signal.count,2); // Compact display history cannot substitute for full model history.
 b=reopened.prepare({rows:[row(time+22500,102.4)]},time+22500);assert.equal(b.rows[0].ready,true);
 b=reopened.prepare({rows:[row(time+23000,98)]},time+23000);assert.equal(b.rows[0].signal.count,0);assert.equal(b.rows[0].ready,false);assert.doesNotMatch(v.markup(b,time+23000),/tracking supported/);
 b=reopened.prepare({rows:[row(time+24000,102.4)]},time+24000);assert.equal(b.rows[0].ready,false);
});

test('slow chart batches refill expired quotes without relabeling old charts or refetching fresh resources',async()=>{
 const c=setup();c.setTimeout=fn=>{fn();return 0;};const f=c.MatchdayFifteen,store={};let clock=at,calls=0;
 const feed=f.create({now:()=>clock,storage:{get:async()=>store,set:async d=>Object.assign(store,d)},fetch:async url=>{calls++;if(url.includes('/live_data/'))clock+=10000;return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/markets?')?{markets:[native()],cursor:''}:data(f.market(native(),clock),points(clock))};}});
 const b=await feed.read();assert.equal(calls,3);assert.equal(b.rows[0].market.quoteAt,at+10000);assert.equal(b.rows[0].chart.receivedAt,at+10000);assert.equal(store.matchdayFifteenCache.entries['window:'+Math.floor(at/900000)+':'].at,at);
});

test('strong early assessment stays an unchanged probability input for the purple watch screen',()=>{
 const {MatchdayFifteen:f}=setup(),time=close-300000,m=f.market(native({yes_ask_dollars:'.90',no_ask_dollars:'.90'}),time);
 for(const side of ['yes','no']){
  const c=f.chart(m,data(m,points(time,side==='yes'?102:98)),time),before=f.estimate(m,c,time),a=f.assess(m,c,time).find(a=>a.side===side);
  assert.ok(a.probability>=.95);assert.ok(a.gap>=.03);assert.equal(a.late,false);assert.equal(a.early,true);assert.equal(a.highlight,'ready');assert.equal(f.estimate({...m,yesAsk:.01,noAsk:.01},c,time),before);
  const narrow=f.assess({...m,[side+'Ask']:a.probability-.02},c,time).find(a=>a.side===side);assert.equal(narrow.early,false);assert.equal(narrow.supported,false);
  assert.equal(f.assess({...m,quoteAt:time-13000},c,time).some(a=>a.supported),false);
 }
});

test('early strong candidates stay neutral despite repeated independent checks',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),time=close-300000,state=v.createState();
 const row=(t,value)=>{const m=f.market(native({yes_ask_dollars:'.70',floor_strike:101.35}),t);return {market:m,chart:f.chart(m,data(m,points(t,value)),t)};};
 state.prepare({rows:[row(time,102)]},time);let b=state.prepare({rows:[row(time+5000,102)]},time+5000);assert.doesNotMatch(v.markup(b,time+5000),/class="fifteen-card[^"]*(?:supported|model-gap)/);
 const strong=row(time+10000,103);b=state.prepare({rows:[strong]},time+10000);assert.equal(b.rows[0].blueReady,false);assert.doesNotMatch(v.markup(b,time+10000),/class="fifteen-card[^"]*(?:supported|model-gap)/);
 b=state.prepare({rows:[strong]},time+11000);assert.equal(b.rows[0].signal.blueCount,1);
 b=state.prepare({rows:[row(time+15000,103)]},time+15000);assert.equal(b.rows[0].blueReady,false);assert.doesNotMatch(v.markup(b,time+15000),/class="fifteen-card[^"]*(?:supported|model-gap)/);assert.equal(v.readyCount(b,time+15000),0);assert.equal(v.blueObservation(b.rows[0],time+15000),null);
 b=state.prepare({rows:[row(time+20000,102)]},time+20000);assert.equal(b.rows[0].blueReady,false);assert.doesNotMatch(v.markup(b,time+20000),/class="fifteen-card[^"]*(?:supported|model-gap)/);
});

test('fresh chart estimates are reused across quote changes, but freshness and contract identity are rechecked',()=>{
 const {MatchdayFifteen:f}=setup(),m=f.market(native(),at),c=f.chart(m,data(m),at),first=f.estimate(m,c,at);
 assert.equal(f.estimate({...m,yesAsk:.70,quoteAt:at+1000},c,at+1000),first);assert.equal(f.estimate(m,c,at+13000).ok,false);
 assert.notEqual(f.estimate({...m,strike:102},c,at+1000),first);assert.equal(f.estimate({...m,event:'OTHER'},c,at+1000).ok,false);
});

test('fresh cache reads do not rewrite the entire feed cache, including after a worker restart',async()=>{
 const c=setup();c.setTimeout=fn=>{fn();return 0;};const f=c.MatchdayFifteen,store={};let clock=at,cacheWrites=0,requests=0;
 const options={now:()=>clock,storage:{get:async()=>structuredClone(store),set:async d=>{if(d.matchdayFifteenCache)cacheWrites++;Object.assign(store,structuredClone(d));}},fetch:async url=>{requests++;return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/markets?')?{markets:[native()],cursor:''}:data(f.market(native(),clock),points(clock))};}};
 let feed=f.create(options);await feed.read();assert.equal(cacheWrites,1);for(let i=0;i<3;i++){clock+=500;await feed.read();}assert.equal(cacheWrites,1);assert.equal(requests,2);
 feed=f.create(options);await feed.read();assert.equal(cacheWrites,1);clock+=6000;await feed.read();assert.equal(cacheWrites,2);assert.equal(requests,4);
});

test('unavailable 15m cards hide in every filter, survive reopen and resume without losing tracked direction or favorites',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),state=v.createState();
 const row=t=>{const market={...f.market(native(),t),available:true};return {market,chart:f.chart(market,data(market,points(t)),t)};};
 state.prepare({rows:[row(at)]},at);let board=state.prepare({rows:[row(at+2000)]},at+2000);assert.equal(v.readyCount(board,at+2000),1);const original=board.rows[0];
 const paused={...row(at+3000),market:{...row(at+3000).market,available:false,marketStatus:'inactive'}};
 board=state.prepare({rows:[paused],discoveryComplete:true},at+3000);assert.equal(board.rows.length,0);assert.equal(v.readyCount(board,at+3000),0);
 for(const view of ['all','favorites','entered','combos'])assert.doesNotMatch(v.markup({rows:[{...original,...paused}]},at+3000,false,'',{view,favorites:[original.market.id],enteredEvents:[original.market.event],portfolioReady:true,configured:true,holdingsAt:at+3000,comboEvents:[original.market.event],combosAt:at+3000}),/<article/);
 const saved=state.snapshot(at+3000),reopened=v.createState();assert.equal(saved.rows.length,1);assert.equal(saved.rows[0].trackedSide,original.trackedSide);assert.equal(reopened.restore(saved,at+3000).rows.length,0);
 const unknown=row(at+4000);delete unknown.market.available;assert.equal(reopened.prepare({rows:[unknown]},at+4000).rows.length,0,'legacy quotes cannot undo a known pause');
 board=reopened.prepare({rows:[row(at+5000)]},at+5000);assert.equal(board.rows.length,1);assert.equal(board.rows[0].trackedSide,original.trackedSide);assert.equal(v.readyCount(board,at+5000),0,'resuming needs independent fresh qualification');assert.match(v.markup(board,at+5000,false,'',{assetFavorites:[f.favoriteKey(original.market)]}),/fifteen-star saved/);
 board=reopened.prepare({rows:[row(at+7000)]},at+7000);assert.equal(v.readyCount(board,at+7000),1);
});

test('only complete discovery omissions hide cards; partial failures and missing charts retain them without stale blue',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),market=f.market(native(),at),chart=f.chart(market,data(market),at),state=v.createState();state.prepare({rows:[{market,chart}]},at);
 for(const update of [null,{rows:[],partial:true,discoveryComplete:false},{rows:[],partial:true,discoveryComplete:true},{rows:[]}]){const board=state.prepare(update,at+1000);assert.equal(board.rows.length,1);assert.equal(v.readyCount(board,at+1000),0);}
 assert.equal(state.prepare({rows:[{market,chart:null}],discoveryComplete:true},at+1000).rows.length,1);
 const hidden=state.prepare({rows:[],discoveryComplete:true},at+2000);assert.equal(hidden.rows.length,0);assert.equal(v.createState().restore(state.snapshot(at+2000),at+3000).rows.length,0);
 assert.equal(state.prepare(null,at+3000).rows.length,0);assert.equal(state.prepare({rows:[{market:{...market,available:true},chart}],discoveryComplete:true},at+4000).rows.length,1);
});

test('existing quote checks persist pauses across worker restarts, reject stale/foreign proof and restore on newer active status',async()=>{
 const c=setup();c.setTimeout=fn=>{fn();return 0;};const f=c.MatchdayFifteen,store={matchdayContextCache:{keep:true}};let clock=at,status='active',responseAt=at,requests=0,mode='normal';
 const options={now:()=>clock,storage:{get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},fetch:async url=>{requests++;const quotes=new URL(url).searchParams.has('tickers');return {ok:mode!=='error',status:mode==='error'?429:200,headers:{get:key=>key==='Date'?new Date(responseAt).toUTCString():null},json:async()=>url.includes('/markets?')?{markets:quotes?(mode==='omit'?[]:[native({status,...(mode==='wrong-round'?{open_time:new Date(open+1000).toISOString(),close_time:new Date(close+1000).toISOString()}:{})}),native({ticker:'KXETH15M-OTHER-00',event_ticker:'KXETH15M-OTHER',status:'inactive'})]):[native()],cursor:''}:data(f.market(native(),clock),points(clock))};}};
 let feed=f.create(options),board=await feed.read();assert.equal(board.discoveryComplete,true);assert.equal(board.rows[0].market.available,true);assert.equal(requests,2);
 clock+=2000;responseAt=clock;status='inactive';board=await feed.refreshQuotes();assert.equal(board.rows[0].market.available,false);assert.equal(requests,3);assert.equal(board.rows[0].chart.receivedAt,at);assert.equal(store.matchdayFifteenCache.availability.length,1,'foreign quote rows cannot enter status cache');
 feed=f.create(options);board=await feed.read();assert.equal(requests,3,'restart reuses fresh discovery/chart caches');assert.equal(board.rows[0].market.available,false,'older active discovery cannot undo pause');assert.equal(store.matchdayContextCache.keep,true);
 clock+=2000;responseAt=at;status='active';board=await feed.refreshQuotes();assert.equal(board.rows[0].market.available,false,'older response cannot revive paused market');
 clock+=2000;responseAt=clock;mode='wrong-round';board=await feed.refreshQuotes();assert.equal(board.rows[0].market.available,false,'wrong-round proof cannot replace the known pause');
 clock+=2000;responseAt=clock;mode='normal';board=await feed.refreshQuotes();assert.equal(board.rows[0].market.available,true);assert.equal(board.rows[0].market.availabilityAt,clock);
 clock+=2000;responseAt=clock;mode='omit';board=await feed.refreshQuotes();assert.equal(board.rows[0].market.available,true,'missing quote row alone proves nothing');
 clock+=2000;mode='error';await assert.rejects(feed.refreshQuotes(),/rate-limited/);assert.equal(feed.snapshot().rows[0].market.available,true);const count=requests;
 feed=f.create(options);await assert.rejects(feed.read(),/rate-limited/);assert.equal(requests,count);assert.ok(store.matchdayFifteenLimits.cooldown>clock);
});

test('malformed or unknown-status discovery rows cannot prove a previous card unavailable',async()=>{
 for(const invalid of [{status:'unknown'},{close_time:'missing'},{market_type:'scalar'}]){
  const c=setup();c.setTimeout=fn=>{fn();return 0;};const f=c.MatchdayFifteen,view=c.MatchdayFifteenView.createState();let clock=at,broken=false;
  const feed=f.create({now:()=>clock,storage:{get:async()=>({}),set:async()=>{}},fetch:async url=>({ok:true,headers:{get:()=>null},json:async()=>url.includes('/markets?')?{markets:[native(broken?invalid:{})],cursor:''}:data(f.market(native(),clock),points(clock))})});
  view.prepare(await feed.read(),clock);clock+=6000;broken=true;const board=await feed.read();assert.equal(board.discoveryComplete,false);assert.equal(board.partial,true);assert.equal(view.prepare(board,clock).rows.length,1);
 }
});

test('discovery marks completeness only after all pages and supports legacy quote/cache formats without refetching',async()=>{
 for(const partial of [false,true]){
  const c=setup();c.setTimeout=fn=>{fn();return 0;};const f=c.MatchdayFifteen,store={};let clock=at,missing=false;
  const feed=f.create({now:()=>clock,storage:{get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},fetch:async url=>({ok:true,headers:{get:()=>null},json:async()=>url.includes('/markets?')?{markets:missing?[native({status:'inactive'})]:[native()],cursor:partial?'repeated':''}:data(f.market(native(),clock),points(clock))})});
  let board=await feed.read();assert.equal(board.discoveryComplete,!partial);assert.equal(board.partial,partial);clock+=6000;missing=true;board=await feed.read();assert.equal(board.rows.length,0);assert.equal(board.discoveryComplete,!partial);
 }
 const c=setup();c.setTimeout=fn=>{fn();return 0;};const f=c.MatchdayFifteen,store={};let clock=at,calls=0;const options={now:()=>clock,storage:{get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},fetch:async url=>{calls++;return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/markets?')?{markets:[native()],cursor:''}:data(f.market(native(),clock),points(clock))};}};
 let feed=f.create(options);await feed.read();clock+=2000;await feed.refreshQuotes();for(const [key,entry] of Object.entries(store.matchdayFifteenCache.entries)){if(key.startsWith('window:'))delete entry.data.availability;if(key.startsWith('quotes:'))entry.data=entry.data.markets;}store.matchdayFifteenCache.availability={invalid:true};const before=calls;feed=f.create(options);assert.equal((await feed.read()).rows.length,1);assert.equal((await feed.refreshQuotes()).rows.length,1);assert.equal(calls,before);assert.equal(store.matchdayFifteenLimits.requests.length,before);
});

test('Brent and natural gas use cached series settlement evidence when rule text omits Pyth, and keep charts if evidence is unavailable',async()=>{
 for(const verified of [true,false]){
  const c=setup();c.setTimeout=fn=>{fn();return 0;};const f=c.MatchdayFifteen,v=c.MatchdayFifteenView,store={},calls=[];let clock=at;
  const contracts=['BRENT','NATGAS'].map(asset=>native({ticker:`KX${asset}15M-ROUND-00`,event_ticker:`KX${asset}15M-ROUND`,rules_primary:`If the close price of the 1-minute candlestick for ${asset} is at least the strike, the market resolves Yes.`,rules_secondary:'Rounded to the nearest 2 decimal places.'}));
  const fetch=async url=>{calls.push(url);const u=new URL(url);return {ok:true,headers:{get:()=>null},json:async()=>{
   if(u.pathname.endsWith('/markets'))return {markets:contracts,cursor:''};
   if(u.pathname.includes('/series/'))return {series:{ticker:u.pathname.split('/').at(-1),frequency:'fifteen_min',settlement_sources:[{name:verified?'Pyth - asset':'Unrecognized source',url:'https://app.pyth.com/explore/Commodities.Index.ASSET%2FUSD'}]}};
   const event=u.pathname.split('/').at(-1),asset=event.split('-')[0].slice(2,-3);return {live_data:{type:'commodity',details:{event_ticker:event,asset,cadence:'15min',timeseries:points(clock).map(([t,v])=>({t,v}))}}};
  }};};
  const options={now:()=>clock,storage:{get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},fetch};let feed=f.create(options),board=await feed.read();assert.equal(board.rows.length,2);
  for(const row of board.rows){assert.ok(row.chart.points.length);assert.equal(f.estimate(row.market,row.chart,clock).ok,verified);assert.equal(row.market.method,verified?'close':null);}
  assert.equal((v.markup(board,clock).match(/<svg class="fifteen-chart"/g)||[]).length,2);assert.equal(calls.filter(u=>u.includes('/series/')).length,2);
  feed=f.create(options);await feed.read();assert.equal(calls.length,5);clock+=6000;board=await feed.read();assert.equal(calls.length,8);assert.equal(calls.filter(u=>u.includes('/series/')).length,2);
 }
});

test('legacy cached contracts keep their verified settlement method when optional series evidence is absent',async()=>{
 const {MatchdayFifteen:f}=setup(),m=f.market(native(),at);delete m.ruleMethod;const c=f.chart(m,data(m),at),entries={['window:'+Math.floor(at/900000)+':']:{at,data:{markets:[m],cursor:''}},['chart:'+m.event]:{at,data:c}};
 const feed=f.create({now:()=>at,storage:{get:async()=>({matchdayFifteenCache:{schema:1,entries}}),set:async()=>{}},fetch:async()=>{throw Error('Fresh caches must not fetch');}});const b=await feed.read();assert.equal(b.rows[0].market.method,'average60');assert.equal(f.estimate(b.rows[0].market,b.rows[0].chart,at).ok,true);
});

test('verified entered positions lead blue, purple and favorites; sold or expired holdings do not stay pinned',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),m=f.market(native(),at),c=f.chart(m,data(m),at);
 const row=(id,title,over={})=>{const market={...m,id,event:'KXBTC15M-'+id,title,...over};return {market,chart:{...c,event:market.event}};};
 const held=row('HELD','Held',{yesAsk:1}),blue=row('BLUE','Blue'),purple=row('PURPLE','Purple',{close:at+300000,yesAsk:.7,strike:101.5}),favorite=row('FAV','Favorite',{yesAsk:1});
 const b={rows:[favorite,purple,blue,held]},options={favorites:['FAV'],portfolioReady:true,holdingsAt:at,enteredEvents:[held.market.event]},ids=h=>[...h.matchAll(/data-fifteen-card="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ids(v.markup(b,at,false,'',options)),['HELD','BLUE','PURPLE','FAV']);assert.match(v.markup(b,at,false,'',options),/fifteen-held/);
 for(const changed of [{enteredEvents:[]},{holdingsAt:at-65001},{portfolioReady:false}]){const html=v.markup(b,at,false,'',{...options,...changed});assert.equal(ids(html)[0],'BLUE');assert.doesNotMatch(html,/class="fifteen-held"/);}
});

test('15m favorites lead the confidence remainder below entered/blue/purple with stable ties',()=>{
 const c=setup(),f=c.MatchdayFifteen,v=c.MatchdayFifteenView,m=f.market(native(),at),chart=f.chart(m,data(m),at);
 c.MatchdayFifteen={...f,assess:market=>[{side:'yes',ask:.8,probability:market.p,model:{ok:true},fresh:market.fresh!==false,supported:!!market.highlight,highlight:market.highlight}]};
 const row=(id,p,highlight=null,extra={})=>({market:{...m,id,event:id,title:id,p,highlight,...extra},chart});
 const rows=[row('SAVED-LOW',.71),row('HIGH',.96),row('PURPLE',.99,'model'),row('HELD',.55),row('BLUE',.97,'ready'),row('STALE',.999,null,{fresh:false}),row('MIDDLE',.85),row('UNKNOWN',null)];
 const options={portfolioReady:true,holdingsAt:at,enteredEvents:['HELD'],favorites:['SAVED-LOW']},ids=board=>[...v.markup({rows:board},at,false,'',options).matchAll(/data-fifteen-card="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ids(rows),['HELD','BLUE','PURPLE','SAVED-LOW','HIGH','MIDDLE','STALE','UNKNOWN']);
 const tied=[row('A',.941),row('B',.944)];assert.deepEqual(ids(tied.reverse()),['A','B']);tied[0].market.p=.9401;assert.deepEqual(ids(tied),['A','B'],'invisible decimals do not change equal displayed confidence');
 tied[0].market.p=.96;assert.deepEqual(ids(tied),['B','A'],'a changed displayed percentage reorders the remainder');
 const before=rows.map(r=>r.market.p);ids(rows);assert.deepEqual(rows.map(r=>r.market.p),before,'sorting never changes a forecast');
});

test('red/orange watch thresholds inspect the priced side, preserve live probabilities, and reject stale/unknown inputs',()=>{
 const {MatchdayFifteen:f}=setup(),m=f.market(native({yes_ask_dollars:'.85',no_ask_dollars:'.16'}),at),c=f.chart(m,data(m,points(at,100)),at);
 const e={ok:true,yes:.199999,at,version:f.VERSION};
 assert.equal(f.priceWatch(m,c,at,e).color,'red');
 assert.equal(f.priceWatch(m,c,at,{...e,yes:.2}).color,'orange');
 assert.equal(f.priceWatch(m,c,at,{...e,yes:.3}).color,'orange');
 assert.equal(f.priceWatch(m,c,at,{...e,yes:.300001}),null);
 assert.equal(f.priceWatch({...m,yesAsk:.8499},c,at,e),null);
 const down=f.priceWatch({...m,yesAsk:.1,noAsk:.9},c,at,{...e,yes:.89});assert.equal(down.side,'no');assert.equal(down.color,'red');assert.ok(Math.abs(down.probability-.11)<1e-9);
 for(const change of [{quoteAt:at-12001},{quoteAt:at+1},{open:at+1},{close:at},{raceCoin:'BTC'}])assert.equal(f.priceWatch({...m,...change},c,at,e),null);
 for(const model of [{...e,ok:false},{...e,at:at+1},{...e,at:at-12001},{...e,yes:NaN}])assert.equal(f.priceWatch(m,c,at,model),null);
 const baseline=f.estimate(m,c,at);f.priceWatch(m,c,at);assert.equal(f.estimate(m,c,at),baseline);
});

test('background price-watch records require independent fresh confirmations and survive restart without visible flags',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),state=v.createState();
 const row=(name,value,ask)=>{const market={...f.market(native(),at),id:'KX'+name+'15M-R-00',event:'KX'+name+'15M-R',title:name,yesAsk:ask,noAsk:.05};return {market,chart:f.chart(market,data(market,points(at,value)),at)};};
 const red=row('Red',98,.85),green=row('Green',102,.95),regular=row('Regular',100,.6);
 let board=state.prepare({rows:[regular,green,red]},at);assert.doesNotMatch(v.markup(board,at),/price-watch-red/);
 board=state.prepare({rows:[regular,green,red]},at);assert.equal(board.rows.find(r=>r.market.id===red.market.id).priceSignal.count,1);
 const time=at+3000,rows=[regular,green,red].map(r=>({market:{...r.market,quoteAt:time},chart:{...r.chart,receivedAt:time,points:r.chart.points.map(p=>[p[0]+3000,p[1]])}}));
 board=state.prepare({rows},time);let html=v.markup(board,time,false,'',{portfolioReady:true,holdingsAt:time,enteredEvents:[green.market.event]});assert.doesNotMatch(html,/price-watch-(red|orange)/);assert.ok(html.indexOf('data-fifteen-card="'+green.market.id)<html.indexOf('data-fifteen-card="'+red.market.id));assert.ok(html.indexOf('data-fifteen-card="'+green.market.id)<html.indexOf('data-fifteen-card="'+regular.market.id));
 const restored=v.createState().restore(JSON.parse(JSON.stringify(state.snapshot(time))),time);assert.equal(restored.rows.find(r=>r.market.id===red.market.id).priceSignal.count,2);assert.doesNotMatch(v.markup(restored,time),/price-watch-red/);assert.doesNotMatch(v.markup(state.prepare({rows},time),time),/price-watch-(red|orange)/);assert.doesNotMatch(v.markup(restored,time+13000),/price-watch-red/);
 const sig=f.advancePriceWatch(null,{side:'yes',color:'orange',version:'price-watch-2'},at,at,at);assert.equal(f.advancePriceWatch(sig,{...sig},at+1,at+1,at).count,1);assert.equal(f.advancePriceWatch(sig,{...sig},at+2,at+2,at+2).count,2);assert.equal(f.advancePriceWatch(sig,null,at+2,at+2,at+2).count,0);
});

test('removed red and orange flags cannot override green blue purple favorites or confidence order',()=>{
 const ctx=setup(),f=ctx.MatchdayFifteen,v=ctx.MatchdayFifteenView;
 ctx.MatchdayFifteen={...f,assess:m=>['yes','no'].map(side=>({side,ask:m[side+'Ask'],probability:side==='yes'?m.p:1-m.p,model:{ok:true},fresh:true,supported:side==='yes'&&!!m.highlight,highlight:side==='yes'?m.highlight:null,gap:.1})),priceWatch:m=>m.watch?{side:'no',color:m.watch,ask:.9,probability:m.watch==='red'?.11:.25,version:'price-watch-2'}:null};
 const row=(name,p,extra={})=>({market:{...f.market(native(),at),id:name,title:name,p,...extra},ready:true,blueReady:true,trackedSide:'yes',priceSignal:{count:2,side:'no',color:extra.watch,version:'price-watch-2'}});
 const rows=[row('Normal',.9),row('Purple',.86,{highlight:'model'}),row('Blue',.96,{highlight:'ready'}),row('Green',.51,{event:'HELD'}),row('Orange',.8,{watch:'orange'}),row('Red',.9,{watch:'red'})];
 const html=v.markup({rows},at,false,'',{portfolioReady:true,holdingsAt:at,enteredEvents:['HELD']});assert.deepEqual([...html.matchAll(/data-fifteen-card="([^"]+)"/g)].map(m=>m[1]),['Green','Blue','Purple','Normal','Red','Orange']);assert.doesNotMatch(html,/price-watch-(red|orange)|Down 90¢ · model/);assert.match(html,/Up <b>95¢/);assert.equal(v.readyCount({rows},at),1);
});

test('20/30 watch boundaries cover both sides and old threshold confirmations cannot survive the rule change',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),m=f.market(native({yes_ask_dollars:'.9',no_ask_dollars:'.11'}),at),chart=f.chart(m,data(m,points(at,98)),at);
 for(const side of ['yes','no'])for(const [p,color] of [[.11,'red'],[.1999,'red'],[.2,'orange'],[.25,'orange'],[.3,'orange'],[.3001,null]]){
  const market={...m,yesAsk:side==='yes'?.9:.1,noAsk:side==='no'?.9:.1},model={ok:true,at,yes:side==='yes'?p:1-p,version:f.VERSION},w=f.priceWatch(market,chart,at,model);assert.equal(w?.color??null,color,side+' '+p);if(w)assert.equal(w.side,side);
 }
 const candidate=f.priceWatch(m,chart,at);assert.equal(candidate.version,'price-watch-2');const old={...candidate,count:2,version:'price-watch-1',at,sourceAt:at,quoteAt:at};assert.equal(f.advancePriceWatch(old,candidate,at,at,at).count,1);
 const state=v.createState();state.prepare({rows:[{market:m,chart}]},at);const saved=JSON.parse(JSON.stringify(state.snapshot(at)));saved.rows[0].priceSignal=old;const restored=v.createState().restore(saved,at);assert.ok(restored.rows[0].priceSignal.count<2);assert.doesNotMatch(v.markup({rows:[{market:m,chart,priceSignal:old}]},at),/price-watch-red/);
});

test('ordinary rank matches the displayed percentage without stale deadbands or probability smoothing',()=>{
 const c=setup(),f=c.MatchdayFifteen,v=c.MatchdayFifteenView;let p=.70;
 c.MatchdayFifteen={...f,estimate:()=>({ok:true,yes:p,at,version:f.VERSION}),assess:()=>[{side:'yes',ask:.8,probability:p,model:{ok:true},fresh:true,supported:false}],priceWatch:()=>null};
 const state=v.createState(),m=f.market(native(),at),board=()=>state.prepare({rows:[{market:m,chart:{points:[[at,100]],receivedAt:at}}]},at);
 assert.equal(board().rows[0].sortConfidence,70);p=.71;let b=board();assert.equal(b.rows[0].sortConfidence,71);assert.match(v.markup(b,at),/Model <b>~71%/);p=.72;assert.equal(board().rows[0].sortConfidence,72);p=.73;assert.equal(board().rows[0].sortConfidence,73);p=.30;assert.equal(board().rows[0].sortConfidence,30);
});

test('market contract-volume fields retain their own timestamps and cannot alter the live forecast',()=>{
 const {MatchdayFifteen:f}=setup(),m=f.market(native({volume_fp:'123.50',volume_24h_fp:'100',open_interest_fp:'4'}),at),plain=f.market(native(),at),c=f.chart(m,data(m),at);
 assert.equal(m.volume,123.5);assert.equal(m.volumeAt,at);assert.equal(m.volume24h,100);assert.equal(m.openInterest,4);assert.equal(plain.volume,undefined);assert.equal(f.market(native({volume_fp:'-1'}),at).volume,undefined);assert.equal(f.estimate(m,c,at).yes,f.estimate(plain,c,at).yes);
});

test('previously confirmed blue keeps tracking both directions after price catches up, without a new entry or badge',()=>{
 for(const comparison of ['greater_or_equal','less'])for(const side of ['yes','no']){
  const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),state=v.createState(),time=close-120000,value=(comparison==='less')===(side==='yes')?98:102;
  const row=(t,ask=.70)=>{const m=f.market(native({strike_type:comparison,yes_ask_dollars:side==='yes'?String(ask):'.01',no_ask_dollars:side==='no'?String(ask):'.01'}),t);return {market:m,chart:f.chart(m,data(m,points(t,value)),t)};};
  state.prepare({rows:[row(time)]},time);let board=state.prepare({rows:[row(time+5000)]},time+5000);assert.equal(board.rows[0].blueReady,true);assert.equal(v.readyCount(board,time+5000),1);
  const prior=board.rows[0],probability=f.estimate(prior.market,prior.chart,time+5000),caught={...prior,market:{...prior.market,[side+'Ask']:1,quoteAt:time+6000}};
  board=state.prepare({rows:[caught]},time+6000);assert.equal(board.rows[0].trackedSide,side);assert.equal(board.rows[0].ready,false);assert.equal(board.rows[0].blueReady,false);assert.equal(v.readyCount(board,time+6000),0);
  assert.equal(f.estimate(caught.market,caught.chart,time+6000),probability);assert.equal(f.assess(caught.market,caught.chart,time+6000).find(a=>a.side===side).supported,false);
  const html=v.markup(board,time+6000);assert.match(html,/class="fifteen-card tracking blue-tracking"/);assert.match(html,/>Tracking<\/div>/);assert.doesNotMatch(html,/class="fifteen-card[^"]* supported/);assert.equal(board.rows[0].blueTrack.sourceAt,time+5000);
  // Repeated cached responses do not refresh the asset observation's age.
  board=state.prepare({rows:[caught]},time+7000);assert.equal(board.rows[0].blueTrack.sourceAt,time+5000);
  board=state.prepare({rows:[row(time+8000)]},time+8000);assert.equal(v.readyCount(board,time+8000),0);assert.match(v.markup(board,time+8000),/class="fifteen-card tracking blue-tracking"/);
  board=state.prepare({rows:[row(time+13000)]},time+13000);assert.equal(v.readyCount(board,time+13000),1);assert.doesNotMatch(v.markup(board,time+13000),/class="fifteen-card[^"]*blue-tracking/);
  const never=v.createState().prepare({rows:[row(time+7000,1)]},time+7000);assert.doesNotMatch(v.markup(never,time+7000),/class="fifteen-card[^"]*blue-tracking/);
  const unconfirmed=v.createState();unconfirmed.prepare({rows:[row(time)]},time);const oneCheck=unconfirmed.prepare({rows:[row(time+1000,1)]},time+1000);assert.doesNotMatch(v.markup(oneCheck,time+1000),/class="fifteen-card[^"]*blue-tracking/);
 }
});

test('tracking blue clears on fresh weakness and cannot hide stale data, missing asks or closed rounds',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),time=close-120000,state=v.createState();
 const row=(t,value=102,ask=.70)=>{const m=f.market(native({yes_ask_dollars:String(ask),no_ask_dollars:'.01'}),t);return {market:m,chart:f.chart(m,data(m,points(t,value)),t)};};
 state.prepare({rows:[row(time)]},time);state.prepare({rows:[row(time+5000)]},time+5000);let b=state.prepare({rows:[row(time+10000,102,1)]},time+10000);assert.match(v.markup(b,time+10000),/class="fifteen-card tracking blue-tracking"/);
 b=state.prepare(null,time+23000);assert.doesNotMatch(v.markup(b,time+23000),/class="fifteen-card[^"]*blue-tracking/);assert.equal(b.rows[0].blueTrack.sourceAt,time+10000);
 b=state.prepare({rows:[row(time+25000,102,1)]},time+25000);assert.match(v.markup(b,time+25000),/class="fifteen-card tracking blue-tracking"/);
 const missing=row(time+26000,102,1);missing.market.yesAsk=null;b=state.prepare({rows:[missing]},time+26000);assert.doesNotMatch(v.markup(b,time+26000),/class="fifteen-card[^"]*blue-tracking/);
 b=state.prepare({rows:[row(time+27000,100.01,1)]},time+27000);assert.equal(b.rows[0].blueTrack,null);assert.doesNotMatch(v.markup(b,time+27000),/class="fifteen-card[^"]*blue-tracking/);
 b=state.prepare({rows:[row(time+28000,102,1)]},time+28000);assert.equal(b.rows[0].blueTrack,null);assert.doesNotMatch(v.markup(b,time+28000),/class="fifteen-card[^"]*blue-tracking/);
 assert.equal(state.prepare(null,close).rows.length,0);
});

test('tracking proof survives a short restart but rejects changed contracts, versions, future times and expired evidence',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),time=close-120000,state=v.createState();
 const row=(t,ask=.70)=>{const m=f.market(native({yes_ask_dollars:String(ask),no_ask_dollars:'.01'}),t);return {market:m,chart:f.chart(m,data(m,points(t,102)),t)};};
 state.prepare({rows:[row(time)]},time);state.prepare({rows:[row(time+5000)]},time+5000);state.prepare({rows:[row(time+6000,1)]},time+6000);const saved=JSON.parse(JSON.stringify(state.snapshot(time+6000)));
 const reopened=v.createState();let b=reopened.restore(saved,time+7000);assert.doesNotMatch(v.markup(b,time+7000),/class="fifteen-card[^"]*blue-tracking/);b=reopened.prepare({rows:[row(time+8000,1)]},time+8000);assert.match(v.markup(b,time+8000),/class="fifteen-card tracking blue-tracking"/);assert.equal(v.readyCount(b,time+8000),0);
 for(const mutate of [s=>s.rows[0].market.strike=99.9,s=>s.rows[0].blueTrack.version='old',s=>s.rows[0].blueTrack.sourceAt=time+20000,s=>s.rows[0].blueTrack.side='no']){
  const changed=structuredClone(saved);mutate(changed);const reset=v.createState();reset.restore(changed,time+7000);b=reset.prepare({rows:[row(time+8000,1)]},time+8000);assert.doesNotMatch(v.markup(b,time+8000),/class="fifteen-card[^"]*blue-tracking/);
 }
 const expired=v.createState();expired.restore(saved,time+72000);b=expired.prepare({rows:[row(time+73000,1)]},time+73000);assert.doesNotMatch(v.markup(b,time+73000),/class="fifteen-card[^"]*blue-tracking/);
});

test('one-hour graphs show pre-round momentum, preserve peaks and gaps, and retain compact history through restart',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),m=f.market(native(),at),history=Array.from({length:3601},(_,i)=>[at-(3600-i)*1000,102+.1*Math.sin(i/25)]).filter(p=>p[0]<at-1800000||p[0]>at-1780000);
 history[500][1]=110;history[501][1]=95;const chart=f.chart(m,data(m,history),at);
 assert.ok(chart.historyPoints.some(p=>p[1]===110));assert.ok(chart.historyPoints.some(p=>p[1]===95));assert.ok(chart.historyGaps.some(g=>g[1]-g[0]>5000));assert.ok(chart.historyPoints.length<=240);
 const html=v.graph(m,chart,at),path=html.match(/<path d="([^"]*)"/)[1];assert.match(html,/Past hour/);assert.match(html,/−1h/);assert.match(html,/round-start-line/);assert.ok((path.match(/M/g)||[]).length>=2);assert.match(html,/cx="284.0"/);
 const state=v.createState();state.prepare({rows:[{market:m,chart}]},at);const saved=JSON.parse(JSON.stringify(state.snapshot(at))),restored=v.createState().restore(saved,at+1000);assert.ok(saved.rows[0].chart.historyPoints.length<=80);assert.ok(saved.rows[0].chart.historyPoints[0][0]<m.open);assert.match(v.markup(restored,at+1000),/Past hour/);assert.equal(saved.rows[0].chart.receivedAt,at);
 assert.match(v.graph(m,{...chart,event:'WRONG'},at),/Chart unavailable/);
});

test('28 50 and 80 asset restart snapshots fit the shared budget without dropping rows or re-aging evidence',()=>{
 for(const count of [28,50,80]){
  const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),state=v.createState(),m=f.market(native(),at),history=Array.from({length:3601},(_,i)=>[at-(3600-i)*1000,102+.1*Math.sin(i/25)]).filter(p=>p[0]<at-2000000||p[0]>at-1980000);history[300][1]=110;history[301][1]=95;
  const c=f.chart(m,data(m,history),at),rows=Array.from({length:count},(_,i)=>{const market={...m,id:`KXTEST${i}15M-ROUND-00`,event:`KXTEST${i}15M-ROUND`,series:`KXTEST${i}15M`,asset:'TEST'+i,title:'Asset '+i};return {market,chart:{...c,event:market.event}};});
  state.prepare({rows,checkedAt:at},at);const fresh=rows.map(r=>({market:{...r.market,quoteAt:at+1000},chart:{...r.chart,receivedAt:at+1000,points:r.chart.points.map(p=>[p[0]+1000,p[1]]),historyPoints:r.chart.historyPoints.map(p=>[p[0]+1000,p[1]]),historyGaps:r.chart.historyGaps.map(g=>g.map(t=>t+1000))}}));const before=state.prepare({rows:fresh,checkedAt:at+1000},at+1000),original=JSON.stringify(fresh);
  const saved=JSON.parse(JSON.stringify(state.snapshot(at+1000)));assert.ok(JSON.stringify(saved).length*2<=v.SNAPSHOT_BYTES);assert.equal(saved.rows.length,count);assert.equal(JSON.stringify(fresh),original,'compaction cannot change live model inputs');
  const reopened=v.createState(),restored=reopened.restore(saved,at+2000);assert.equal(restored.rows.length,count);assert.equal(restored.checkedAt,at+1000);
  for(let i=0;i<count;i++){const a=before.rows[i],b=saved.rows[i],r=restored.rows[i];assert.equal(b.market.id,a.market.id);assert.equal(b.market.quoteAt,a.market.quoteAt);assert.equal(b.chart.receivedAt,a.chart.receivedAt);assert.deepEqual(b.blueTrack,a.blueTrack?JSON.parse(JSON.stringify(a.blueTrack)):null);assert.equal(b.trackedSide,a.trackedSide);assert.equal(b.signal.count,a.signal.count);assert.equal(b.lastModel.at,a.lastModel.at);assert.equal(b.chart.points.length,1);assert.ok(b.chart.historyPoints.some(p=>p[1]===110));assert.ok(b.chart.historyPoints.some(p=>p[1]===95));assert.ok(b.chart.historyPoints[0][0]<m.open);assert.ok(b.chart.historyGaps.length);assert.equal(r.ready,false);assert.equal(f.estimate(r.market,r.chart,at+2000).ok,false);}
  const path=v.graph(saved.rows[0].market,saved.rows[0].chart,at+2000).match(/<path d="([^"]*)"/)[1];assert.ok((path.match(/M/g)||[]).length>=2,'compaction must never bridge the missing source interval');assert.equal(v.readyCount(restored,at+2000),0);
  const resumed=reopened.prepare({rows:fresh,checkedAt:at+1000},at+2000);assert.equal(resumed.rows[0].lastModel.yes,before.rows[0].lastModel.yes);
 }
});

test('the reported 90 percent model at a 97 cent same-side ask never qualifies or retains blue',()=>{
 for(const side of ['yes','no'])for(const time of [close-300000,close-60000]){
  const context=setup(),f=context.MatchdayFifteen,v=context.MatchdayFifteenView,state=v.createState();let confidence=.99;
  const model=(m,c,t)=>({...f.estimate(m,c,t),yes:side==='yes'?confidence:1-confidence});
  context.MatchdayFifteen={...f,estimate:model,assess:(m,c,t,e)=>f.assess(m,c,t,e||model(m,c,t))};
  const row=(t,ask=.9)=>{const m=f.market(native({yes_ask_dollars:side==='yes'?String(ask):'.01',no_ask_dollars:side==='no'?String(ask):'.01'}),t);return {market:m,chart:f.chart(m,data(m,points(t,side==='yes'?102:98)),t)};};
  state.prepare({rows:[row(time)]},time);let board=state.prepare({rows:[row(time+1000)]},time+1000);assert.equal(v.readyCount(board,time+1000),close-time<=120000?1:0);
  confidence=.90;board=state.prepare({rows:[row(time+2000,.97)]},time+2000);assert.equal(v.readyCount(board,time+2000),0);assert.equal(board.rows[0].blueTrack,null);assert.doesNotMatch(v.markup(board,time+2000),/class="fifteen-card[^"]*(?:supported|blue-tracking)/);
 }
});

 test('asset search matches symbols and names with normalized multiword terms, respects views and never mutates the board',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),base=f.market(native(),at),c=f.chart(base,data(base),at);
 const rows=[['BTC','Bitcoin'],['BRENT','Brent Crude Oil'],['NATGAS','Natural Gas'],['EURUSD','EUR/USD']].map(([asset,title])=>({market:{...base,id:'KX'+asset+'15M-R-00',event:'KX'+asset+'15M-R',series:'KX'+asset+'15M',asset,title},chart:c}));
 const board={rows,checkedAt:at},before=JSON.stringify(board),count=html=>(html.match(/data-fifteen-card=/g)||[]).length;
 for(const query of [' bTc ','BITCOIN']){const html=v.markup(board,at,false,'',{query});assert.equal(count(html),1);assert.match(html,/Open Bitcoin/);}
 for(const query of ['crude brent','BRÉNT—CRUDE'])assert.equal(count(v.markup(board,at,false,'',{query})),1);
 assert.equal(count(v.markup(board,at,false,'',{query:'eur / usd'})),1);assert.equal(count(v.markup(board,at,false,'',{query:'gas'})),1);assert.equal(count(v.markup(board,at,false,'',{query:'///'})),4);
 assert.match(v.markup(board,at,false,'',{query:'no-such-asset'}),/No matching assets/);assert.doesNotMatch(v.markup(board,at,false,'',{query:'<img src=x onerror=alert(1)>'}),/<img src=x/);
 assert.equal(count(v.markup(board,at,false,'',{query:'gas',view:'favorites',assetFavorites:['KXBTC15M']})),0);assert.equal(count(v.markup(board,at,false,'',{query:'brent',view:'entered',portfolioReady:true,holdingsAt:at,enteredEvents:['KXBRENT15M-R']})),1);assert.equal(count(v.markup(board,at,false,'',{query:'brent',view:'combos',combosAt:at,comboEvents:[]})),0);
 assert.equal(JSON.stringify(board),before);assert.equal(v.readyCount(board,at),v.readyCount(JSON.parse(before),at));
});

test('display range uses price observations, marks bounded midpoint crossings and never bridges feed gaps',()=>{
 const {MatchdayFifteenView:v}=setup(),rows=[[0,90],[15000,110],[30000,95],[45000,105],[60000,100]],before=JSON.stringify(rows),r=v.rangeLevels(rows);
 assert.equal(r.low,90);assert.equal(r.high,110);assert.equal(r.equilibrium,100);assert.equal(r.lowAt,0);assert.equal(r.highAt,15000);assert.equal(r.zone,'Equilibrium');assert.equal(r.crossings.length,3);assert.equal(r.crossings.at(-1).at,60000);
 assert.equal(v.rangeLevels([...rows,[75000,101]]).zone,'Premium');assert.equal(v.rangeLevels([...rows,[75000,99]]).zone,'Discount');
 const g=v.rangeLevels(rows,[[15000,30000]]);assert.equal(g.crossings.some(c=>c.from===15000&&c.to===30000),false);assert.equal(v.rangeLevels(rows,[[0,60000]]).crossings.length,0);
 assert.equal(v.rangeLevels([[0,1],[60000,1]]),null);assert.equal(v.rangeLevels([[0,1]]),null);assert.equal(v.rangeLevels([[0,1],[0,99],[NaN,5],[60000,2]]).high,2);assert.equal(JSON.stringify(rows),before);
});
test('premium discount overlay preserves price and EMA geometry, charts without a forecast, and original research snapshots',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v}=setup(),m=f.market(native(),at),history=Array.from({length:3601},(_,i)=>[at-(3600-i)*1000,100+Math.sin(i/100)]),c={event:m.event,method:'close',receivedAt:at,points:history.slice(-1801),historyPoints:history,historyGaps:[]},before=JSON.stringify(c),model=JSON.stringify(f.estimate(m,c,at));
 const html=v.graph(m,c,at);for(const name of ['range-premium','range-discount','range-equilibrium','range-touch','range-marks'])assert.match(html,new RegExp(name));assert.match(html,/Premium/);assert.match(html,/Discount/);assert.match(html,/>EQ</);assert.match(html,/not confirmed swing structure/);assert.ok((html.match(/class="range-touch/g)||[]).length<=5);assert.equal((html.match(/<path /g)||[]).length,3);assert.match(html,/viewBox="0 0 320 80"/);assert.doesNotMatch(html,/NaN|Infinity|undefined/);
 assert.equal(v.graph(m,{...c,historyPoints:[...history,[at+1000,99999]]},at),html,'future observations cannot alter range, paths or labels');assert.equal(v.graph({...m,strike:null},c,at).includes('range-premium'),true,'display context does not require a forecastable strike');assert.doesNotMatch(v.graph(m,{...c,event:'foreign'},at),/range-premium/);
 const state=v.createState();state.prepare({rows:[{market:m,chart:c}]},at);const snapshot=JSON.stringify(state.snapshot(at));assert.doesNotMatch(snapshot,/range-premium|range-touch|equilibrium|crossings/);assert.equal(JSON.stringify(c),before);assert.equal(JSON.stringify(f.estimate(m,c,at)),model);
});

test('Wilder RSI uses one-minute closes, known seed/smoothing and fresh warm-up after gaps',()=>{
 const {MatchdayFifteenIndicators:i}=setup(),minute=60000,rows=Array.from({length:15},(_,n)=>[n*minute,100+n%2]),before=JSON.stringify(rows);
 assert.equal(i.rsi(rows.slice(0,14)).length,0);assert.equal(i.rsi(rows)[0][1],50);
 assert.ok(Math.abs(i.rsi([...rows,[15*minute,102]]).at(-1)[1]-100*8.5/15)<1e-10);
 for(const [change,value] of [[1,100],[-1,0],[0,50]])assert.equal(i.rsi(Array.from({length:20},(_,n)=>[n*minute,100+n*change])).at(-1)[1],value);
 const long=Array.from({length:31},(_,n)=>[n*minute,100+n%2]);assert.equal(i.rsi(long,14,[[5*minute,6*minute]])[0][0],20*minute);assert.equal(i.rsi(long.filter(p=>p[0]!==5*minute))[0][0],20*minute);
 const dense=long.flatMap(([t,v])=>[[t+1000,v+100],[t+59000,v]]);assert.deepEqual(JSON.parse(JSON.stringify(i.rsi(dense))),JSON.parse(JSON.stringify(i.rsi(long.map(([t,v])=>[t+59000,v])))));
 assert.equal(i.rsi([[0,1],[0,99],[NaN,3],...long.slice(1)]).at(-1)[1],i.rsi([[0,1],...long.slice(1)]).at(-1)[1]);assert.equal(i.rsi(long,0).length,0);assert.equal(JSON.stringify(rows),before);
});
test('always-open Stoch RSI and zoom use cached observations, keep gaps and move range labels outside the plotted area',()=>{
 const {MatchdayFifteen:f,MatchdayFifteenView:v,MatchdayFifteenIndicators:i}=setup(),m=f.market(native(),at),history=Array.from({length:3601},(_,n)=>[at-(3600-n)*1000,100+Math.sin(n/100)]),c={event:m.event,method:'close',receivedAt:at,historyPoints:history,points:history.slice(-1801),historyGaps:[]},before=JSON.stringify(c),model=JSON.stringify(f.estimate(m,c,at)),board={rows:[{market:m,chart:c}]},key=f.favoriteKey(m);
 const plain=v.markup(board,at),selected=v.markup(board,at,false,'',{chartViews:{[key]:{rsi:true,minutes:15}}});assert.match(plain,/<svg class="fifteen-rsi"/);assert.doesNotMatch(plain,/data-chart-action="rsi"|fifteen-rsi-wrap" hidden/);assert.match(plain,/stoch-value">\d+/);assert.match(selected,/<svg class="fifteen-rsi"/);assert.match(selected,/Past 15 minutes/);assert.match(selected,/−15m/);assert.match(selected,/current minute provisional/);assert.match(selected,/preserveAspectRatio="none"/);assert.match(v.graph(m,c,at,{minutes:30}),/−30m/);
 for(const minutes of [15,30,60]){const html=v.graph(m,c,at,{minutes});for(const path of html.matchAll(/<path[^>]* d="([^"]*)"/g))for(const xy of path[1].matchAll(/[ML]([\d.]+) ([\d.]+)/g))assert.ok(+xy[1]>=8&&+xy[1]<=284);for(const label of html.matchAll(/class="range-label [^"]*" x="([\d.]+)"/g))assert.ok(+label[1]>284);}
 const cached=i.rsiSeries(c,at);assert.equal(i.rsiSeries({...c,receivedAt:at+1},at),cached);const future={...c,historyPoints:[...history,[at+1000,99999]]};assert.deepEqual(JSON.parse(JSON.stringify(i.rsiSeries(future,at))),JSON.parse(JSON.stringify(cached)));
 assert.match(v.markup({rows:[{market:m,chart:{...c,event:'foreign'}}]},at,false,'',{chartViews:{[key]:{rsi:true}}}),/Stoch RSI —/);assert.equal(JSON.stringify(c),before);assert.equal(JSON.stringify(f.estimate(m,c,at)),model);
 const prefs=v.chartViews({schema:1,assets:{[key]:{minutes:2,rsi:'true',secret:'discard'},bad:{minutes:15,rsi:true}}});assert.deepEqual(JSON.parse(JSON.stringify(prefs)),{[key]:{minutes:60}});assert.equal(v.chartWindow(120),60);
});


test('Stoch RSI has known range/K/D values, resets smoothing at gaps and leaves flat ranges unavailable',()=>{
 const {MatchdayFifteenIndicators:i}=setup(),minute=60000,source=[10,20,30,20,25].map((v,n)=>[n*minute,v]),copy=JSON.stringify(source),out=i.stochRsi(source,3,2,2);
 assert.deepEqual(JSON.parse(JSON.stringify(out)),[[3*minute,50,null],[4*minute,25,37.5]]);assert.equal(JSON.stringify(source),copy);
 assert.equal(i.stochRsi(Array.from({length:40},(_,n)=>[n*minute,50])).length,0);assert.equal(i.stochRsi(source,0).length,0);
 const interrupted=[...source,...source.map(([t,v])=>[t+20*minute,v])];assert.deepEqual(JSON.parse(JSON.stringify(i.stochRsi(interrupted,3,2,2).slice(-2))),[[23*minute,50,null],[24*minute,25,37.5]]);
 assert.deepEqual(JSON.parse(JSON.stringify(i.stochRsi([...source,[4*minute,99],[NaN,1],[5*minute,101]],3,2,2))),JSON.parse(JSON.stringify(out)));
});

test('buyable displayed-side quotes lead 100-cent favorites and tracking without changing held positions or probabilities',()=>{
 for(const side of ['yes','no']){
  const c=setup(),f=c.MatchdayFifteen,v=c.MatchdayFifteenView,m=f.market(native(),at),chart=f.chart(m,data(m),at);
  c.MatchdayFifteen={...f,assess:market=>[{side,ask:market.ask,probability:market.p,model:{ok:true,yes:side==='yes'?market.p:1-market.p},fresh:market.fresh!==false,supported:!!market.highlight,highlight:market.highlight}]};
  const row=(id,ask,p=.99,highlight=null,extra={})=>({market:{...m,id,event:id,title:id,ask,p,highlight,...extra},chart,trackedSide:side});
  const rows=[row('FULL',1),row('ROUND100',.9999),row('FULL-SAVED',1),row('BUY',.98,.96),row('BUY-999',.999,.97),row('HELD',1),row('LOW',.91,.85),row('BLUE',.94,.96,'ready'),row('STALE',.8,.995,null,{fresh:false}),row('NOQUOTE',null)];
  const options={favorites:['FULL-SAVED'],portfolioReady:true,holdingsAt:at,enteredEvents:['HELD']},ids=()=>[...v.markup({rows},at,false,'',options).matchAll(/data-fifteen-card="([^"]+)"/g)].map(m=>m[1]);
  const before=rows.map(r=>r.market.p);let order=ids();assert.equal(order[0],'HELD');assert.deepEqual(order.slice(1,5),['BLUE','BUY-999','BUY','LOW']);for(const id of ['FULL','ROUND100','FULL-SAVED','STALE','NOQUOTE'])assert.ok(order.indexOf(id)>order.indexOf('LOW'),`${side}: ${id}`);
  rows.find(r=>r.market.id==='BUY').market.ask=1;order=ids();assert.ok(order.indexOf('BUY')>order.indexOf('LOW'));
  rows.find(r=>r.market.id==='BUY').market.ask=.98;assert.deepEqual(ids().slice(1,5),['BLUE','BUY-999','BUY','LOW']);assert.deepEqual(rows.map(r=>r.market.p),before);
 }
});

test('confirmed final-two-minute 96-99 cent candidates lead other buyable markets without promoting confidence alone',()=>{
 for(const side of ['yes','no']){
  const c=setup(),f=c.MatchdayFifteen,v=c.MatchdayFifteenView,m=f.market(native(),at),chart=f.chart(m,data(m),at);
  c.MatchdayFifteen={...f,assess:market=>[{side,ask:market.ask,probability:market.p,model:{ok:true},fresh:true,supported:market.qualifies,highlight:market.qualifies?'ready':null}]};
  const row=(id,ask,p,qualifies=true,extra={})=>({market:{...m,id,event:id,title:id,ask,p,qualifies,...extra},chart,trackedSide:side});
  const rows=[row('CHEAPER',.95,.995),row('TOOEXPENSIVE',.991,.995),row('AT96',.96,.98),row('AT99',.99,.992),row('HIGH-ONLY',.99,.999,false),row('EARLY',.98,.995,true,{close:at+120001}),row('UNCONFIRMED',.98,.995)];rows.at(-1).ready=false;
  const before=rows.map(r=>r.market.p),html=v.markup({rows},at),ids=[...html.matchAll(/data-fifteen-card="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(ids.slice(0,2),['AT99','AT96']);assert.ok(ids.indexOf('CHEAPER')>1);assert.ok(ids.indexOf('TOOEXPENSIVE')>1);assert.ok(ids.indexOf('HIGH-ONLY')>1);assert.ok(ids.indexOf('EARLY')>1);assert.ok(ids.indexOf('UNCONFIRMED')>1);assert.deepEqual(rows.map(r=>r.market.p),before);
 }
});
