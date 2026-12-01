import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {adjusted,timeTemperature,develop,reviewFuture,reviewHistoricalFamily,validateCandidate,digest} from '../scripts/lib/time-calibration.js';

const start=Date.parse('2026-11-28T12:00:00Z'),stages=[600,300,120,60,30];
function record(index,{p=.99,y='yes',asset='BTC'}={}){
 const open=start+index*900000,close=open+900000;
 return {id:`KX${asset}15M-TEST${index}`,asset,open,close,modelVersion:'asset-distance-2',anchors:Object.fromEntries(stages.map(stage=>{const at=close-stage*1000;return [stage,{at,seconds:stage,yes:p,sourceAt:at-1000,quoteAt:at-500,horizon:stage+1,yesBid:.8,yesAsk:.9}];})),outcome:{at:close+1000,result:y,source:'Kalshi confirmed settlement',nativeStatus:'settled'}};
}
function fixture(){
 const records=Array.from({length:8},(_,i)=>record(i,{y:i%2?'no':'yes'})),data={schema:1,kind:'matchday-fifteen-paper',records,exportedAt:records.at(-1).close+5000},plan={schema:1,experiment:'time-test',mode:'offline-only',modelVersion:'asset-distance-2',automaticPromotion:false,sourceSha256:digest(data),sourceExportedAt:data.exportedAt,createdAt:data.exportedAt+1000,developmentCloseAtOrBefore:records[3].close,validationOpenAtOrAfter:records[3].close,stages,fitStages:[600,300,120],primaryStage:600,temperatureGrid:[1,1.15,1.35,1.6,2],fadeAtSeconds:60,fullAtSeconds:600,minimumDevelopment:{marketsPerStage:2,windowsPerStage:2},minimumDiagnostic:{marketsPerStage:2,windowsPerStage:2},futureOpenAtOrAfter:records.at(-1).close+900000,futureRequirements:{windows:2,hourBlocks:2,newYorkCalendarDays:2,original85Markets:2,original85Windows:2}};
 return {data,plan};
}
const fit=(data,plan)=>develop(data,plan,{sourceSha256:plan.sourceSha256,frozenAt:plan.createdAt});

test('time taper is continuous, symmetric and direction-preserving with exact identity in the last minute',()=>{
 for(const p of [.005,.2,.5,.8,.995])for(const strength of [1,1.15,1.35,1.6,2])for(const seconds of [0,30,60,61,120,300,600,900]){
  const q=adjusted(p,seconds,strength);assert.ok(Math.abs(q+adjusted(1-p,seconds,strength)-1)<1e-12);assert.ok(Math.abs(q-.5)<=Math.abs(p-.5)+1e-12);assert.equal(q>=.5,p>=.5);
  if(seconds<=60||strength===1)assert.equal(q,p);
 }
 assert.equal(timeTemperature(600,2),2);assert.equal(timeTemperature(300,2),1+240/540);
 for(const at of [60,600])assert.ok(Math.abs(adjusted(.95,at-1e-6,2)-adjusted(.95,at+1e-6,2))<1e-8);
 assert.throws(()=>timeTemperature(-1,2));assert.throws(()=>adjusted(1,600,2));assert.throws(()=>timeTemperature(120,.9));
});

test('fit uses older whole windows only, includes identity, and never selects using later outcomes or quotes',()=>{
 const {data,plan}=fixture(),before=JSON.stringify(data),a=fit(data,plan);assert.equal(a.candidate.strength,2);assert.equal(JSON.stringify(data),before);
 assert.equal(a.report.development[0].baseline.markets,4);assert.equal(a.report.retrospectiveDiagnostic.stages[0].baseline.markets,4);
 const later=structuredClone(data);for(const r of later.records.slice(4))r.outcome.result='yes';for(const r of later.records)for(const s of Object.values(r.anchors)){s.yesBid=0;s.yesAsk=.01;}
 const b=fit(later,{...plan,sourceSha256:digest(later)});assert.equal(b.candidate.strength,a.candidate.strength);assert.deepEqual(b.report.selection,a.report.selection);
 assert.ok(a.report.retrospectiveDiagnostic.reusedHistory);assert.equal(a.report.retrospectiveDiagnostic.prospective,false);assert.equal(a.candidate.automaticPromotion,false);assert.equal(a.candidate.productionChanged,false);
 const confident=structuredClone(data);for(const r of confident.records.slice(0,4))r.outcome.result='yes';assert.equal(fit(confident,{...plan,sourceSha256:digest(confident)}).candidate.strength,1);
 const ties=structuredClone(data);for(const r of ties.records)for(const s of Object.values(r.anchors))s.yes=.5;assert.equal(fit(ties,{...plan,sourceSha256:digest(ties)}).candidate.strength,1);
});

test('source identity, minimum coverage, future cutoffs and frozen plan drift fail closed',()=>{
 const {data,plan}=fixture();assert.throws(()=>develop(data,plan,{sourceSha256:'bad',frozenAt:plan.createdAt}),/source changed/);
 assert.throws(()=>develop(data,plan,{sourceSha256:plan.sourceSha256,frozenAt:plan.futureOpenAtOrAfter}),/before future/);
 assert.throws(()=>fit(data,{...plan,validationOpenAtOrAfter:plan.validationOpenAtOrAfter-1}),/temporal boundary/);
 assert.throws(()=>fit(data,{...plan,minimumDevelopment:{marketsPerStage:100,windowsPerStage:100}}),/coverage/);
 const {candidate}=fit(data,plan);assert.doesNotThrow(()=>validateCandidate(candidate));
 for(const mutate of [c=>c.strength=1.6,c=>c.plan.futureRequirements.windows=1,c=>c.futureOpenAtOrAfter-=900000,c=>c.automaticPromotion=true]){const changed=structuredClone(candidate);mutate(changed);assert.throws(()=>reviewFuture(data,changed),/candidate/);}
});

test('future review excludes old, pending and invalid-source forecasts and counts correlated assets as one window',()=>{
 const {data,plan}=fixture(),{candidate}=fit(data,plan),index=(plan.futureOpenAtOrAfter-start)/900000;
 const first=record(index),same=record(index,{asset:'ETH'}),pending=record(index+1),stale=record(index+2),futureSource=record(index+3),invalidOutcome=record(index+4),wrongClock=record(index+5);
 delete pending.outcome;for(const s of Object.values(stale.anchors))s.sourceAt=s.at-13000;for(const s of Object.values(futureSource.anchors))s.sourceAt=s.at+1;invalidOutcome.outcome.source='unconfirmed';wrongClock.anchors[600].seconds=599;
 const next={...data,exportedAt:wrongClock.close+5000,records:[...data.records,first,same,pending,stale,futureSource,invalidOutcome,wrongClock]},result=reviewFuture(next,candidate),primary=result.stages[0];
 assert.equal(primary.baseline.markets,2);assert.equal(primary.baseline.windows,1);assert.equal(primary.paired.brier.closeWindowBootstrap,null);assert.equal(result.status,'collecting');assert.equal(result.automaticPromotion,false);assert.equal(result.productionChanged,false);assert.equal(result.audit.pending,1);
 for(const s of result.stages.filter(s=>s.stage<=60)){assert.equal(s.paired.brier.difference,0);assert.equal(s.paired.logLoss.difference,0);}
 const shuffled={...next,records:[...next.records].reverse()};assert.deepEqual(reviewFuture(shuffled,candidate),result);
 assert.throws(()=>reviewFuture({...next,records:[...next.records,first]},candidate),/Duplicate/);
});

test('future coverage becomes ready even when the candidate loses; no original data or live interface changes',()=>{
 const {data,plan}=fixture(),{candidate}=fit(data,plan),index=(plan.futureOpenAtOrAfter-start)/900000,records=[record(index),record(index+100)],next={...data,records,exportedAt:records[1].close+5000},before=JSON.stringify(next),result=reviewFuture(next,candidate);
 assert.equal(result.status,'ready');assert.equal(result.readyForReview,true);assert.equal(result.scoreChecksPassed,false);assert.ok(result.stages[0].candidate.logLoss>result.stages[0].baseline.logLoss);assert.equal(JSON.stringify(next),before);
 assert.equal(result.stages[0].paired.brier.closeWindowBootstrap.clusters,2);assert.equal(result.automaticPromotion,false);assert.equal(result.productionChanged,false);
});

test('CLI preserves an existing frozen candidate/result and never writes over it',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'matchday-time-calibration-'));
 try{const {data,plan}=fixture(),input=path.join(dir,'input.json'),configuration=path.join(dir,'plan.json'),candidate=path.join(dir,'candidate.json'),report=path.join(dir,'report.json');fs.writeFileSync(input,JSON.stringify(data));fs.writeFileSync(configuration,JSON.stringify(plan));fs.writeFileSync(candidate,'preserve');
  const run=spawnSync(process.execPath,['scripts/review-time-calibration.js','develop',input,configuration,candidate,report],{encoding:'utf8'});assert.notEqual(run.status,0);assert.match(run.stderr,/already exists/);assert.equal(fs.readFileSync(candidate,'utf8'),'preserve');assert.equal(fs.existsSync(report),false);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('all predeclared alternatives stay exploratory and cannot replace a frozen selection',()=>{
 const {data,plan}=fixture(),{candidate}=fit(data,plan),frozen=JSON.stringify(candidate),diagnostic=reviewHistoricalFamily(data,candidate,{sourceSha256:plan.sourceSha256});
 assert.deepEqual(diagnostic.family.map(s=>s.strength),plan.temperatureGrid);assert.equal(diagnostic.selectedStrength,2);assert.equal(diagnostic.selectionAllowed,false);assert.equal(diagnostic.prospective,false);assert.equal(JSON.stringify(candidate),frozen);
 assert.throws(()=>reviewHistoricalFamily(data,candidate,{sourceSha256:'changed'}),/source changed/);
 const result=reviewFuture(data,candidate);assert.equal(result.familySelectionAllowed,false);assert.deepEqual(result.familyExploratory.map(s=>s.strength),[1,1.15,1.35,1.6]);assert.equal(result.status,'collecting');assert.equal(result.coverage.windows,0);
 for(const s of diagnostic.family.flatMap(r=>r.stages).filter(s=>s.stage<=60))assert.equal(s.paired.brier.difference,0);
});
