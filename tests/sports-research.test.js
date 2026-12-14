import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {reviewSports} from '../scripts/review-sports-comparisons.js';
const source=n=>fs.readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
function modules(){const c=vm.createContext({crypto:webcrypto,TextEncoder,fetch:()=>assert.fail('research must not fetch')});for(const n of ['prediction-log.js','sports-research-plan.js','sports-research.js'])vm.runInContext(source(n),c);return c;}
const c=modules(),math=c.MatchdaySportsResearch,plan=JSON.parse(JSON.stringify(c.MatchdaySportsResearchPlan));
const base=Date.parse('2026-12-01T15:00Z'),clock=Date.parse('2027-06-01T00:00Z');
function fixture(p,i=0){const start=base+i*86400000,at=start+(p.sport==='tennis'?10:p.sport==='soccer'?60:45)*60000,scope=p.sport==='tennis'?'completed-match':'regulation';return {game:{id:p.sport+'-'+i,sport:p.sport,start:new Date(start).toISOString()},snapshots:[{at:start+60000,modelVersion:p.modelVersion,forecast:{scope},inputs:{receivedAt:start+59000}},{at,modelVersion:p.modelVersion,forecast:{scope,first:p.sport==='tennis'?.9:undefined,format:'three',total:p.sport==='tennis'?undefined:5,baselineTotal:p.sport==='hockey'?6:undefined,probabilities:p.sport==='soccer'?{home:.9,draw:.06,away:.04}:undefined},inputs:{receivedAt:at-1000,total:3,elapsedMinutes:p.sport==='soccer'?60:45,remainingSeconds:p.sport==='soccer'?1800:900,forecastEnd:p.sport==='soccer'?90:60,board:{sets:[0,0],games:[2,2]}}}],outcome:{state:'verified',scope,source:'Kalshi',at:at+3600000,total:p.sport==='tennis'?undefined:4,winner:p.sport==='tennis'?0:p.sport==='soccer'?'home':undefined}};}
const fixtures=p=>Array.from({length:p.minimumMatches},(_,i)=>fixture(p,i));
function harness(rows=plan.protocols.flatMap(fixtures)){
 let reads=0,writes=0,fail=false;const saved={unrelated:'preserved',matchdayLiveExitControl:{enabled:false}},storage={get:async()=>structuredClone(saved),set:async v=>{writes++;if(fail)throw Error('quota');Object.assign(saved,structuredClone(v));}};
 const make=(options={})=>math.create({storage,records:async()=>{reads++;return structuredClone(rows);},now:()=>clock,...options});
 return {saved,storage,make,set rows(v){rows=v;},get reads(){return reads;},get writes(){return writes;},set fail(v){fail=v;}};
}
test('sports protocols are separately frozen and compare one first anchor per game',async()=>{
 const tennis=plan.protocols[0],r=fixture(tennis),at=r.snapshots[1].at;
 r.snapshots.push({...r.snapshots[1],at:at+1000,forecast:{...r.snapshots[1].forecast,first:.99}});
 const {rows}=math.extract([r],tennis,{exportedAt:clock});assert.equal(rows.length,1);assert.equal(rows[0].current.probabilities[0],.9);
 const score=math.score(rows,tennis).stages[0];assert.ok(Math.abs(score.current.brier-.01)<1e-12);assert.ok(score.alternate.brier>score.current.brier);
 assert.equal(plan.protocols.length,5);assert.notEqual(plan.protocols[3].sport,plan.protocols[4].sport);assert.ok(plan.protocols[3].minimumWeeks>=3);
});
test('independent sample gates seal once even when alternate loses; restart cannot rescore',async()=>{
 const h=harness();const before=await h.make().status();assert.equal(before.protocols.tennis.status,'collecting');
 let s=await h.make().check();for(const p of plan.protocols){const a=s.protocols[p.sport];assert.equal(a.status,'ready');assert.equal(a.counts.matches,p.minimumMatches);assert.match(a.cohortSha256,/^[0-9a-f]{64}$/);assert.equal(a.automaticPromotion,false);}
 assert.ok(s.protocols.tennis.result.stages[0].differences.brier.alternateMinusCurrent>0);
 const frozen=JSON.stringify(s),reads=h.reads;assert.equal(JSON.stringify(await h.make({records:()=>assert.fail('ready cohorts must not rescan')}).check()),frozen);assert.equal(h.reads,reads);assert.equal(h.saved.unrelated,'preserved');assert.deepEqual(h.saved.matchdayLiveExitControl,{enabled:false});
});
test('each sport waits for match and independent date/week coverage, not successful scores',async()=>{
 const h=harness(plan.protocols.flatMap(p=>fixtures(p).slice(0,p.minimumMatches-1)));let s=await h.make().check();assert.ok(Object.values(s.protocols).every(p=>p.status==='collecting'));
 const nfl=plan.protocols.find(p=>p.sport==='nfl'),sameDay=fixtures(nfl).map((r,i)=>{const one=fixture(nfl,0);one.game.id+='-same'+i;return one;});h.rows=[...fixtures(plan.protocols[0]),...sameDay];s=await h.make().check();assert.equal(s.protocols.tennis.status,'ready');assert.equal(s.protocols.nfl.status,'collecting');assert.equal(s.protocols.nfl.counts.matches,30);assert.equal(s.protocols.nfl.counts.weeks,1);
});
test('old/pending/excluded/future/stale/mismatched results and missing baselines cannot count',()=>{
 const p=plan.protocols.find(p=>p.sport==='hockey');
 const patches=[r=>delete r.outcome,r=>r.outcome.state='excluded',r=>r.outcome.at=clock+1,r=>r.outcome.scope='overtime',r=>r.outcome.source='Unknown',r=>r.game.start=new Date(plan.futureStartAtOrAfter-1).toISOString(),r=>r.snapshots[0].at=plan.futureStartAtOrAfter-1,r=>r.snapshots[1].inputs.receivedAt-=65000,r=>delete r.snapshots[1].forecast.baselineTotal,r=>r.snapshots[1].modelVersion='pace-1'];
 for(const patch of patches){const r=fixture(p);patch(r);assert.equal(math.extract([r],p,{exportedAt:clock,futureStartAtOrAfter:plan.futureStartAtOrAfter}).rows.length,0);}
 const r=fixture(p);delete r.snapshots[1].forecast.baselineTotal;r.snapshots.push({...r.snapshots[1],at:r.snapshots[1].at+1000,forecast:{...r.snapshots[1].forecast,baselineTotal:5}});assert.equal(math.extract([r],p,{exportedAt:clock}).rows.length,0,'invalid first anchor is not replaced by later data');
 assert.throws(()=>math.extract([fixture(p),fixture(p)],p,{exportedAt:clock}),/Duplicate/);
});
test('writes retry, concurrent calls coalesce, and configuration drift cannot replace completed reports',async()=>{
 const rows=plan.protocols.flatMap(fixtures),before=JSON.stringify(rows),h=harness(rows),engine=h.make();h.fail=true;assert.equal((await engine.check()).status,'error');assert.equal(h.saved.matchdaySportsReviews,undefined);h.fail=false;assert.equal((await engine.check()).protocols.tennis.status,'ready');assert.equal(JSON.stringify(rows),before);
 const frozen=JSON.stringify(h.saved.matchdaySportsReviews),changed=structuredClone(plan);changed.protocols[0].temperature=1.3;const bad=await h.make({plan:changed}).check();assert.equal(bad.status,'error');assert.match(bad.error,/configuration changed/);assert.equal(JSON.stringify(h.saved.matchdaySportsReviews),frozen);
 const co=harness(rows);let release,started;const pending=new Promise(r=>started=r),e=co.make({records:()=>{started();return new Promise(r=>release=r);}}),a=e.check(),b=e.check();await pending;release(structuredClone(rows));await Promise.all([a,b]);assert.equal(co.writes,1);
});
test('browser reports replay in CLI, survive archive retention, and reject changed evidence/results',async()=>{
 const rows=plan.protocols.flatMap(fixtures),h=harness(rows),state=await h.make().check(),data={schema:1,exportedAt:clock+1000,records:rows,sportsComparisons:JSON.parse(JSON.stringify(state))};
 assert.ok((await reviewSports(data)).reports.every(r=>r.status==='ready'));
 const retained=structuredClone(data);retained.records=[];assert.ok((await reviewSports(retained)).reports.every(r=>r.status==='ready'),'sealed evidence survives normal archive expiry');
 data.records[0].snapshots[1].forecast.first=.7;await assert.rejects(reviewSports(data),/Retained sports source changed/);
 const altered=structuredClone(retained);altered.sportsComparisons.protocols.tennis.result.stages[0].current.brier=.6;await assert.rejects(reviewSports(altered),/scores do not match/);
 altered.sportsComparisons.protocols.tennis.cohort[0].current.probabilities[0]=.8;await assert.rejects(reviewSports(altered),/cohort changed/);
});
test('local comparison checks reuse throttle without fetching or changing source forecasts',async()=>{
 const h=harness([fixture(plan.protocols[0])]),e=h.make();await e.check();const reads=h.reads;await e.check();assert.equal(h.reads,reads);await e.check({force:true});assert.equal(h.reads,reads+1);
});
test('frozen plan matches the review file and cohort selection is bounded and outcome-blind',()=>{
 assert.deepEqual(plan,JSON.parse(fs.readFileSync(new URL('../reports/sports-comparison-plan-1.json',import.meta.url),'utf8')));
 const p=plan.protocols[0],rows=[];for(let i=0;i<1000;i++){const r=fixture(p,0);r.game.id+='-burst'+i;rows.push(r);}rows.push(fixture(p,1),fixture(p,2));const extracted=math.extract(rows,p,{exportedAt:clock}).rows;
 const selected=math.cohort(extracted,p);assert.equal(selected.length,p.minimumMatches);assert.equal(math.coverage(selected,p).enough,true);
 const ids=selected.map(r=>r.id);for(const r of extracted)r.outcome.winner=1-r.outcome.winner;assert.deepEqual(math.cohort(extracted,p).map(r=>r.id),ids);
});

test('incremental result notifications read only changed IDs and reproduce a full prospective replay after restart',async()=>{
 const p=plan.protocols[0],all=fixtures(p),h=harness();let now=clock,reads=[];
 const records=async ids=>{reads.push(ids&&[...ids]);return structuredClone(ids?all.filter(r=>ids.includes(r.game.id)):all.slice(0,99));};
 const engine=h.make({records,now:()=>now});assert.equal((await engine.check()).protocols.tennis.counts.matches,99);assert.equal(reads.length,1);
 await engine.check({changedIds:[all[99].game.id]});assert.equal(reads.length,1,'throttled IDs stay queued');now+=600001;const s=await engine.retryDue();assert.equal(s.protocols.tennis.status,'ready');assert.deepEqual(reads,[undefined,[all[99].game.id]]);
 const writes=h.writes;now+=600001;await engine.retryDue();assert.equal(h.writes,writes,'unchanged retries do not rewrite reports');assert.equal(reads.length,2,'unchanged retries reuse the in-memory index');
 const full=harness(all),expected=await full.make().check();assert.equal(s.protocols.tennis.cohortSha256,expected.protocols.tennis.cohortSha256);assert.deepEqual(JSON.parse(JSON.stringify(s.protocols.tennis.result)),JSON.parse(JSON.stringify(expected.protocols.tennis.result)));
 const restarted=await h.make({records:async()=>structuredClone(all)}).check();assert.equal(restarted.protocols.tennis.cohortSha256,s.protocols.tennis.cohortSha256);
});

test('sports replay tolerates only arithmetic roundoff and adds offline confidence bands without changing frozen plans',async()=>{
 const rows=plan.protocols.flatMap(fixtures),h=harness(rows),state=await h.make().check(),original={schema:1,exportedAt:clock+1000,records:rows,sportsComparisons:JSON.parse(JSON.stringify(state))};
 const noisy=structuredClone(original);noisy.sportsComparisons.protocols.soccer.result.stages[2].current.logLoss+=Number.EPSILON;
 const r=await reviewSports(noisy),soccer=r.reports.find(r=>r.sport==='soccer');assert.equal(soccer.status,'ready');assert.ok(soccer.calibration.some(s=>s.groups.some(g=>g.bands.some(b=>b.matches>0))));assert.equal(r.productionChanged,false);assert.equal(r.automaticPromotion,false);
 for(const mutate of [s=>s.counts.matches++,s=>s.result.stages[0].current.matches++,s=>s.result.stages[0].current.brier+=.001,s=>s.fingerprint='changed',s=>s.cohortSha256='changed',s=>s.result.productionChanged=true]){const changed=structuredClone(original);mutate(changed.sportsComparisons.protocols.soccer);await assert.rejects(reviewSports(changed));}
});
