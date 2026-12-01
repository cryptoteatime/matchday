import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {IDBFactory} from 'fake-indexeddb';
import {reviewEma} from '../scripts/review-ema-filter.js';
const source=n=>fs.readFileSync(new URL('../extension/'+n,import.meta.url),'utf8'),plain=x=>JSON.parse(JSON.stringify(x));
function setup(){const c=vm.createContext({fetch:()=>assert.fail('EMA research cannot fetch')});for(const n of ['fifteen.js','fifteen-indicators.js','fifteen-research.js','fifteen-view.js','fifteen-history.js'])vm.runInContext(source(n),c);return c;}
const at=Date.parse('2026-11-30T22:10:00Z'),m={id:'KXBTC15M-ROUND-00',event:'KXBTC15M-ROUND',asset:'BTC',open:at-600000,close:at+300000,method:'close',comparison:'greater_or_equal',digits:2,strike:100,quoteAt:at,yesAsk:.9,noAsk:.11};
function chart(fn=()=>102){const points=Array.from({length:1801},(_,i)=>[at-(1800-i)*1000,fn(i-1800)]);return {event:m.event,method:m.method,receivedAt:at,points};}
test('research uses the exact shared chart EMAs, records slopes/alignment and leaves forecasts untouched',()=>{
 const c=setup(),r=c.MatchdayFifteenResearch,f=c.MatchdayFifteen,ind=c.MatchdayFifteenIndicators,board=chart(s=>102+s*.0001),before=JSON.stringify(board),model=JSON.stringify(f.estimate(m,board,at)),signal=r.capture(m,board,at).ema,lines=ind.series(board,at).lines;
 assert.deepEqual(plain(signal.values),plain(lines.map(line=>line.get(at))));assert.equal(signal.side,'yes');assert.ok(signal.eligible);assert.equal(signal.warmupSeconds,1800);assert.ok(signal.slopesPerMinute.every(v=>v>0));assert.equal(signal.planKey,r.EMA_PLAN_KEY);assert.equal(JSON.stringify(board),before);assert.equal(JSON.stringify(f.estimate(m,board,at)),model);
 assert.equal(r.capture(m,chart(()=>98),at).ema.side,'no');assert.equal(r.capture({...m,comparison:'less'},chart(),at).ema.side,'no');assert.equal(r.capture(m,chart(()=>100),at).ema.side,null);
 const differentlyPriced=r.capture({...m,yesAsk:.1,noAsk:.91},board,at).ema;assert.deepEqual(plain(differentlyPriced),plain(signal));
});
test('gaps and short history cannot qualify; future, foreign and malformed history cannot leak into EMA proof',()=>{
 const c=setup(),r=c.MatchdayFifteenResearch,base=chart(),original=r.capture(m,base,at).ema,future={...base,points:[...base.points,[at+2000,1000]]};assert.deepEqual(plain(r.capture(m,future,at).ema),plain(original));
 const gap={...base,points:base.points.filter(p=>p[0]<at-120000||p[0]>at-60000)},g=r.capture(m,gap,at).ema;assert.equal(g.eligible,false);assert.ok(g.warmupSeconds<60);assert.deepEqual(plain(g.slopesPerMinute),[null,null]);
 assert.equal(r.capture(m,{...base,points:base.points.slice(-20)},at).ema.eligible,false);assert.equal(r.capture(m,{...base,receivedAt:at-16000},at),null);assert.equal(r.capture(m,{...base,event:'foreign'},at),null);
 assert.equal(r.capture(m,{...base,historyPoints:[[at,1],[at,2]]},at).ema,null);assert.equal(r.capture(m,{...base,historyGaps:[[at,at-1]]},at).ema,null);
 const reversed=r.capture({...m,method:'average60',comparison:'less_or_equal'},{...base,method:'average60'},at).ema;assert.equal(reversed.side,'no');
});
test('EMA observations and immutable original anchors survive archive restart without changing exit settings or requesting orders',async()=>{
 const c=setup(),factory=new IDBFactory(),storage={get:async()=>({matchdayPaperExitSettings:{enabled:false},matchdayLiveExitControl:{enabled:false}})},store=c.MatchdayFifteenHistory.archive(factory),engine=()=>c.MatchdayFifteenHistory.create({store,storage,now:()=>at,onExitCandidate:()=>assert.fail('research must not request exits')});
 const e=engine();await e.observe({rows:[{market:m,chart:chart(s=>102+.1*Math.sin(s/25))}]},{ok:false});const first=plain((await e.researchRecords())[0].first);assert.equal(first.research.motion.ema.version,'ema-strike-1');assert.equal(first.research.motion.ema.eligible,true);
 await store.update([m.id],rows=>{delete rows[0].first.research.motion.ema;for(const s of rows[0].motionResearch.samples)delete s.ema;return rows;});const legacy=plain((await e.researchRecords())[0].first);await store.close();
 let clock=at;const reopened=c.MatchdayFifteenHistory.archive(factory),second=c.MatchdayFifteenHistory.create({store:reopened,storage,now:()=>clock});await second.observe({rows:[{market:m,chart:chart(s=>102+.1*Math.sin(s/25))}]},{ok:false});let row=(await second.researchRecords())[0];assert.deepEqual(plain(row.first),legacy);assert.equal(row.motionResearch.samples.length,1);assert.equal(row.motionResearch.samples[0].ema,undefined);
 clock+=30000;const fresh=chart(s=>102+.1*Math.sin(s/25));fresh.receivedAt=clock;fresh.points=fresh.points.map(p=>[p[0]+30000,p[1]]);await second.observe({rows:[{market:{...m,quoteAt:clock},chart:fresh}]},{ok:false});row=(await second.researchRecords())[0];assert.deepEqual(plain(row.first),legacy);assert.equal(row.motionResearch.samples.length,2);assert.equal(row.motionResearch.samples[1].ema.version,'ema-strike-1');assert.equal(row.paperExits,undefined);await reopened.close();
});
test('EMA comparison separates stages/confidence/methods and rejects future, stale, unconfirmed or legacy samples',()=>{
 const c=setup(),plan=c.MatchdayFifteenResearch.EMA_PLAN;
 function record(i,values=[102,101]){const open=plan.futureOpenAtOrAfter+i*900000,close=open+900000,t=close-120000,ema={version:plan.version,planKey:c.MatchdayFifteenResearch.EMA_PLAN_KEY,sourceAt:t,values,distanceToStrike:values.map(v=>v-100),side:values.every(v=>v>100)?'yes':values.every(v=>v<100)?'no':null,warmupSeconds:1800,eligible:true};return {id:'KXBTC15M-R'+i+'-00',asset:'BTC',open,close,modelVersion:plan.modelVersion,anchors:{120:{at:t,sourceAt:t,quoteAt:t,seconds:120,horizon:120,yes:.95,value:102,strike:100,research:{method:'close',comparison:'greater_or_equal',digits:2,motion:{version:'motion-1',at:t,sourceAt:t,receivedAt:t,value:102,settlement:{method:'close'},ema}}}},outcome:{source:'Kalshi confirmed settlement',result:i%2?'no':'yes',nativeStatus:'settled',at:close+1000}};}
 const a=record(0),b=record(1,[98,99]),data={schema:1,kind:'matchday-fifteen-paper',exportedAt:b.close+2000,records:[a,b]},before=JSON.stringify(data),result=reviewEma(data),primary=result.stages.find(s=>s.stage===120);assert.equal(primary.all.markets,2);assert.equal(primary.groups.aligned.accuracy,1);assert.equal(primary.groups.opposed.accuracy,0);assert.equal(result.strata[0].confidenceBand,'95–100');assert.equal(result.readyForReview,false);assert.equal(result.productionChanged,false);assert.equal(result.automaticPromotion,false);assert.equal(JSON.stringify(data),before);
 for(const mutate of [r=>delete r.anchors[120].research.motion.ema,r=>r.anchors[120].research.motion.ema.sourceAt++,r=>r.anchors[120].quoteAt++,r=>r.anchors[120].research.motion.ema.eligible=false,r=>r.anchors[120].research.motion.ema.side='no',r=>delete r.outcome,r=>r.outcome.nativeStatus='active',r=>{r.open=plan.futureOpenAtOrAfter-900000;r.close=r.open+900000;}]){const changed=structuredClone(a);mutate(changed);assert.equal(reviewEma({...data,records:[changed]}).stages.find(s=>s.stage===120).all.markets,0);}
 assert.throws(()=>reviewEma({...data,records:[a,a]}),/Duplicate/);
 const enough=Array.from({length:100},(_,i)=>record(i*4,i%2?[98,99]:[102,101]));assert.equal(reviewEma({...data,exportedAt:enough.at(-1).close+2000,records:enough}).readyForReview,true);
 const clustered=Array.from({length:100},(_,i)=>({...structuredClone(a),id:'KXASSET'+i+'15M-R-00',asset:'ASSET'+i})),oneWindow=reviewEma({...data,records:clustered});assert.equal(oneWindow.coverage.windows,1);assert.equal(oneWindow.readyForReview,false);
});
