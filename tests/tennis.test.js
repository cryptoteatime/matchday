import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const c=vm.createContext({});vm.runInContext(readFileSync(new URL('../extension/tennis.js',import.meta.url),'utf8'),c);
const {board,estimate,gameChance,track,detectFormat}=c.MatchdayTennis;
const m={id:'test',type:'tennis_tournament_singles',title:'Alpha vs Beta',details:{first_competitor_id:'a',second_competitor_id:'b',tour:'ATP',round:'Round of 16'}};
const details=(patch={})=>({competitor1_id:'a',competitor2_id:'b',competitor1_overall_score:0,competitor2_overall_score:0,completed_rounds:0,competitor1_round_scores:[{score:0}],competitor2_round_scores:[{score:0}],competitor1_current_round_score:0,competitor2_current_round_score:0,server:'a',competitor1_statistics:{service_points_won:30,service_points_lost:20,points_won:50,points_won_from_last_10:6},competitor2_statistics:{service_points_won:30,service_points_lost:20,points_won:50,points_won_from_last_10:4},...patch});
test('game probabilities respect deuce, advantage and no-ad scoring',()=>{
  assert.equal(gameChance(.5,0,0),.5);assert.equal(gameChance(.5,3,3),.5);
  assert.equal(gameChance(.5,4,3),.75);assert.equal(gameChance(.5,3,4),.25);
  assert.equal(gameChance(.6,3,3,true),.6);assert.equal(gameChance(.5,4,0),1);
});
test('match model responds to score and serve performance, and is deterministic',()=>{
  const b=board(m,details()),p=estimate(b);
  assert.ok(Math.abs(p.probability-.5)<.035);assert.equal(p.format,'three');
  assert.equal(p.probability,estimate(b).probability);
  const leader={...b,sets:[1,0],games:[5,0],points:[40,0]};
  assert.ok(estimate(leader).probability>.95);
  assert.ok(estimate({...b,counts:[{won:60,lost:10},{won:20,lost:40}]}).probability>.8);
  assert.equal(estimate({...b,sets:[2,0]}).unavailable,'Check match format');
  assert.ok(Number.isFinite(estimate({...b,sets:[2,0]},'five').probability));
  assert.ok(Number.isFinite(estimate({...b,sets:[1,1],games:[6,6],points:[5,3]}).probability));
  assert.ok(Number.isFinite(estimate({...b,sets:[1,1],games:[0,0],points:[9,8]},'match').probability));
  assert.ok(Number.isFinite(estimate({...b,sets:[1,1],games:[0,0],points:[9,8]},'doubles').probability));
});
test('input mapping rejects missing/inconsistent boards and preserves title order',()=>{
  assert.equal(board(m,details({server:''})).server,null);assert.ok(Number.isFinite(estimate(board(m,details({server:''}))).probability));assert.equal(board(m,details({server:'foreign'})),null);
  assert.equal(board(m,details({completed_rounds:1})),null);
  assert.equal(board(m,details({competitor1_id:'other'})),null);
  assert.equal(board(m,details({competitor1_round_scores:[]})),null);
  const reversed=board({...m,details:{first_competitor_id:'b',second_competitor_id:'a'}},details({competitor1_current_round_score:30,competitor2_current_round_score:15}));
  assert.deepEqual(Array.from(reversed.points),[15,30]);assert.equal(reversed.server,1);
  assert.equal(estimate({...board(m,details()),points:['AD','AD']}).unavailable,'Waiting for consistent score');
  assert.equal(estimate({...board(m,details()),games:[6,6],points:[7,5]}).unavailable,'Waiting for consistent score');
});
test('tracking uses actual observations, survives serialization and withholds frozen/paused scores',()=>{
  const now=1800000000000,game={id:'test',live:true,stage:'Set 1',feedTimeUnknown:true};
  let h={},b=board(m,details());
  const first=track(h,game,b,null,now);assert.equal(first.trend,null);assert.deepEqual(Array.from(first.last10),[6,4]);
  h=JSON.parse(JSON.stringify(h));
  b={...b,signature:'changed',sets:[1,0]};
  const next=track(h,game,b,null,now+60000);assert.ok(next.trend.change>0);assert.equal(next.trend.minutes,1);
  assert.equal(track(h,game,b,null,now+240000).staleScore,true);
  assert.equal(track(h,{...game,delayed:true},b,null,now+240000).unavailable,'Score feed delayed');
  assert.equal(track(h,{...game,stage:'Match paused'},b,null,now+240000).paused,true);
  const changed=track(h,game,{...b,signature:'new-score'},null,now+270000);assert.ok(Number.isFinite(changed.probability));
  const reset=track(h,game,{...b,signature:'corrected',counts:b.counts.map(v=>({...v,points:1}))},null,now+300000);assert.equal(reset.trend,null);
});

test('format is chosen automatically by tournament, draw and singles/doubles rules',()=>{
  const match=(details,type='tennis_tournament_singles')=>({...m,type,details:{...m.details,...details}});
  assert.equal(detectFormat(match({tour:'ATP Challenger'})),'three');
  assert.equal(detectFormat(match({tour:'WTA Challenger'})),'three');
  assert.equal(detectFormat(match({tour:'ITF',gender:'men',tournament_name:'M25 Bhopal',round:'Qualification Final'})),'match');
  assert.equal(detectFormat(match({tour:'ITF',gender:'women',tournament_name:'W35 Antalya',round:'Qualification Round 1'})),'match');
  assert.equal(detectFormat(match({tour:'ITF',gender:'women',tournament_name:'W75 Rome',round:'Qualification Final'})),'three');
  assert.equal(detectFormat(match({tour:'ITF',gender:'women',tournament_name:'W15 Antalya',round:'Round of 16'})),'three');
  assert.equal(detectFormat(match({tour:'ATP',gender:'men',tournament_name:'Wimbledon',round:'Final'})),'five');
  assert.equal(detectFormat(match({tour:'WTA',gender:'women',tournament_name:'US Open',round:'Round of 64'})),'major-three');
  assert.equal(detectFormat(match({tour:'ATP Challenger'},'tennis_tournament_doubles')),'doubles');
  assert.equal(detectFormat(match({tour:'ATP',tournament_name:'Wimbledon',round:'Qualification Final'})),null);
  assert.equal(detectFormat(match({tour:'ITF',round:''})),null);
  assert.equal(detectFormat(match({tour:'Unknown'})),null);
  assert.equal(detectFormat(match({tour:'ATP',tournament_name:'Next Gen Finals'})),null);
  assert.equal(detectFormat(match({tour:'ATP'}),{best_of_sets:5}),null);
  assert.equal(estimate({...board(m,details()),format:null}).unavailable,'Estimate unavailable');
});
test('verified history influences the live model without replacing observed service performance; changed priors cannot revive a frozen board',()=>{
 const b=board(m,details({competitor1_statistics:{service_points_won:3,service_points_lost:2},competitor2_statistics:{service_points_won:3,service_points_lost:2}}));
 const prior={serve:[.625,.575],basis:'ranking, season and surface form'};
 const p=estimate({...b,prior});assert.equal(p.historical,true);assert.ok(p.probability>estimate(b).probability);
 const observed=estimate({...b,prior,counts:[{won:25,lost:50},{won:50,lost:25}]});assert.ok(observed.probability<.2);
 const history={},game={id:'prior',live:true},now=Date.now();track(history,game,b,null,now);
 assert.equal(track(history,game,{...b,prior},null,now+180001).staleScore,true);
});
test('tennis live detail maps player identity and computes return stats from the opposing serve counts',()=>{
 const d=details({competitor1_statistics:{service_points_won:30,service_points_lost:10,aces:4,double_faults:2,breakpoints_won:1,total_breakpoints:3,points_won_from_last_10:6},competitor2_statistics:{service_points_won:20,service_points_lost:20}});
 const stats=c.MatchdayTennis.liveStats(m,d,100);assert.equal(stats.players[0].service,.75);assert.equal(stats.players[0].return,.5);assert.equal(stats.players[0].breaks,1);assert.equal(stats.players[1].aces,null);
 const reverse=c.MatchdayTennis.liveStats({...m,details:{first_competitor_id:'b',second_competitor_id:'a'}},d,100);assert.equal(reverse.players[1].aces,4);
 assert.equal(c.MatchdayTennis.liveStats(m,{...d,competitor1_id:'unknown'}),null);
  assert.equal(c.MatchdayTennis.liveStats(m,details({competitor1_statistics:{gamescore:'40',games_won:3},competitor2_statistics:{gamescore:'15',games_won:2}}),100),null);
});
test('transient missing or inconsistent points retain a labelled last estimate for at most ninety seconds without resetting the score timestamp',()=>{
 const h={},game={id:'test',live:true,stage:'Set 1'},now=1800000000000,b=board(m,details());const initial=track(h,game,b,null,now);
 const missing=track(h,game,null,null,now+30000);assert.equal(missing.probability,initial.probability);assert.equal(missing.transition,true);assert.equal(missing.scoreAt,now);
 const bad={...b,points:['AD','AD'],signature:'bad'};const pending=track(h,game,bad,null,now+60000);assert.equal(pending.transition,true);assert.equal(h.test.changedAt,now);assert.equal(h.test.validAt,now);
 assert.ok(track(h,game,bad,null,now+91000).unavailable);assert.ok(track(h,game,null,null,now+91000).unavailable);
 const resumed=track(h,game,{...b,points:[15,0],signature:'resumed'},null,now+120000);assert.ok(Number.isFinite(resumed.probability));assert.equal(resumed.transition,undefined);
});
test('reported pauses and unchanged boards retain conditional estimates without adding momentum samples; missing server averages both possibilities',()=>{
 const now=1800000000000,h={},game={id:'test',live:true,stage:'Set 1'},b=board(m,details());track(h,game,b,null,now);const count=h.test.samples.length;
 const paused=track(h,{...game,stage:'Set 1 · Paused'},b,null,now+60000);assert.equal(paused.paused,true);assert.ok(Number.isFinite(paused.probability));assert.equal(h.test.samples.length,count);
 const unchanged=track(h,game,b,null,now+190000);assert.equal(unchanged.staleScore,true);assert.equal(unchanged.scoreAt,now);assert.equal(h.test.samples.length,count);
 const unknown=estimate({...b,server:null}),a=estimate({...b,server:0},null,2000),z=estimate({...b,server:1},null,2000);assert.equal(unknown.probability,(a.probability+z.probability)/2);assert.equal(unknown.serverUnknown,true);
});
