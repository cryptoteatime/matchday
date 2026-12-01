import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const c=vm.createContext({});for(const f of ['soccer-events.js','soccer-model.js','sports.js'])vm.runInContext(readFileSync(new URL('../extension/'+f,import.meta.url),'utf8'),c);
const now=Date.parse('2026-11-24T20:30:00Z'),model=c.MatchdaySoccerModel,pace=g=>c.MatchdaySports.scoringPace(g,null,now);
const game=()=>({sport:'soccer',title:'Home vs Away',live:true,receivedAt:now,total:2,homeScore:1,awayScore:1,elapsedMinutes:60,remaining:1800,scoringPrior:{home:1.5,away:1.5,sources:['Season']}});
const stats=(home,away,extra={})=>({ok:true,source:'ESPN',at:now,stats:{home,away},...extra});
test('one shared remaining-goal model drives totals and normalized three-way odds; goals already scored stay fixed',()=>{
 const g=game(),baseline=pace(g).soccerEstimate;assert.ok(baseline);assert.equal(baseline.projected,g.total+baseline.homeRemaining+baseline.awayRemaining);assert.ok(Math.abs(Object.values(baseline.probabilities).reduce((a,b)=>a+b)-1)<1e-12);assert.ok(Math.abs(baseline.probabilities.home-baseline.probabilities.away)<1e-12);
 g.soccerLiveData=[stats({onTarget:8,shots:18,possession:65},{onTarget:1,shots:3,possession:35})];const pressure=pace(g).soccerEstimate;assert.ok(pressure.homeRemaining>baseline.homeRemaining);assert.ok(pressure.probabilities.home>baseline.probabilities.home);assert.ok(pressure.awayRemaining<baseline.awayRemaining);assert.ok(pressure.projected>=g.total);assert.ok(pressure.used.includes('possession'));
 const decisive=model.outcomes(3,0,.1,.1);assert.ok(decisive.home>.99);assert.ok(decisive.away<.001);
});
test('missing stats use the score/history baseline; stale, future, mismatched-score and incomplete pairs cannot affect forecasts',()=>{
 const g=game(),baseline=pace(g).soccerEstimate;const row=stats({onTarget:20,shots:30,possession:90},{onTarget:0,shots:0,possession:10});
 for(const bad of [{...row,stale:true},{...row,at:now-360001},{...row,at:now+60001},{...row,observation:{home:0,away:0}},stats({onTarget:20,shots:30,possession:90},{onTarget:null,shots:null,possession:null})]){g.soccerLiveData=[bad];assert.equal(pace(g).soccerEstimate.projected,baseline.projected);}
 g.soccerLiveData=[stats({possession:90},{possession:10})];assert.equal(pace(g).soccerEstimate.projected,baseline.projected);
 g.scoreConflict=true;assert.equal(pace(g),null);
});
test('reported xG replaces the shot proxy; possession remains a bounded modifier and timing uncertainty cannot invent a finish',()=>{
 const g=game();g.soccerLiveData=[stats({xg:2,onTarget:20,shots:30,possession:50},{xg:1,onTarget:10,shots:20,possession:50})];const a=pace(g).soccerEstimate;g.soccerLiveData[0].stats.home.onTarget=1;assert.equal(pace(g).soccerEstimate.projected,a.projected);assert.deepEqual(Array.from(a.used),['xG','possession']);
 g.stoppage=true;g.elapsedMinutes=92;g.remaining=null;g.projectionEndMinutes=null;assert.ok(pace(g).soccerEstimate);assert.ok(Number.isFinite(pace(g).projected));assert.equal(pace(g).perMinute,2/92);
 g.projectionEndMinutes=95;g.announcedAdded=5;const b=pace(g).soccerEstimate;assert.ok(b);assert.ok(b.minimumEnd);assert.ok(b.projected>=g.total);
});
const squad=()=>Array.from({length:12},(_,i)=>({id:String(i),name:'Player '+i,appearances:15,starts:i<11?12:4,goals:i===0?12:1,assists:i===0?6:0}));
const lineup=players=>({teamId:'1',players:players.map((p,i)=>({id:p.id,name:p.name,starter:i<11,onPitch:i<11,off:false,goals:i===0?1:0}))});
test('confirmed substitutions compare replacement season contributions rather than penalizing a goalscorer automatically; regular XI is verified by IDs',()=>{
 const g=game(),players=squad(),live=stats({},{});live.lineups={home:lineup(players)};g.soccerLiveData=[live];g.soccerPersonnel={ok:true,teams:{home:{teamId:'1',at:now,players}}};const baseline=pace(g).soccerEstimate;
 live.lineups.home.players[0].onPitch=false;live.lineups.home.players[0].off=true;live.lineups.home.players[11].onPitch=true;const changed=pace(g).soccerEstimate;assert.ok(changed.homeRemaining<baseline.homeRemaining);assert.ok(changed.homeRemaining>=baseline.homeRemaining*.9);assert.equal(changed.personnel.home.regulars,11);assert.equal(changed.personnel.home.scorersOff[0],'Player 0');
 players[11].goals=20;players[11].assists=10;const strong=pace(g).soccerEstimate;assert.ok(strong.homeRemaining>=baseline.homeRemaining);
 g.soccerPersonnel.teams.home.teamId='foreign';assert.equal(pace(g).soccerEstimate.homeRemaining,pace({...g,soccerPersonnel:null}).soccerEstimate.homeRemaining);
});
test('red-card adjustments remain authoritative and roster quality cannot apply the numerical disadvantage a second time',()=>{
 const g=game();g.redCards={home:[{time:"40'",affectsPlayers:true}],away:[]};const base=pace(g);assert.ok(base.redCardAdjustment);assert.equal(base.soccerEstimate.homeRemaining,base.redCardAdjustment.homeRemaining*35/30);
 const players=squad();g.soccerLiveData=[{...stats({},{}),lineups:{home:lineup(players)}}];g.soccerPersonnel={ok:true,teams:{home:{teamId:'1',at:now,players}}};assert.equal(pace(g).soccerEstimate.homeRemaining,base.soccerEstimate.homeRemaining);
 g.redCards.home.push({time:"50'",affectsPlayers:true});assert.equal(pace(g).projected,null);assert.equal(pace(g).soccerEstimate,undefined);
});
test('four-game competition history supplies XI overlap while retaining the stricter numerical contribution guard',()=>{
 const g=game(),players=squad().map((p,i)=>({...p,appearances:4,starts:i<11?4:1}));g.soccerLiveData=[{...stats({},{}),lineups:{home:lineup(players)}}];g.soccerPersonnel={ok:true,teams:{home:{teamId:'1',at:now,players}}};
 const estimate=pace(g).soccerEstimate;assert.equal(estimate.personnel.home.regulars,11);assert.equal(estimate.personnel.home.regularsSample,4);assert.equal(estimate.personnel.home.regularsLimited,true);assert.equal(estimate.personnel.home.adjusted,undefined);
 players.forEach(p=>p.starts=0);const missing=pace(g).soccerEstimate.personnel.home;assert.equal(missing.regulars,undefined);assert.match(missing.regularsUnavailable,/recorded starts/);
});
test('forecast allowance accounts for stoppage without changing the countdown or carrying a first-half announcement into the full-match estimate',()=>{
 const g=game(),base=pace(g).soccerEstimate;assert.equal(base.assumedAdded,true);assert.equal(g.remaining,1800);
 g.soccerPeriod=1;g.announcedAdded=1;assert.equal(pace(g).soccerEstimate.projected,base.projected);
 g.soccerPeriod=2;const known=pace(g).soccerEstimate;assert.equal(known.assumedAdded,false);assert.ok(known.projected<base.projected);assert.equal(g.remaining,1800);
});
test('goals and three-way estimates remain finite throughout added time, including missing and expired announcements, while final and extra-time games stay guarded',()=>{
 for(const minute of [90,91,95,96,103])for(const added of [null,0,3,8]){
   const g={...game(),elapsedMinutes:minute,stoppage:true,soccerPeriod:2,announcedAdded:added,remaining:added===null?null:Math.max(0,90+added-minute)*60};
   const p=pace(g);assert.ok(Number.isFinite(p.projected));assert.ok(p.soccerEstimate);assert.ok(Object.values(p.soccerEstimate.probabilities).every(Number.isFinite));assert.ok(p.projected>=g.total);
   if(minute>=90+(added??5)){assert.equal(p.soccerEstimate.rolling,true);assert.equal(p.forecastEnd,minute+1);}
   assert.equal(g.remaining,added===null?null:Math.max(0,90+added-minute)*60);
   assert.equal(pace({...g,live:false}),null);assert.equal(pace({...g,extended:true}),null);
 }
});
test('season top scorers are flagged on confirmed substitution without scoring today, with ties and minimum coverage',()=>{
 const g=game(),players=squad();players[0].goals=12;players[1].goals=8;players[2].goals=5;players[3].goals=5;
 const live=stats({},{});live.lineups={home:lineup(players)};g.soccerLiveData=[live];g.soccerPersonnel={ok:true,teams:{home:{teamId:'1',at:now,players}}};
 live.lineups.home.players[1].onPitch=false;live.lineups.home.players[1].off=true;live.lineups.home.players[11].onPitch=true;
 let e=pace(g).soccerEstimate;assert.deepEqual(Array.from(e.personnel.home.scorersOff),[]);assert.equal(e.personnel.home.topScorersOff[0].name,'Player 1');assert.equal(e.personnel.home.topScorersOff[0].goals,8);assert.equal(e.personnel.home.topScorersOff[0].rank,2);
 live.lineups.home.players[3].onPitch=false;live.lineups.home.players[3].off=true;live.lineups.home.players[0].onPitch=true;e=pace(g).soccerEstimate;assert.ok(e.personnel.home.topScorersOff.some(p=>p.name==='Player 3'&&p.rank===3));
 players[1].appearances=2;assert.equal(pace(g).soccerEstimate.personnel.home.topScorersOff.some(p=>p.name==='Player 1'),false);
 g.soccerPersonnel.teams.home.at=now-86400001;assert.equal(pace(g).soccerEstimate.personnel.home.topScorersOff,undefined);
 g.soccerPersonnel.teams.home.at=now;g.soccerPersonnel.teams.home.players=players.slice(0,4);assert.equal(pace(g).soccerEstimate.personnel.home.topScorersOff,undefined);
});
test('missing lineup coverage produces explicit unknown XI details without inventing a zero or changing forecasts',()=>{
 const g=game(),p=pace(g).soccerEstimate;
 for(const side of ['home','away']){assert.equal(p.personnel[side].regulars,undefined);assert.match(p.personnel[side].regularsUnavailable,/Confirmed starting lineup/);}
 assert.equal(p.personnel.home.adjusted,undefined);assert.equal(p.homeRemaining,p.awayRemaining);
});
