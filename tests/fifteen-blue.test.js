import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {IDBFactory,IDBObjectStore} from 'fake-indexeddb';
const source=n=>fs.readFileSync(new URL('../src/'+n,import.meta.url),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
function harness(side='yes'){
 const c=vm.createContext({fetch:()=>assert.fail('recording must not fetch')});for(const n of ['fifteen.js','fifteen-indicators.js','fifteen-view.js','fifteen-history.js'])vm.runInContext(source(n),c);
 const idb=new IDBFactory(),store=c.MatchdayFifteenHistory.archive(idb),close=Date.parse('2026-12-02T19:15:00Z');let clock=close-180000,ask=.94,value=side==='yes'?110:90;
 const market=()=>({id:'KXBTC15M-BLUE-00',event:'KXBTC15M-BLUE',asset:'BTC',open:close-900000,close,quoteAt:clock,method:'average60',comparison:'greater_or_equal',digits:2,strike:100,yesAsk:side==='yes'?ask:1-ask+.01,noAsk:side==='no'?ask:1-ask+.01,yesBid:.9,noBid:.9});
 const board=()=>{const m=market();return {rows:[{market:m,chart:{event:m.event,method:m.method,receivedAt:clock,points:Array.from({length:1801},(_,i)=>[clock-(1800-i)*1000,value+.1*Math.sin((i-1800)/25)])}}],checkedAt:clock};};
 const view=c.MatchdayFifteenView.createState(),engine=()=>c.MatchdayFifteenHistory.create({store,now:()=>clock});
 return {c,idb,store,close,market,board,view,engine,get clock(){return clock;},set clock(v){clock=v;},set ask(v){ask=v;},set value(v){value=v;},capture(){const b=view.prepare(board(),clock),r=b.rows[0];return c.MatchdayFifteenView.blueObservation(r,clock);}};
}
test('first blue and first final-two-minute blue preserve exact prices, sides and times through restarts and confirmed settlement',async()=>{
 for(const side of ['yes','no']){const h=harness(side);let e=h.engine();await e.observe(h.board());const original=plain((await e.researchRecords())[0]);assert.equal(h.capture(),null);h.clock+=3000;const first=plain(h.capture());assert.ok(first);assert.equal(first.mode,'ready');assert.equal(first.side,side);assert.equal(first.market[side+'Ask'],.94);
  const keys=await e.recordBlue([{...first,stage:'first'}]);assert.equal(keys.length,1);let raw=plain((await e.report(true)).records[0]);assert.deepEqual(raw.first,original.first);const frozen=structuredClone(raw.blueObservations[0].first);assert.equal(frozen.at,first.at);assert.equal(frozen.seconds,177);assert.equal(frozen.ask,.94);
  // Current price can catch up: retain a separate late Tracking observation, not a new first entry.
  h.clock=h.close-120000;h.ask=1;const late=plain(h.capture());assert.equal(late.mode,'tracking');await e.recordBlue([{...late,stage:'first'},{...late,stage:'final2m'}]);raw=plain((await e.report(true)).records[0]);assert.deepEqual(raw.blueObservations[0].first,frozen);assert.equal(raw.blueObservations[0].final2m.ask,1);assert.equal(raw.blueObservations[0].final2m.seconds,120);
  h.clock+=1000;h.ask=.98;await e.recordBlue([{...plain(h.capture()),stage:'first'},{...plain(h.capture()),stage:'final2m'}]);raw=plain((await e.report(true)).records[0]);assert.deepEqual(raw.blueObservations[0].first,frozen);assert.equal(raw.blueObservations[0].final2m.ask,1);
  const compact=plain(await h.store.researchRecords());assert.deepEqual(compact[0].blueObservations,raw.blueObservations);assert.equal((await e.report()).blueResults[0].winRate,null);await h.store.close();const next=h.c.MatchdayFifteenHistory.archive(h.idb);e=h.c.MatchdayFifteenHistory.create({store:next,now:()=>h.clock});assert.deepEqual(plain((await e.report(true)).records[0].blueObservations),raw.blueObservations);
  h.clock=h.close+120000;await e.resolve(async ticker=>({ticker,status:'closed',result:side,at:h.clock}));assert.equal((await e.report()).blueResults[0].settled,0);h.clock+=300000;await e.resolve(async ticker=>({ticker,status:'settled',result:side,at:h.clock}));const result=plain((await e.report()).blueResults);assert.equal(result.length,2);assert.ok(result.every(r=>r.settled===1&&r.wins===1&&r.losses===0&&r.winRate===1&&r.pending===0));assert.equal(result.find(r=>r.stage==='final2m').tracking,1);await next.close();
 }
});
test('unconfirmed, stale, hidden, unavailable, foreign-version and wrong-stage observations cannot manufacture blue records',async()=>{
 const h=harness(),e=h.engine();assert.equal(h.capture(),null);h.clock+=3000;const good=plain(h.capture());
 for(const change of [r=>r.ready=false,r=>r.signal.count=1,r=>r.signal.blueCount=0,r=>r.market.quoteAt=r.at-12001,r=>r.model.at=r.at+1,r=>r.model.version='wrong',r=>r.hidden=true,r=>r.retained=true,r=>r.market.available=false,r=>r.side='no',r=>r.stage='final2m',r=>r.at=h.clock+1,r=>r.market.asset='ETH']){const r={...structuredClone(good),stage:'first'};change(r);assert.equal((await e.recordBlue([r])).length,0);}
 assert.equal((await e.researchRecords()).length,0);await h.store.close();
});
test('failed atomic blue writes retry original observations without losing first forecasts or inventing earlier history',async()=>{
 const h=harness(),e=h.engine();await e.observe(h.board());h.capture();h.clock+=3000;const sample={...plain(h.capture()),stage:'first'},before=plain(await e.researchRecords()),put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const q=put.apply(this,args);if(this.name==='rounds')this.transaction.abort();return q;};try{await assert.rejects(e.recordBlue([sample]));}finally{IDBObjectStore.prototype.put=put;}
 assert.deepEqual(plain(await e.researchRecords()),before);h.clock+=30000;await e.recordBlue([sample]);const rows=plain(await e.researchRecords());assert.equal(rows[0].blueObservations[0].first.at,sample.at);assert.deepEqual(rows[0].first,before[0].first);await h.store.close();
});
test('blue rates count losses and only proven outcomes, separate model/stage cohorts, and never infer signals from old forecasts',async()=>{
 const {reviewBlue}=await import('../scripts/review-blue.js'),h=harness(),e=h.engine();h.capture();h.clock+=3000;const sample=plain(h.capture());await e.recordBlue([{...sample,stage:'first'}]);const r=plain((await e.report(true)).records[0]);h.clock=h.close+5000;
 const outcome={at:h.clock,source:'Kalshi confirmed settlement',nativeStatus:'settled',result:'no'},data={schema:1,kind:'matchday-fifteen-paper',exportedAt:h.clock,records:[{...r,outcome}]};let result=reviewBlue(data).cohorts[0];assert.equal(result.wins,0);assert.equal(result.losses,1);assert.equal(result.winRate,0);assert.equal(result.meanAsk,.94);const distinct=structuredClone(data);distinct.records[0].blueObservations.push({...structuredClone(r.blueObservations[0]),modelVersion:'asset-distance-2-custom-1_1.25'});assert.equal(reviewBlue(distinct).cohorts.length,2);assert.ok(reviewBlue(distinct).cohorts.every(c=>c.recorded===1));
 for(const invalid of [{...outcome,nativeStatus:'closed'},{...outcome,source:'unconfirmed'},{...outcome,at:h.clock+1},{...outcome,nativeStatus:'finalized',settledAt:null}]){data.records[0].outcome=invalid;assert.equal(reviewBlue(data).cohorts[0].winRate,null);}
 data.records=[{...r,outcome,blueObservations:undefined,first:{yes:.999},anchors:{120:{yes:.999}}}];assert.equal(reviewBlue(data).cohorts.length,0);assert.equal(reviewBlue(data).productionChanged,false);await h.store.close();
});

test('offline blue price strata retain raw 100-cent tracking evidence without counting it as a below-100 opportunity',async()=>{
 const {reviewBlue}=await import('../scripts/review-blue.js'),h=harness(),e=h.engine();h.capture();h.clock+=3000;const b=plain(h.capture());await e.recordBlue([{...b,stage:'first'}]);const r=plain((await e.report(true)).records[0]),cohort=r.blueObservations[0],at=h.close-60000;cohort.final2m={...cohort.first,at,sourceAt:at,quoteAt:at,seconds:60,ask:1,mode:'tracking'};r.outcome={at:h.close+1000,source:'Kalshi confirmed settlement',nativeStatus:'settled',result:'yes'};const data={schema:1,kind:'matchday-fifteen-paper',exportedAt:h.close+2000,records:[r]},before=JSON.stringify(data),review=reviewBlue(data);assert.equal(review.cohorts.length,2);assert.equal(review.below100Cohorts.length,1);assert.equal(review.below100Cohorts[0].stage,'first');assert.equal(review.at100Cohorts.length,1);assert.equal(review.at100Cohorts[0].meanAsk,1);assert.equal(review.at100Cohorts[0].stage,'final2m');assert.equal(JSON.stringify(data),before);await h.store.close();
});

test('only committed new first blues notify the automatic review, and callback failures never block collection',async()=>{
 const h=harness(),calls=[],e=h.c.MatchdayFifteenHistory.create({store:h.store,now:()=>h.clock,onBlueUpdated:async ids=>{calls.push(plain(ids));assert.equal((await h.store.blueRecords(ids)).length,1);throw Error('review unavailable');}});h.capture();h.clock+=3000;const first={...plain(h.capture()),stage:'first'},put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(...args){if(this.name==='blue-first')throw Error('write failure');return put.apply(this,args);};try{await assert.rejects(e.recordBlue([first]),/write failure/);}finally{IDBObjectStore.prototype.put=put;}await new Promise(setImmediate);assert.equal(calls.length,0);
 await e.recordBlue([first]);await new Promise(setImmediate);assert.equal(calls.length,1);await e.recordBlue([first]);h.clock=h.close-60000;await e.recordBlue([{...plain(h.capture()),stage:'final2m'}]);await new Promise(setImmediate);assert.equal(calls.length,1);assert.deepEqual(calls[0],[first.market.id]);assert.equal((await e.researchRecords())[0].blueObservations[0].first.at,first.at);await h.store.close();
});
