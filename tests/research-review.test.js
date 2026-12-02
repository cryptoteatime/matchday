import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {webcrypto} from 'node:crypto';
const source=n=>fs.readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
const candidate=JSON.parse(fs.readFileSync(new URL('../reports/fifteen-calibration-candidate-1.json',import.meta.url),'utf8'));
function fixtures(count){const start=Date.parse('2026-11-28T07:00:00Z');return Array.from({length:count},(_,i)=>{const open=start+i*1800000,close=open+900000;return {id:'KXBTC15M-TEST'+i,asset:'BTC',open,close,modelVersion:'asset-distance-2',anchors:Object.fromEntries([60,120,300].map(stage=>{const at=close-stage*1000;return [stage,{at,seconds:stage,yes:.99,sourceAt:at-1000,quoteAt:at,horizon:stage+1}];})),outcome:{at:close+1000,result:'yes',source:'Kalshi confirmed settlement',nativeStatus:'settled'}};});}
function harness(rows=fixtures(99)){
 const c=vm.createContext({crypto:webcrypto,TextEncoder,fetch:()=>assert.fail('research must not fetch')});for(const n of ['research-candidate.js','research-math.js','research-review.js'])vm.runInContext(source(n),c);
 let clock=Date.parse('2026-12-01T12:00:00Z'),reads=0,writes=0,compares=0,failWrite=false;const saved={matchdayLiveExitControl:{enabled:false},other:'preserved'},store={get:async()=>structuredClone(saved),set:async v=>{writes++;if(failWrite)throw Error('quota');Object.assign(saved,structuredClone(v));}},math={...c.MatchdayResearchMath,checkCandidate:(...a)=>{compares++;return c.MatchdayResearchMath.checkCandidate(...a);}};
 const make=(options={})=>c.MatchdayResearchReview.create({storage:store,candidate,records:async()=>{reads++;return structuredClone(rows);},now:()=>clock,math,...options});
 return {c,saved,store,make,advance:n=>clock+=n,set rows(v){rows=v;},set failWrite(v){failWrite=v;},get reads(){return reads;},get writes(){return writes;},get compares(){return compares;}};
}
test('automatic comparison waits for independent coverage, runs once even on a losing candidate and survives restart',async()=>{
 const h=harness(),engine=h.make();let s=await engine.check();assert.equal(s.status,'collecting');assert.equal(s.counts.windows,99);assert.equal(h.compares,0);
 h.rows=fixtures(100);s=await engine.check();assert.equal(s.status,'ready');assert.equal(s.result.eligibleForFurtherReview,false);assert.equal(s.result.checks.brier,false);assert.equal(h.compares,1);assert.equal(s.automaticPromotion,false);assert.equal(s.productionChanged,false);assert.match(s.cohortSha256,/^[a-f0-9]{64}$/);const frozen=JSON.stringify(s),reads=h.reads;
 await engine.check();const restarted=h.make({records:async()=>assert.fail('completed report must not rescan')});assert.equal(JSON.stringify(await restarted.check()),frozen);assert.equal(h.reads,reads);assert.equal(h.compares,1);assert.deepEqual(h.saved.matchdayLiveExitControl,{enabled:false});assert.equal(h.saved.other,'preserved');
});
test('candidate configuration is exactly frozen; changing it cannot overwrite a completed review',async()=>{
 const h=harness(fixtures(100));assert.equal(JSON.stringify(h.c.MatchdayResearchCandidate),JSON.stringify(candidate));await h.make().check();const saved=JSON.stringify(h.saved.matchdayFifteenReviews);const changed=structuredClone(candidate);changed.futureRequirements.windows=101;const result=await h.make({candidate:changed}).check();assert.equal(result.status,'error');assert.match(result.message,/configuration changed/);assert.equal(JSON.stringify(h.saved.matchdayFifteenReviews),saved);
});
test('concurrent result notifications coalesce; failed persistence remains retryable without touching source records',async()=>{
 const rows=fixtures(100),before=JSON.stringify(rows),h=harness(rows);let release,started;const waiting=new Promise(r=>started=r),engine=h.make({records:()=>{started();return new Promise(r=>release=r);}}),a=engine.check(),b=engine.check();await waiting;release(structuredClone(rows));await Promise.all([a,b]);assert.equal(h.compares,1);assert.equal(JSON.stringify(rows),before);
 const retry=harness(rows),e=retry.make();retry.failWrite=true;assert.equal((await e.check()).status,'error');assert.equal(retry.saved.matchdayFifteenReviews,undefined);retry.failWrite=false;assert.equal((await e.check()).status,'ready');
});
test('pending, old, duplicated and missing-stage observations cannot manufacture readiness',async()=>{
 const rows=fixtures(100);delete rows[0].outcome;delete rows[1].anchors[120];rows[2].open=candidate.futureOpenAtOrAfter-900000;rows[2].close=candidate.futureOpenAtOrAfter;const h=harness(rows),s=await h.make().check();assert.equal(s.status,'collecting');assert.ok(s.counts.windows<100);assert.equal(h.compares,0);
 h.rows=[...fixtures(100),fixtures(1)[0]];const error=await h.make().check();assert.equal(error.status,'error');assert.match(error.message,/Duplicate/);
});

test('a later export reproduces the sealed cohort and changed or missing inputs are rejected',async()=>{
 const {readAutomaticComparison}=await import('../scripts/read-automatic-comparison.js'),rows=fixtures(100),h=harness(rows),state=await h.make().check(),data={schema:1,kind:'matchday-fifteen-paper',exportedAt:Date.parse('2026-12-02T12:00:00Z'),summary:{comparison:state},records:[...rows,...fixtures(101).slice(100)]};data.records[100].outcome.at=data.exportedAt-1000;
 const review=readAutomaticComparison(data,candidate);assert.equal(review.status,'ready');assert.match(review.markdown,/Live weights unchanged/);assert.match(review.markdown,/Keep this candidate offline/);data.records[0].anchors[120].yes=.8;assert.throws(()=>readAutomaticComparison(data,candidate),/cohort is missing or changed/);
});

test('sealed replay accepts only floating-point noise and retains exact counts, decisions and structure',async()=>{
 const {readAutomaticComparison}=await import('../scripts/read-automatic-comparison.js'),rows=fixtures(100),h=harness(rows),state=await h.make().check();
 const original={schema:1,kind:'matchday-fifteen-paper',exportedAt:Date.parse('2026-12-02T12:00:00Z'),summary:{comparison:state},records:rows};
 const noisy=structuredClone(original);noisy.summary.comparison.result.stages[2].current.brier+=Number.EPSILON;
 assert.equal(readAutomaticComparison(noisy,candidate).status,'ready');
 for(const mutate of [
  s=>s.result.stages[2].current.brier+=1e-10,
  s=>s.result.stages[2].current.markets+=1,
  s=>s.counts.markets+=Number.EPSILON*1000,
  s=>s.result.checks.brier=!s.result.checks.brier,
  s=>delete s.result.stages[2].paired,
  s=>s.result.stages[2].current.brier=null
 ]){const changed=structuredClone(original);mutate(changed.summary.comparison);assert.throws(()=>readAutomaticComparison(changed,candidate),/does not match replay/);}
});

function evidenceStore(){const saved=new Map();let fail=false;return {saved,set fail(v){fail=v;},get:async key=>structuredClone(saved.get(key)),put:async v=>{if(fail)throw Error('evidence write failed');const old=saved.get(v.key);if(old)assert.deepEqual(v,old);saved.set(v.key,structuredClone(v));}};}
test('comparison inputs persist before ready metadata and replay after source retention loss without rescanning',async()=>{
 const {readAutomaticComparison}=await import('../scripts/read-automatic-comparison.js'),h=harness(fixtures(100)),evidence=evidenceStore(),e=h.make({evidence});evidence.fail=true;assert.equal((await e.check()).status,'error');assert.equal(h.saved.matchdayFifteenReviews,undefined);evidence.fail=false;const state=await e.check();assert.equal(state.status,'ready');assert.equal(evidence.saved.size,1);const before=JSON.stringify(h.saved);
 const restarted=h.make({evidence,records:async()=>assert.fail('sealed comparison must not rescan records')});assert.equal((await restarted.check()).cohortSha256,state.cohortSha256);const exported=await restarted.status({includeEvidence:true});assert.equal(exported.cohortRecords.length,100);assert.equal((await restarted.status()).cohortRecords,undefined);assert.equal(JSON.stringify(h.saved),before);
 const data={schema:1,kind:'matchday-fifteen-paper',exportedAt:Date.parse('2026-12-02T12:00:00Z'),summary:{comparison:exported},records:[]};assert.equal(readAutomaticComparison(data,candidate).status,'ready');data.records=fixtures(1);assert.equal(readAutomaticComparison(data,candidate).status,'ready');data.records[0].anchors[120].yes=.8;assert.throws(()=>readAutomaticComparison(data,candidate),/Retained comparison source changed/);data.records=[];data.summary.comparison.cohortRecords[0].anchors[120].yes=.8;assert.throws(()=>readAutomaticComparison(data,candidate),/cohort is missing or changed/);
});
test('old comparison evidence is recovered only from exact original inputs, without changing state or source forecasts',async()=>{
 const rows=fixtures(100),h=harness(rows),state=await h.make().check(),before=JSON.stringify(h.saved),evidence=evidenceStore();h.rows=[];const e=h.make({evidence});assert.equal((await e.check()).status,'error');assert.equal(evidence.saved.size,0);assert.equal(JSON.stringify(h.saved),before);
 const old={schema:1,kind:'matchday-fifteen-paper',exportedAt:state.completedAt,summary:{comparison:state},records:structuredClone(rows)};old.records[0].anchors[120].yes=.8;await assert.rejects(e.restore(old),/changed/);assert.equal(evidence.saved.size,0);old.records=rows;const recovered=await e.restore(old);assert.equal(recovered.cohortSha256,state.cohortSha256);assert.equal(recovered.records,100);assert.equal((await e.status({includeEvidence:true})).cohortRecords.length,100);assert.equal(JSON.stringify(h.saved),before);
 const proof=evidence.saved.values().next().value;proof.records[0].outcome.result='no';const restart=h.make({evidence});assert.equal((await restart.check()).status,'error');assert.equal(JSON.stringify(h.saved),before);
});

test('metadata failure after sealing remains retryable when time advances without overwriting earlier proof',async()=>{
 const h=harness(fixtures(100)),evidence=evidenceStore(),e=h.make({evidence});h.failWrite=true;assert.equal((await e.check()).status,'error');assert.equal(evidence.saved.size,1);const original=JSON.stringify([...evidence.saved]);h.advance(60000);h.failWrite=false;assert.equal((await e.check()).status,'ready');assert.equal(evidence.saved.size,2);assert.equal(JSON.stringify([...evidence.saved].slice(0,1)),original);assert.equal((await e.status({includeEvidence:true})).cohortRecords.length,100);
});
