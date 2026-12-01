import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {analyze,forwardSplit,mergeExports,metrics,temperature,markdown,anchor} from '../scripts/evaluate-predictions.js';
const at=Date.parse('2026-11-25T10:00Z');
function row(id='one',patch={}){return {game:{id,sport:'tennis',league:'ITF'},snapshots:[{at,modelVersion:'test-1',origin:'background',forecast:{kind:'winner',scope:'completed-match',format:'three',first:.8},inputs:{board:{sets:[0,0]},servicePointSample:0}}],outcome:{state:'verified',scope:'completed-match',winner:0,at:at+3600000},...patch};}
const data=records=>({schema:1,records});
test('hockey stat forecasts replay exactly against their prior model and receive a separate first-per-model cohort',()=>{
 const c=vm.createContext({});for(const f of ['sports','hockey-model','prediction-log'])vm.runInContext(fs.readFileSync(new URL(`../extension/${f}.js`,import.meta.url),'utf8'),c);
 const game={id:'h',sport:'hockey',title:'Away at Home',start:new Date(at-1800000).toISOString(),live:true,receivedAt:at,total:2,homeScore:1,awayScore:1,remaining:1800,scoringPrior:{home:3,away:3},hockeyLive:{ok:true,at,source:'NHL',live:true,remaining:1800,homeScore:1,awayScore:1,shots:{home:25,away:15},state:null}};
 const observed=JSON.parse(JSON.stringify(c.MatchdayPredictionLog.capture(game,at))).snapshot;const r={game:{id:'h',sport:'hockey'},snapshots:[{...observed,at:at-1000,modelVersion:'pace-1',forecast:{kind:'total',scope:'regulation',total:observed.forecast.baselineTotal}},observed],outcome:{state:'verified',scope:'regulation',total:5,winner:'home',at:at+3600000}};
 const a=analyze([data([r])]);assert.equal(a.counts.replayMismatches,0);assert.ok(a.firstPerModel.some(r=>r.group==='hockey | hockey-1'));const pair=a.comparisons.find(r=>r.group==='hockey | hockey-1').paired.withoutHockey;assert.equal(pair.live.matches,1);assert.equal(pair.baseline.totals.mae,Math.abs(observed.forecast.baselineTotal-5));
 const wrong=structuredClone(r);wrong.snapshots[1].forecast.total+=1;const rejected=analyze([data([wrong])]);assert.ok(rejected.counts.replayMismatches>0);assert.equal(rejected.comparisons.find(r=>r.group==='hockey | hockey-1').paired.withoutHockey,undefined);
});
test('fixed-stage comparisons accept only the two-minute window and one first observation per game per anchor',()=>{
 const r=row('fixed',{game:{id:'fixed',sport:'soccer'},outcome:{state:'verified',scope:'regulation',winner:'home',total:3,at:at+3600000}});
 r.snapshots=[14.9,15,15.5,17,30,31.9,32].map((elapsedMinutes,i)=>({at:at+i*1000,origin:'background',modelVersion:'soccer-1',forecast:{kind:'total',scope:'regulation',total:2,probabilities:{home:.5,draw:.3,away:.2}},inputs:{elapsedMinutes,total:1}}));
 assert.equal(anchor(r,r.snapshots[0]),null);assert.equal(anchor(r,r.snapshots[3]),null);assert.equal(anchor(r,r.snapshots.at(-1)),null);
 const a=analyze([data([r])]);assert.equal(a.standardizedStages.length,2);assert.ok(a.standardizedStages.every(g=>g.matches===1));assert.equal(a.counts.snapshots,7);
 assert.equal(a.stageComparisons.length,2);assert.ok(a.stageComparisons.every(g=>g.matchedGames===1&&g.live.totals.matches===g.comparison.totals.matches));
 const tennis=row();tennis.snapshots[0].inputs.board={sets:[1,0],games:[3,1]};assert.equal(anchor(tennis,tennis.snapshots[0]),'set-2 · 4 games');tennis.snapshots[0].inputs.board.games=[3,2];assert.equal(anchor(tennis,tennis.snapshots[0]),null);
});
test('range coverage distinguishes displayed intervals from retrospective replay and excludes unsupported football ranges',()=>{
 const samples=[{forecast:{total:3,range:{lower:1,upper:5,level:.8}},outcome:{total:3}},{forecast:{total:3},rangeReplay:{lower:1,upper:5,level:.8},outcome:{total:6}}];
 const m=metrics(samples);assert.equal(m.intervals.matches,2);assert.equal(m.intervals.coverage,.5);assert.equal(m.intervals.recorded,1);assert.equal(m.intervals.replayed,1);
 assert.equal(metrics(samples,r=>({total:r.forecast.total})).intervals.matches,0);
});
test('paired report keeps total error separate from winner probability error',()=>{
 const soccer=row('soccer',{game:{id:'soccer',sport:'soccer',league:'Test'},snapshots:[{at,modelVersion:'soccer-1',forecast:{kind:'total',scope:'regulation',total:2.5,probabilities:{home:.6,draw:.2,away:.2}},inputs:{total:1,elapsedMinutes:45,forecastEnd:90}}],outcome:{state:'verified',scope:'regulation',winner:'home',total:3,at:at+3600000}});
 const report=markdown(analyze([data([soccer])])),line=report.split('\n').find(l=>l.includes('| pace |'));
 assert.match(report,/Live total MAE \| Baseline total MAE \| Live Brier \| Baseline Brier/);
 assert.match(line,/\| 1 \| 0\.5000 \| 1\.0000 \| 0\.2400 \| — \|$/);
});
test('overlapping exports deduplicate identical observations and exclude conflicting outcomes',()=>{
 const r=row(),merged=mergeExports([data([r]),data([r])]);assert.equal(merged.records.length,1);assert.equal(merged.records[0].snapshots.length,1);assert.equal(merged.duplicateSnapshots,1);
 const reordered=structuredClone(r);reordered.snapshots[0].forecast=Object.fromEntries(Object.entries(reordered.snapshots[0].forecast).reverse());assert.equal(mergeExports([data([r]),data([reordered])]).conflictingGames.length,0);
 const conflict=mergeExports([data([r]),data([{...r,outcome:{...r.outcome,winner:1}}])]);assert.equal(conflict.records.length,0);assert.deepEqual(conflict.conflictingGames,['one']);
 const revised=structuredClone(r);revised.snapshots[0].forecast.first=.9;assert.equal(mergeExports([data([r]),data([revised])]).conflictingGames.length,1);
});
test('repeated polls cannot inflate game counts; stages and input coverage are reported separately',()=>{
 const a=row(),second=structuredClone(a.snapshots[0]);second.at+=120000;second.inputs.board.sets=[1,0];second.inputs.servicePointSample=100;a.snapshots.push(second);
 const report=analyze([data([a,row('two')])]);assert.equal(report.firstPerGame[0].matches,2);assert.equal(report.phase.find(r=>r.group.endsWith('set-1')).matches,2);assert.equal(report.phase.find(r=>r.group.endsWith('set-2')).matches,1);assert.equal(report.coverage[0].group,'tennis | test-1 | score-only');assert.equal(report.comparisons[0].candidate,null);
});
test('probability scores and calibration bins use paired outcomes and report sample counts',()=>{
 const samples=[{forecast:{first:.8},outcome:{winner:0}},{forecast:{first:.1},outcome:{winner:1}}],m=metrics(samples);assert.ok(Math.abs(m.probabilities.brier-.025)<1e-12);assert.equal(m.probabilities.matches,2);assert.equal(m.probabilities.calibration.reduce((n,b)=>n+b.matches,0),2);assert.ok(m.probabilities.calibration.every(b=>b.observedRate===1));
 const totals=metrics([{forecast:{total:3},outcome:{total:2}},{forecast:{total:1},outcome:{total:4}}]);assert.equal(totals.totals.mae,2);assert.equal(totals.totals.bias,-1);
});
test('forward splits exclude overlapping games and development labels that became known after the cutoff',()=>{
 const split=forwardSplit([{id:'development',at:10,firstAt:10,outcome:{at:40}},{id:'overlap',at:20,firstAt:20,outcome:{at:100}},{id:'holdout',at:80,firstAt:80,outcome:{at:120}}],50);
 assert.deepEqual(split.development.map(r=>r.id),['development']);assert.deepEqual(split.holdout.map(r=>r.id),['holdout']);assert.equal(split.overlap,1);
});
test('no weight candidate is selected without enough complete forward games, even when all recorded picks won',()=>{
 const report=analyze([data(Array.from({length:12},(_,i)=>row('match-'+i)))],{cutoff:at+7200000});assert.equal(report.comparisons[0].candidate,null);assert.match(report.comparisons[0].tuningStatus,/insufficient/);
});
test('neutral tennis replay removes history and live serve evidence while keeping the same score and format',()=>{
 const c=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../extension/tennis.js',import.meta.url),'utf8'),c);
 const b={id:'tennis-replay',sets:[0,0],games:[2,1],points:[30,15],server:0,format:'three',counts:[{won:30,lost:10,points:40,last10:7},{won:15,lost:25,points:20,last10:3}],prior:{serve:[.61,.59]}};
 const p=c.MatchdayTennis.estimate(b).probability,r=row(b.id);r.snapshots[0]={at,origin:'background',modelVersion:'tennis-1',forecast:{kind:'winner',scope:'completed-match',first:p,format:'three'},inputs:{board:b,historicalServe:b.prior.serve,historyUsed:true,servicePointSample:80}};
 let report=analyze([data([r])]);assert.equal(report.counts.replayed,1);assert.equal(report.counts.replayMismatches,0);assert.equal(report.comparisons[0].paired.scoreOnly.live.matches,1);assert.notEqual(report.comparisons[0].paired.scoreOnly.live.probabilities.brier,report.comparisons[0].paired.scoreOnly.baseline.probabilities.brier);
 r.snapshots[0].forecast.first=.123;report=analyze([data([r])]);assert.equal(report.counts.replayMismatches,1);assert.equal(report.comparisons[0].paired.scoreOnly,undefined);
});
test('future/final-time observations and unverified results do not enter predictive metrics',()=>{
 const r=row();r.snapshots.push({...r.snapshots[0],at:r.outcome.at});const report=analyze([data([r,row('pending',{outcome:null}),row('excluded',{outcome:{state:'excluded'}})])]);assert.equal(report.firstPerGame[0].matches,1);assert.equal(report.counts.invalidSnapshots,1);assert.equal(report.counts.pendingGames,1);assert.equal(report.counts.excludedGames,1);
});
test('temperature is an offline confidence candidate and preserves normalized two- and three-way odds',()=>{
 assert.equal(temperature({first:.8},1).first,.8);assert.ok(temperature({first:.8},1.5).first<.8);assert.ok(temperature({first:.8},.85).first>.8);
 const p=temperature({probabilities:{home:.7,draw:.2,away:.1}},1.5).probabilities;assert.ok(Math.abs(Object.values(p).reduce((a,b)=>a+b)-1)<1e-12);
});
test('holdout labels cannot select candidate weights and whole-game split thresholds are enforced',()=>{
 const records=Array.from({length:60},(_,i)=>{const r=row('forward-'+i);r.snapshots[0].at=i<30?at-120000:at+120000;r.outcome.at=i<30?at-60000:at+180000;return r;});
 const first=analyze([data(records)],{cutoff:at}).comparisons[0];assert.equal(first.developmentGames,30);assert.equal(first.holdoutGames,30);assert.equal(first.candidate.name,'temperature-0.85');
 for(const r of records.slice(30))r.outcome.winner=1;
 const changed=analyze([data(records)],{cutoff:at}).comparisons[0];assert.equal(changed.candidate.name,first.candidate.name);assert.notEqual(changed.candidate.holdout.probabilities.brier,first.candidate.holdout.probabilities.brier);
});
