import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const c=vm.createContext({});for(const f of ['sports.js','winner-research.js','prediction-log.js'])vm.runInContext(fs.readFileSync(new URL('../src/'+f,import.meta.url),'utf8'),c);
const now=Date.parse('2026-12-05T16:00Z'),game=(sport='hockey',patch={})=>({id:'test',sport,live:true,remaining:900,homeScore:2,awayScore:1,total:3,receivedAt:now,start:new Date(now-2700000).toISOString(),...patch});
test('winner candidates are symmetric, bounded completed-match research and use observed hockey team projections',()=>{
 const a=c.MatchdayWinnerResearch.estimate(game(),{projected:5,hockeyEstimate:{homeRemaining:1.8,awayRemaining:.2}}),b=c.MatchdayWinnerResearch.estimate(game('hockey',{homeScore:1,awayScore:2}),{projected:5,hockeyEstimate:{homeRemaining:.2,awayRemaining:1.8}});
 assert.equal(a.researchOnly,true);assert.equal(a.scope,'completed-match');assert.equal(a.version,'hockey-winner-shadow-1');assert.ok(Math.abs(a.probabilities.home-b.probabilities.away)<1e-12);assert.ok(a.probabilities.home>.8);assert.ok(Math.abs(Object.values(a.probabilities).reduce((a,b)=>a+b,0)-1)<1e-12);
 for(const sport of ['nfl','ncaaf','basketball']){const r=c.MatchdayWinnerResearch.estimate(game(sport,{homeScore:10,awayScore:10,total:20}),{projected:40});assert.ok(Math.abs(r.probabilities.home-r.probabilities.away)<1e-6);assert.equal(r.probabilities.draw>0,sport==='nfl');}
 for(const patch of [{remaining:null},{paused:true},{scoreConflict:true},{extended:true},{homeScore:null},{total:99}])assert.equal(c.MatchdayWinnerResearch.estimate(game('hockey',patch),{projected:5}),null);
});
test('NBA uses 48-minute anchors, records totals and shadow winner without changing its total model, and rejects overtime finals',()=>{
 const g=game('basketball',{homeScore:80,awayScore:75,total:155,remaining:720}),before=JSON.stringify(g),r=c.MatchdayPredictionLog.capture(g,now);
 assert.equal(r.snapshot.modelVersion,'pace-1');assert.equal(r.snapshot.forecast.total,c.MatchdaySports.scoringPace(g,undefined,now).projected);assert.equal(r.snapshot.forecast.winnerResearch.version,'nba-winner-shadow-1');assert.equal(c.MatchdayPredictionLog.stageAnchor(g,r.snapshot),'minute-36');assert.equal(JSON.stringify(g),before);
 const record={game:{id:g.id,sport:'basketball'},snapshots:[r.snapshot]};assert.equal(c.MatchdayPredictionLog.result(record,{milestone_id:g.id,details:{status:'finished',period:4,home_points:100,away_points:99}},now+1000).total,199);assert.equal(c.MatchdayPredictionLog.result(record,{milestone_id:g.id,details:{status:'finished',period:5,home_points:110,away_points:109}},now+1000).state,'excluded');
});
test('stage accuracy keeps earliest anchors, outcomes, model versions and research winners separate',()=>{
 const g=game('hockey'),first=c.MatchdayPredictionLog.capture(g,now).snapshot,late=structuredClone(first);late.at+=1000;late.forecast.total=99;
 const row={game:{...g,start:g.start},snapshots:[first,late],outcome:{state:'verified',source:'Kalshi',scope:'regulation',at:now+10000,total:4,winner:'home',researchWinner:{scope:'completed-match',winner:'home'}}};
 const m=c.MatchdayPredictionLog.stageMetrics([row]);assert.equal(m.length,1);assert.equal(m[0].matches,1);assert.equal(m[0].winner.matches,0);assert.equal(m[0].researchWinner.matches,1);assert.equal(m[0].researchWinner.accuracy,1);assert.ok(m[0].totalMAE<10);
 const changed=structuredClone(row);changed.snapshots[1].modelVersion='pace-custom-1';const byModel=c.MatchdayPredictionLog.stageMetrics([changed]);assert.equal(byModel.length,2);
 const unsupported=structuredClone(row);unsupported.outcome.scope='overtime';assert.equal(c.MatchdayPredictionLog.stageMetrics([unsupported])[0].totalMatches,0);
});

test('overtime winner research scores completed outcomes without counting overtime totals or reconstructing old forecasts',()=>{
 const g=game(),s=c.MatchdayPredictionLog.capture(g,now).snapshot,record={game:{...g,start:g.start},snapshots:[s]};
 record.outcome=c.MatchdayPredictionLog.result(record,{milestone_id:g.id,details:{status:'finished',period:4,home_points:3,away_points:4}},now+10000);
 assert.equal(record.outcome.state,'excluded');assert.equal(record.outcome.researchWinner.winner,'away');const r=c.MatchdayPredictionLog.stageMetrics([record])[0];assert.equal(r.totalMatches,0);assert.equal(r.researchWinner.matches,1);assert.equal(r.researchWinner.accuracy,0);
 const old=structuredClone(record);delete old.snapshots[0].forecast.winnerResearch;assert.equal(c.MatchdayPredictionLog.stageMetrics([old])[0].researchWinner.matches,0);
});
