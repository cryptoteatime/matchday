import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {IDBFactory} from 'fake-indexeddb';
import {settlementRaw} from './helpers/settlement-raw.js';
const read=n=>fs.readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
function setup(){const c=vm.createContext({URL,URLSearchParams,AbortSignal,setTimeout});for(const n of ['forecast-controls.js','fifteen.js','fifteen-stream.js','fifteen-indicators.js','fifteen-view.js','fifteen-wire.js','fifteen-history.js'])vm.runInContext(read(n),c);return c;}
const at=Date.parse('2026-12-06T08:14:30Z');
const market=(h=30)=>({id:'KXBTC15M-26DEC060315-15',event:'KXBTC15M-26DEC060315',asset:'BTC',method:'average60',comparison:'greater_or_equal',digits:2,strike:100,open:at+h*1000-900000,close:at+h*1000,quoteAt:at,yesAsk:.92,yesBid:.91,noAsk:.09,noBid:.08});
const baseline=(h=30)=>({ok:true,version:'asset-distance-3',at,yes:.995,value:100.075,sigma:.02,predictiveSigma:.021,effective:60,df:59,horizon:h});
const plain=v=>JSON.parse(JSON.stringify(v));
function falling(){const raw=settlementRaw('BTC',at,99.8);raw.tail=raw.tail.map(([t])=>[t,t<=at-20000?100.2:99.8]);raw.volatility=[{seconds:60,count:60,rms:.001}];return raw;}

test('final-minute forecast anticipates raw values rolling out of the average, without reducing uncertainty or changing weights',()=>{
 const c=setup(),f=c.MatchdayFifteen,m=market(),base=baseline(),raw=falling(),before=JSON.stringify({m,base,raw}),settings=JSON.stringify(c.MatchdayForecastControls.get('fifteen')),r=f.settlementEstimate(m,base,raw,at);
 assert.ok(r.yes<.01,'a trailing average above strike must not hide a raw index already below it');assert.ok(Math.abs(r.settlement.conditionalMean-99.8733333333)<1e-8);assert.equal(r.settlement.knownSamples,31);assert.equal(r.settlement.futureSamples,29);assert.equal(r.settlement.baselineYes,.995);assert.equal(r.value,base.value);assert.ok(r.predictiveSigma>=base.predictiveSigma);assert.equal(r.settlement.ready,true);assert.equal(JSON.stringify({m,base,raw}),before);assert.equal(JSON.stringify(c.MatchdayForecastControls.get('fifteen')),settings);
 const up=settlementRaw('BTC',at,100.2);up.tail=raw.tail.map(([t,v])=>[t,200-v]);const higher=f.settlementEstimate(m,{...base,yes:.005,value:99.925},up,at);assert.ok(higher.yes>.99);
});

test('exclusive settlement window includes only known samples and supports all strike directions and original rounding',()=>{
 const f=setup().MatchdayFifteen,raw=settlementRaw('BTC',at,100.003);
 for(const h of [1,2,30,59,60]){const m=market(h),r=f.settlementEstimate(m,baseline(h),raw,at);assert.equal(r.settlement.knownSamples,61-h);assert.equal(r.settlement.futureSamples,h-1);assert.ok(Math.abs(r.settlement.conditionalMean-100.003)<1e-10);}
 const m=market(1),strict=f.settlementEstimate({...m,comparison:'greater'},baseline(1),raw,at),inclusive=f.settlementEstimate(m,baseline(1),raw,at);assert.ok(inclusive.yes>strict.yes);
 assert.ok(Math.abs(f.settlementEstimate({...m,comparison:'less_or_equal'},baseline(1),raw,at).yes-(1-strict.yes))<1e-12);
 assert.ok(Math.abs(f.settlementEstimate({...m,comparison:'less'},baseline(1),raw,at).yes-(1-inclusive.yes))<1e-12);
 const one=f.settlementEstimate(m,baseline(1),raw,at);assert.equal(one.settlement.varianceWeight,0);assert.equal(one.predictiveSigma,baseline(1).predictiveSigma,'retained uncertainty floor prevents a synthetic certainty claim');
});

test('unavailable raw evidence preserves a visible estimate but never permits new or retained blue',()=>{
 const c=setup(),f=c.MatchdayFifteen,m=market(),base=baseline(),good=falling();
 for(const raw of [null,{...good,asset:'ETH'},{...good,source:'other'},{...good,at:at-1000},{...good,observedAt:at+1},{...good,observedAt:at-1},{...good,tail:good.tail.slice(-20)},{...good,tail:good.tail.filter((_,i)=>i!==40)},{...good,tail:[...good.tail,[at+1000,99]]},{...good,volatility:[]},{...good,volatility:[{seconds:60,count:2,rms:1}]}]){const model=f.settlementEstimate(m,base,raw,at);assert.equal(model.yes,base.yes);assert.equal(model.settlement.ready,false);assert.equal(f.assess(m,null,at,model).some(a=>a.supported),false);const html=c.MatchdayFifteenView.markup({rows:[{market:m,chart:null,lastModel:model}]},at);assert.ok(html);}
 const early=market(61),delayed=f.settlementEstimate(early,baseline(61),null,at+2000);assert.equal(delayed.settlement.ready,false,'a pre-window source cannot claim final-minute readiness');
});

test('earlier windows and close-price assets keep their arithmetic; custom uncertainty and temperature still apply',()=>{
 const f=setup().MatchdayFifteen,raw=falling();for(const m of [market(121),{...market(),method:'close'}])assert.equal(f.settlementEstimate(m,baseline((m.close-at)/1000),raw,at).yes,.995);
 const rawWide={...raw,volatility:[{seconds:300,count:200,rms:.1}]},m=market();const normal=f.settlementEstimate(m,baseline(),rawWide,at),custom=f.settlementEstimate(m,{...baseline(),forecastSettings:{volatility:2,temperature:1.5}},rawWide,at);
 assert.ok(custom.predictiveSigma>normal.predictiveSigma);assert.ok(Math.abs(custom.yes-.5)<Math.abs(normal.yes-.5));assert.deepEqual(plain(custom.forecastSettings),{volatility:2,temperature:1.5});
});

test('worker raw feed reaches the same sidebar model via deltas, keeps source times and adds no request or chart rewrite',async()=>{
 const c=setup(),f=c.MatchdayFifteen;let clock=at-60000,calls=0;const m=market(),native={ticker:m.id,event_ticker:m.event,market_type:'binary',status:'active',open_time:new Date(m.open).toISOString(),close_time:new Date(m.close).toISOString(),floor_strike:m.strike,strike_type:m.comparison,custom_strike:{round_digits:2},rules_primary:'CF Benchmarks simple average sixty seconds',yes_ask_dollars:'.92',no_ask_dollars:'.09'};
 const data={live_data:{type:'crypto',is_historical:false,details:{coin:'BTC',event_ticker:m.event,maturity_ts_ms:m.close,timeseries:Array.from({length:1801},(_,i)=>({t:clock-(1800-i)*1000,v:100.075+.005*Math.sin(i/20)}))}}};
 const feed=f.create({now:()=>clock,storage:{get:async()=>({}),set:async()=>{}},fetch:async url=>{calls++;return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/markets?')?{markets:[native],cursor:''}:data};}});await feed.read();
 const pointsBefore=feed.snapshot().rows[0].chart.points;for(let i=0;i<=60;i++){clock=at-60000+i*1000;const raw=clock<=at-20000?100.2:99.8;feed.ingest({type:'cfbenchmarks_value',msg:{index_id:'BRTI',data:JSON.stringify({type:'value',id:'BRTI',time:clock,value:String(raw)}),avg_60s_data:{value:'100.075',window_size:60,window_start_ts_ms:clock-60000,window_end_ts_exclusive:clock}}});}
 const board=feed.snapshot(),row=board.rows[0],original=JSON.stringify(row.chart.points),count=calls,model=f.estimate(row.market,row.chart,clock);assert.equal(model.settlement?.applied,true,JSON.stringify(model));assert.ok(model.yes<.5);assert.equal(row.chart.rawIndex.at,at);assert.equal(row.chart.rawIndex.observedAt,at);assert.equal(calls,count);assert.ok(row.chart.points.length>=pointsBefore.length);
 const pub=c.MatchdayFifteenWire.publisher('settlement'),rx=c.MatchdayFifteenWire.receiver();let mirrored=rx.accept(plain(pub.encode(board)));assert.equal(f.estimate(mirrored.rows[0].market,mirrored.rows[0].chart,clock).yes,model.yes);
 clock+=1000;const next=feed.snapshot(),received=rx.accept(plain(pub.encode({...next,checkedAt:clock})));assert.equal(received.rows[0].chart.rawIndex.observedAt,at);assert.equal(f.estimate(received.rows[0].market,received.rows[0].chart,clock).yes,model.yes);assert.equal(JSON.stringify(row.chart.points),original);assert.equal(calls,count);
});

test('new-version checkpoints and original blue prices preserve conditional settlement evidence across archive restart',async()=>{
 const c=setup(),f=c.MatchdayFifteen,idb=new IDBFactory(),store=c.MatchdayFifteenHistory.archive(idb),m=market(30),chart={event:m.event,method:m.method,receivedAt:at,source:'Kalshi live CF average',rawIndex:settlementRaw('BTC',at,102),points:Array.from({length:1801},(_,i)=>[at-(1800-i)*1000,102+.1*Math.sin(i/25)])},before={id:m.id,asset:m.asset,open:m.open,close:m.close,modelVersion:'asset-distance-2',first:{yes:.8,at:at-10000},anchors:{},nextResultAt:m.close+120000};
 await store.update([m.id],()=>[before]);const engine=c.MatchdayFifteenHistory.create({store,now:()=>at});await engine.observe({rows:[{market:m,chart}]});let r=(await engine.researchRecords())[0];assert.deepEqual(plain(r.first),before.first);assert.equal(r.models['asset-distance-3'].anchors[30].research.settlement.applied,true);
 const model=f.estimate(m,chart,at),row={market:m,chart,trackedSide:'yes',ready:true,blueReady:true,signal:{count:2,blueCount:2,version:f.VERSION,at,sourceAt:at,quoteAt:at}},blue=c.MatchdayFifteenView.blueObservation(row,at,model);assert.ok(blue);await engine.recordBlue([{...plain(blue),stage:'first'},{...plain(blue),stage:'final2m'}]);r=(await engine.researchRecords())[0];assert.equal(r.blueObservations[0].first.ask,.92);assert.equal(r.blueObservations[0].first.settlement.applied,true);assert.equal(r.blueObservations[0].final2m.settlement.rawAt,at);await store.close();const restored=c.MatchdayFifteenHistory.archive(idb);assert.deepEqual(plain((await restored.records())[0]),plain(r));await restored.close();
});

test('missing final-window data clears an existing blue immediately without hiding the forecast, chart or fixed side',()=>{
 const c=setup(),f=c.MatchdayFifteen,v=c.MatchdayFifteenView,state=v.createState(),m=market(30);
 const row=t=>({market:{...m,quoteAt:t},chart:{event:m.event,method:m.method,receivedAt:t,rawIndex:settlementRaw('BTC',t,102),points:Array.from({length:1801},(_,i)=>[t-(1800-i)*1000,102+.1*Math.sin(i/25)])}});
 state.prepare({rows:[row(at)]},at);let board=state.prepare({rows:[row(at+1000)]},at+1000);assert.equal(v.readyCount(board,at+1000),1);assert.ok(board.rows[0].blueTrack);
 const missing=row(at+2000);delete missing.chart.rawIndex;board=state.prepare({rows:[missing]},at+2000);assert.equal(v.readyCount(board,at+2000),0);assert.equal(board.rows[0].blueTrack,null);assert.equal(board.rows[0].trackedSide,'yes');const html=v.markup(board,at+2000);assert.match(html,/Model <b>/);assert.match(html,/Settlement data pending/);assert.match(html,/fifteen-chart/);assert.doesNotMatch(html,/class="fifteen-card[^"]*(?:supported|blue-tracking)/);
});

test('settlement conditioning enters continuously before the final minute without smoothing away new adverse raw prices',()=>{
 const f=setup().MatchdayFifteen,raw=falling(),values=[120,119,90,61,60].map(h=>f.settlementEstimate(market(h),baseline(h),raw,at));assert.equal(values[0].yes,baseline(120).yes);assert.equal(values[1].settlement.transition,1/60);assert.equal(values[2].settlement.transition,.5);assert.equal(values.at(-1).settlement.transition,1);
 assert.ok(Math.abs(values[3].settlement.forecastMean-values[4].settlement.forecastMean)<.01);assert.ok(values[2].yes<values[1].yes);assert.ok(values.at(-1).yes<=values[2].yes);assert.ok(values.slice(1).every(v=>v.predictiveSigma>=baseline().predictiveSigma));
});
