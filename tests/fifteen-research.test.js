import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {IDBFactory} from 'fake-indexeddb';
const source=n=>fs.readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
const at=Date.parse('2026-11-30T06:10:00Z');
function setup(){const c=vm.createContext({AbortSignal,URL,URLSearchParams,setTimeout,fetch:()=>assert.fail('recorder cannot fetch')});for(const file of ['fifteen-indicators.js','fifteen-research.js','fifteen.js','fifteen-history.js'])vm.runInContext(source(file),c);return c;}
const market=(over={})=>({id:'KXBTC15M-26NOV300115-00',event:'KXBTC15M-26NOV300115',asset:'BTC',open:at-600000,close:at+300000,method:'close',comparison:'greater_or_equal',digits:2,strike:100,quoteAt:at,yesAsk:.9,noAsk:.11,yesBid:.89,noBid:.1,...over});
const chart=(m,end=at,fn=(s)=>100+s*.001)=>({event:m.event,method:m.method,source:'Kalshi asset chart',receivedAt:end,points:Array.from({length:1801},(_,i)=>[end-(1800-i)*1000,fn(i-1800)])});
const plain=x=>JSON.parse(JSON.stringify(x));

test('signal-time indicator capture uses the same chart values without sampling gates, requests or model changes',()=>{
 const c=setup(),m=market({volume:500,volumeAt:at,bookAt:at,yesBidSize:10,noBidSize:50}),history=Array.from({length:7201},(_,n)=>[at-(7200-n)*1000,102+.1*Math.sin(n/100)]),own={...chart(m,at,s=>102+.1*Math.sin((7200+s)/100)),indicatorPoints:c.MatchdayFifteenIndicators.minuteCloses(history),indicatorGaps:[]},e=c.MatchdayFifteen.estimate(m,own,at),before=JSON.stringify(own),snap=c.MatchdayFifteenResearch.blueIndicators(m,own,at,e);
 assert.equal(snap.at,at);assert.equal(snap.sourceAt,e.at);assert.equal(snap.chartMatched,true);assert.deepEqual(plain(snap.ema.values),plain(c.MatchdayFifteenIndicators.series(own,at).lines.map(line=>line.get(at))));assert.equal(snap.stochRsi.k,c.MatchdayFifteenIndicators.stochSeries(own,at).at(-1)[1]);assert.equal(snap.liquidity.volume,500);assert.ok(JSON.stringify(snap).length<6144);assert.equal(JSON.stringify(own),before);assert.deepEqual(plain(c.MatchdayFifteen.estimate(m,own,at)),plain(e));
 const missing=c.MatchdayFifteenResearch.blueIndicators(m,{...own,event:'foreign'},at,e);assert.equal(missing.chartMatched,false);assert.equal(missing.ema,null);assert.equal(missing.stochRsi,null);assert.equal(missing.liquidity.volume,500);
 const staleVolume=c.MatchdayFifteenResearch.blueIndicators({...m,volumeAt:at+1},own,at,e);assert.equal(staleVolume.liquidity.volume,null);assert.equal(snap.liquidity.volume,500);
});

test('records short/long momentum, deceleration and observed range position using only available past prices',()=>{
 const {MatchdayFifteenResearch:r}=setup(),m=market(),c=chart(m,at,s=>s<=-30?101+(s+30)*.002:101-(s+30)*.001),before=JSON.stringify(c),f=r.capture(m,c,at);
 assert.equal(f.version,'motion-1');assert.equal(f.sourceAt,at);assert.equal(f.seconds,300);assert.equal(f.momentum.length,3);
 const thirty=f.momentum.find(w=>w.seconds===30);assert.ok(thirty.delta<0);assert.ok(thirty.previousDelta>0);assert.ok(thirty.acceleration<0);assert.equal(thirty.span,30);assert.ok(f.ranges[0].fromHigh<0);
 const added={...c,points:[...c.points,[at+1000,9999999]]};assert.deepEqual(plain(r.capture(m,added,at)),plain(f));assert.equal(JSON.stringify(c),before);
 assert.equal(r.capture(m,{...c,receivedAt:at+1},at),null);assert.equal(r.capture(m,{...c,receivedAt:at-15001},at),null);assert.equal(r.capture(m,{...c,event:'other'},at),null);assert.equal(r.capture({...m,raceCoin:'BTC'},c,at),null);assert.equal(r.capture(m,c,m.close),null);
});

test('crossings respect the rounded strike, ties and gaps; missing history is unknown rather than zero momentum',()=>{
 const {MatchdayFifteenResearch:r}=setup(),m=market({strike:100.005}),c=chart(m,at,s=>s<-10?99:s<-5?100:101),f=r.capture(m,c,at);
 assert.equal(f.settlement.boundary,100);assert.equal(f.crossings[0].count,1);assert.equal(f.crossings[0].lastAt,at-5000);assert.equal(f.crossings[0].complete,true);
 const short={...c,points:c.points.slice(-5)},shortF=r.capture(m,short,at);assert.equal(shortF.crossings[0].complete,false);assert.equal(shortF.momentum[0].delta,null);
 const gapped={...c,points:c.points.filter(p=>p[0]<at-11000||p[0]>at-4000)},gapF=r.capture(m,gapped,at);assert.equal(gapF.crossings[0].complete,false);assert.equal(gapF.crossings[0].count,0);assert.equal(gapF.momentum[0].delta,null);
 assert.equal(r.capture({...m,comparison:'less'},c,at).side,'no');assert.ok(Math.abs(r.capture({...m,comparison:'greater'},c,at).settlement.boundary-100.01)<1e-10);
 const flat=r.capture(m,chart(m,at,()=>100),at);assert.equal(flat.momentum[0].delta,0);assert.equal(flat.ranges[0].position,null);
 const duplicate={...c,points:[...c.points.slice(0,-1),c.points.at(-2),c.points.at(-1)]};assert.equal(r.capture(m,duplicate,at),null);
});

test('settlement recording separates raw CF ticks from the chart average and tracks actual final-minute coverage',()=>{
 const {MatchdayFifteenResearch:r}=setup(),m=market({method:'average60',open:at-870000,close:at+30000}),c=chart(m,at,()=>100),tail=Array.from({length:61},(_,i)=>[at-(60-i)*1000,101+i*.01]),raw={asset:m.asset,source:'Kalshi CF raw index',at,observedAt:at,value:tail.at(-1)[1],tail},f=r.capture(m,c,at,raw);
 assert.equal(f.value,100);assert.equal(f.settlement.windowElapsed,30);assert.equal(f.settlement.raw.complete60,true);assert.ok(Math.abs(f.settlement.raw.trailing60-101.305)<1e-9);assert.equal(f.settlement.rawMinusChart,1.5999999999999943);assert.equal(f.settlement.raw.windowSampleCount,31);assert.equal(f.settlement.raw.windowCompleteToSource,true);
 for(const change of [{at:at+1},{asset:'ETH'},{source:'foreign'},{observedAt:at+1},{tail:tail.slice(-10)}]){const x=r.capture(m,c,at,{...raw,...change});if(change.tail)assert.equal(x.settlement.raw.complete60,false);else assert.equal(x.settlement.raw,null);}
 const partial=r.capture(m,c,at,{...raw,tail:tail.filter((_,i)=>i!==40)});assert.equal(partial.settlement.raw.trailing60,null);assert.equal(partial.settlement.raw.windowCompleteToSource,false);
 const close=r.capture({...m,method:'close'},{...c,method:'close'},at,raw);assert.equal(close.settlement.raw,null);assert.equal(close.settlement.windowStart,null);
});

test('journal sampling is bounded, immutable, restart safe and preserves stale quote ages and missing models',()=>{
 const {MatchdayFifteenResearch:r}=setup(),m=market({open:at,close:at+900000}),base={id:m.id,open:m.open,close:m.close},f=r.capture(m,chart(m,at),at),sample={version:'asset-distance-2',yes:.97,sourceAt:at,quoteAt:at-15000,yesAsk:.98};
 r.record(base,f,sample);const first=plain(base.motionResearch.samples[0]);assert.equal(first.quotes.fresh,false);assert.equal(first.model.yes,.97);
 r.record(base,{...f,at:at+1000,sourceAt:at+1000,value:120},sample);assert.deepEqual(plain(base.motionResearch.samples[0]),first);
 const restarted=plain(base);for(let i=1;i<31;i++)r.record(restarted,{...f,at:at+i*30000,sourceAt:at+i*30000},null);assert.equal(restarted.motionResearch.samples.length,30);assert.deepEqual(restarted.motionResearch.samples[0],first);assert.equal(restarted.motionResearch.samples.at(-1).model,null);
});

test('background archive records motion on fixed snapshots and anchors, survives restart, and does not change estimates or request orders',async()=>{
 const c=setup(),idb=new IDBFactory(),store=c.MatchdayFifteenHistory.archive(idb);let clock=at,fail=false,calls=0;
 const m=market(),estimate=c.MatchdayFifteen.estimate;c.MatchdayFifteen={...c.MatchdayFifteen,estimate:(...a)=>fail?{ok:false,reason:'history unavailable',version:'asset-distance-2'}:estimate(...a)};
 const engine=()=>c.MatchdayFifteenHistory.create({store,now:()=>clock,storage:{get:async()=>({matchdayPaperExitSettings:{enabled:false}})},getBook:()=>{calls++;},onExitCandidate:()=>{calls++;}});let e=engine();
 const board=()=>({rows:[{market:{...m,quoteAt:clock},chart:chart(m,clock,s=>102+.1*Math.sin(s/25))}]}),before=estimate(m,board().rows[0].chart,clock);await e.observe(board(),{ok:false});let rows=await e.researchRecords(),first=plain(rows[0].first);assert.equal(first.yes,before.yes);assert.equal(first.research.motion.version,'motion-1');assert.equal(rows[0].motionResearch.samples.length,1);
 clock+=3000;await e.observe(board(),{ok:false});assert.equal((await e.researchRecords())[0].motionResearch.samples.length,1);clock+=30000;e=engine();await e.observe(board(),{ok:false});rows=await e.researchRecords();assert.equal(rows[0].motionResearch.samples.length,2);assert.deepEqual(plain(rows[0].first),first);assert.equal(calls,0);
 fail=true;clock+=30000;await e.observe(board(),{ok:false});rows=await e.researchRecords();assert.equal(rows[0].motionResearch.samples.length,3);assert.equal(rows[0].motionResearch.samples.at(-1).model,null);assert.deepEqual(plain(rows[0].first),first);
 clock=m.close+120000;await e.resolve(async ticker=>({ticker,status:'settled',result:'no',expirationValue:99.5,at:clock}));assert.equal((await e.report(true)).records[0].outcome.expirationValue,99.5);assert.equal(calls,0);await store.close();
});

test('new missing-model records retain motion without inventing a forecast; failed atomic writes preserve earlier research',async()=>{
 const c=setup(),idb=new IDBFactory(),store=c.MatchdayFifteenHistory.archive(idb),m=market();c.MatchdayFifteen={...c.MatchdayFifteen,estimate:()=>({ok:false,reason:'Not enough history',version:'asset-distance-2'})};
 const e=c.MatchdayFifteenHistory.create({store,storage:{get:async()=>({})},now:()=>at});await e.observe({rows:[{market:m,chart:chart(m)}]},{ok:false});const row=(await e.researchRecords())[0];assert.equal(row.first,undefined);assert.equal(row.motionResearch.samples[0].model,null);assert.equal(row.motionResearch.samples[0].quotes.fresh,true);
 await assert.rejects(store.update([m.id],()=>{throw Error('failed transaction');}));assert.deepEqual(plain((await e.researchRecords())[0]),plain(row));await store.close();
});

test('existing result requests retain numeric underlying expiration values, never substitute contract payouts',async()=>{
 const c=setup();let calls=0,payload={ticker:market().id,status:'settled',result:'no',expiration_value:'99.45',settlement_value_dollars:'0.00'};const feed=c.MatchdayFifteen.create({storage:{get:async()=>({}),set:async()=>{}},now:()=>at+900000,fetch:async()=>{calls++;return {ok:true,headers:{get:()=>null},json:async()=>({market:payload})};}});
 const result=await feed.result(market().id);assert.equal(result.expirationValue,99.45);assert.equal(result.result,'no');await feed.result(market().id);assert.equal(calls,1);
 const other=c.MatchdayFifteen.create({storage:{get:async()=>({}),set:async()=>{}},now:()=>at+900000,fetch:async()=>({ok:true,headers:{get:()=>null},json:async()=>({market:{...payload,expiration_value:'unavailable'}})})});assert.equal((await other.result(market().id)).expirationValue,undefined);
});

test('records contract activity and aligned BTC co-movement without treating it as underlying volume or live model input',()=>{
 const c=setup(),r=c.MatchdayFifteenResearch,m=market({id:'KXETH15M-26NOV300115-00',event:'KXETH15M-26NOV300115',asset:'ETH',method:'average60',volume:123,volumeAt:at,openInterest:40,openInterestAt:at,yesBidSize:7}),btc=market({method:'average60'}),own=chart(m,at,s=>20*Math.exp(.002*Math.sin(s/25))),ref=chart(btc,at,s=>100*Math.exp(.001*Math.sin(s/25))),features=r.capture(m,own,at,null,{market:btc,chart:ref});
 assert.equal(features.liquidity.volume,123);assert.equal(features.liquidity.underlyingVolume,null);assert.equal(features.liquidity.yesBidSize,7);assert.ok(Math.abs(features.btc.windows[0].beta-2)<1e-10);assert.ok(Math.abs(features.btc.windows[0].correlation-1)<1e-10);assert.equal(features.btc.windows[0].count,6);
 assert.equal(r.capture(m,own,at,null,{market:{...btc,asset:'DOGE'},chart:ref}).btc,null);assert.equal(r.capture(m,own,at,null,{market:btc,chart:{...ref,receivedAt:at-16000}}).btc,null);assert.equal(r.capture({...m,volumeAt:at+1},own,at).liquidity.volume,null);
 const future={...ref,points:[...ref.points,[at+1000,999999]]};assert.deepEqual(plain(r.capture(m,own,at,null,{market:btc,chart:future})),plain(features));
 const before=c.MatchdayFifteen.estimate(m,own,at);r.capture(m,own,at,null,{market:btc,chart:ref});assert.equal(c.MatchdayFifteen.estimate(m,own,at),before);
});

test('research-only directional shadow is bounded, settlement-oriented and never changes live estimates',()=>{
 const c=setup(),r=c.MatchdayFifteenResearch,m=market(),own=chart(m,at,s=>100+.0002*s+.02*Math.sin(s/25)),model={...c.MatchdayFifteen.estimate(m,own,at),version:r.SHADOW.modelVersion},features=r.capture(m,own,at),before=plain(model),shadow=r.shadow(m,features,model);
 assert.ok(shadow);assert.equal(shadow.production,false);assert.equal(shadow.calibrated,false);assert.equal(shadow.prospective,false);assert.equal(r.SHADOW.automaticPromotion,false);assert.ok(shadow.yes>model.yes);assert.ok(Math.abs(shadow.meanShift)<=.5*model.predictiveSigma+1e-12);assert.equal(shadow.horizon,(m.close-model.at)/1000);assert.deepEqual(plain(model),before);
 const mixed=plain(features);mixed.momentum[0].delta=-1;assert.equal(r.shadow(m,mixed,model).yes,model.yes);assert.equal(r.shadow(m,features,{...model,at:at-1000}),null);assert.equal(r.shadow(m,features,{...model,version:'other'}),null);
});

test('shadow reviews select first stage observations before outcomes, keep prospective cohorts separate and never promote weights',async()=>{
 const {reviewMotion}=await import('../scripts/review-motion-shadow.js'),config=setup().MatchdayFifteenResearch.SHADOW,open=config.futureOpenAtOrAfter,close=open+900000;
 const observation=(seconds,p,shadow)=>{const at=close-seconds*1000;return {at,sourceAt:at,seconds,model:{version:'asset-distance-2',sourceAt:at,yes:p},quotes:{at,fresh:true},shadow:{version:config.version,planKey:setup().MatchdayFifteenResearch.SHADOW_PLAN,modelVersion:'asset-distance-2',production:false,calibrated:false,prospective:true,at,sourceAt:at,baselineYes:p,yes:shadow}};};
 const row={id:'KXBTC15M-ROUND-00',asset:'BTC',open,close,outcome:{source:'Kalshi confirmed settlement',nativeStatus:'settled',result:'yes',at:close+1000},motionResearch:{samples:[observation(100,.6,.7),observation(120,.7,.8)]}},data={schema:1,kind:'matchday-fifteen-paper',exportedAt:close+2000,records:[row]};
 const result=reviewMotion(data),stage=result.stages.find(s=>s.stage===120);assert.equal(stage.markets,1);assert.ok(Math.abs(stage.shadowBrier-.04)<1e-10);assert.equal(result.readyForReview,false);assert.equal(result.productionChanged,false);assert.equal(result.automaticPromotion,false);
 assert.throws(()=>reviewMotion({...data,records:[row,row]}),/Duplicate/);const bad=structuredClone(data);bad.records[0].motionResearch.samples.forEach(s=>s.quotes.at=s.at+1);assert.equal(reviewMotion(bad).stages.find(s=>s.stage===120).markets,0);
 const older=structuredClone(data);older.records[0].open-=900000;older.records[0].close-=900000;older.records[0].outcome.at-=900000;assert.equal(reviewMotion(older).audit.preProspective,1);
});

test('Stoch RSI observations share the chart calculator, record causal values and leave forecasts unchanged',()=>{
 const c=setup(),i=c.MatchdayFifteenIndicators,r=c.MatchdayFifteenResearch,m=market(),history=Array.from({length:7201},(_,n)=>[at-(7200-n)*1000,102+.1*Math.sin(n/100)]),own={...chart(m,at,s=>102+.1*Math.sin((7200+s)/100)),indicatorPoints:i.minuteCloses(history),indicatorGaps:[]},before=plain(c.MatchdayFifteen.estimate(m,own,at)),input=plain(own),features=r.capture(m,own,at),s=features.stochRsi,display=i.stochSeries(own,at).at(-1);
 assert.equal(s.version,'stoch-rsi-1');assert.deepEqual(plain(s.parameters),[14,14,3,3]);assert.equal(s.available,true);assert.equal(s.sourceAt,at);assert.equal(s.k,display[1]);assert.equal(s.d,display[2]);assert.equal(s.receivedAt,at);assert.ok(s.slopesPerMinute.every(Number.isFinite));assert.deepEqual(plain(c.MatchdayFifteen.estimate(m,own,at)),before);assert.deepEqual(plain(own),input);
 const future={...own,indicatorPoints:[...own.indicatorPoints.slice(0,-1),[at+1000,9999]],points:[...own.points,[at+1000,9999]]};assert.deepEqual(plain(r.capture(m,future,at).stochRsi),plain(s));
 assert.equal(r.capture(m,{...own,indicatorPoints:own.indicatorPoints.slice(-15)},at).stochRsi.available,false);assert.equal(r.capture(m,{...own,indicatorGaps:[[at-1200000,at-1190000]]},at).stochRsi.available,false);assert.equal(r.capture(m,{...own,indicatorPoints:[[at,1],[at,2]]},at).stochRsi,null);assert.equal(r.capture(m,{...own,indicatorGaps:[[0,'invalid']]},at).stochRsi,null);
 assert.equal(r.capture(m,{...own,receivedAt:at-16000},at),null);assert.equal(r.capture(m,{...own,event:'foreign'},at),null);
 const original=c.MatchdayFifteenIndicators;c.MatchdayFifteenIndicators={...original,stochSeries:()=>[[at-61000,10,30],[at-1000,20,25],[at,40,30]]};const cross=r.capture(m,own,at).stochRsi;assert.equal(cross.crossover,'bullish');assert.deepEqual(plain(cross.crossoverBetween),[at-1000,at]);assert.equal(cross.direction,'up');assert.equal(cross.previousAt,at-1000);
});
test('new Stoch RSI evidence survives archive restart/export and settlement without rewriting first forecasts or fixed anchors',async()=>{
 const c=setup(),idb=new IDBFactory(),store=c.MatchdayFifteenHistory.archive(idb),i=c.MatchdayFifteenIndicators,m=market({close:at+120000,open:at-780000});let clock=at;
 const board=()=>{const history=Array.from({length:7201},(_,n)=>[clock-(7200-n)*1000,102+.1*Math.sin(n/100)]);return {rows:[{market:{...m,quoteAt:clock},chart:{...chart(m,clock,s=>102+.1*Math.sin((7200+s)/100)),indicatorPoints:i.minuteCloses(history),indicatorGaps:[]}}]};};
 let e=c.MatchdayFifteenHistory.create({store,now:()=>clock});await e.observe(board());const first=plain((await e.researchRecords())[0].first),anchor=plain((await e.researchRecords())[0].anchors[120]);assert.equal(first.research.motion.stochRsi.available,true);clock+=30000;e=c.MatchdayFifteenHistory.create({store,now:()=>clock});await e.observe(board());let row=(await e.researchRecords())[0];assert.deepEqual(plain(row.first),first);assert.deepEqual(plain(row.anchors[120]),anchor);assert.equal(row.motionResearch.samples.at(-1).stochRsi.available,true);
 clock=m.close+120000;await e.resolve(async ticker=>({ticker,status:'settled',result:'yes',expirationValue:103,at:clock}));const exported=await e.report(true);row=exported.records[0];assert.equal(row.outcome.result,'yes');assert.equal(row.first.research.motion.stochRsi.k,first.research.motion.stochRsi.k);assert.ok(row.motionResearch.samples.every(s=>s.stochRsi.version==='stoch-rsi-1'));await store.close();
});
