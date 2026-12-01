import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const read=n=>readFileSync(new URL('../extension/'+n+'.js',import.meta.url),'utf8'),fixture=JSON.parse(readFileSync(new URL('fixtures/nhl-gamecenter-2026020386.json',import.meta.url),'utf8'));
const now=Date.parse('2026-11-26T01:00Z'),m={id:'hockey',type:'hockey_game',title:'Winnipeg at Boston',start_date:'2026-11-26T00:00Z',details:{league:'NHL'}};
function setup(){const c=vm.createContext({URLSearchParams,AbortSignal});for(const n of ['sports','context','hockey-model','hockey-feed','prediction-log'])vm.runInContext(read(n),c);return c;}
const game=()=>({id:'hockey',sport:'hockey',live:true,title:m.title,start:m.start_date,homeScore:1,awayScore:1,total:2,remaining:1800,receivedAt:now,scoringPrior:{home:3,away:3}});
const data=(patch={})=>({ok:true,source:'NHL',at:now,live:true,remaining:1800,homeScore:1,awayScore:1,shots:{home:15,away:15},state:null,...patch});
test('official NHL fixture matches exact opponents, side order, kickoff, NHL scope and uniqueness',()=>{
 const {MatchdayHockeyFeed:a}=setup();assert.ok(a.match(m,fixture.board.games));for(const changed of [{...m,title:'Boston at Winnipeg'},{...m,title:'Winnipeg Youth at Boston'},{...m,details:{league:'KHL'}},{...m,start_date:'2026-11-26T02:00Z'}])assert.equal(a.match(changed,fixture.board.games),null);assert.equal(a.match(m,[...fixture.board.games,...fixture.board.games]),null);
 const r=a.parse(m,fixture.board.games[0],fixture.play,now);assert.equal(r.shots.home,23);assert.equal(r.shots.away,18);assert.equal(r.state,null);assert.equal(r.live,false);
 assert.equal(a.parse(m,fixture.board.games[0],{...fixture.play,id:999},now),null);assert.equal(a.parse(m,fixture.board.games[0],{...fixture.play,homeTeam:{...fixture.play.homeTeam,id:999}},now),null);
});
test('on-ice decoding never confuses an extra attacker with a power play or historical empty-net goal',()=>{
 const a=setup().MatchdayHockeyFeed;const base={...fixture.play,gameState:'LIVE',clock:{secondsRemaining:480,inIntermission:false},plays:[{eventId:1,periodDescriptor:{number:3},timeRemaining:'08:05',typeDescKey:'shot-on-goal',situationCode:'0651'}]};
 let r=a.parse(m,fixture.board.games[0],base,now);assert.equal(r.state.awayGoalie,false);assert.equal(r.state.homeGoalie,true);assert.equal(r.stateAt,now-5000);
 for(const type of ['goal','penalty','period-end','game-end'])assert.equal(a.parse(m,fixture.board.games[0],{...base,plays:[{...base.plays[0],typeDescKey:type}]},now).state,null);
 assert.equal(a.parse(m,fixture.board.games[0],{...base,plays:[{...base.plays[0],timeRemaining:'08:16'}]},now).state,null);
 assert.equal(a.parse(m,fixture.board.games[0],{...base,clock:{secondsRemaining:480,inIntermission:true}},now).state,null);
 for(const code of ['bad','0660','1561','2551'])assert.equal(a.onIce(code),null);
 assert.equal(a.onIce('1451').homeSkaters,5);assert.equal(a.onIce('1451').awaySkaters,4);
});
test('shots adjust remaining goals in bounded directions, preserve Min / goal, and accept one known side',()=>{
 const c=setup(),g=game(),baseline=c.MatchdaySports.scoringPace(g,undefined,now).projected;
 g.hockeyLive=data({shots:{home:35,away:35}});const high=c.MatchdaySports.scoringPace(g,undefined,now);assert.ok(high.projected>baseline);assert.ok(high.projected<baseline*1.4);assert.equal(c.MatchdaySports.paceDisplay('hockey',high).label,'Min / goal');
 g.hockeyLive=data({shots:{home:3,away:3}});assert.ok(c.MatchdaySports.scoringPace(g,undefined,now).projected<baseline);
 g.hockeyLive=data({shots:{home:35,away:null}});const partial=c.MatchdaySports.scoringPace(g,undefined,now);assert.ok(partial.projected>baseline);assert.ok(partial.hockeyEstimate.used.includes('partial shots on goal'));
});
test('power-play and empty-net scenarios affect only a short future window and expire independently of cumulative shots',()=>{
 const c=setup(),g=game();g.hockeyLive=data();const normal=c.MatchdaySports.scoringPace(g,undefined,now).projected;
 g.hockeyLive.state=c.MatchdayHockeyFeed.onIce('1451');let p=c.MatchdaySports.scoringPace(g,undefined,now);assert.ok(p.hockeyEstimate.used.includes('observed power play'));assert.equal(p.hockeyEstimate.stateWindowSeconds,30);assert.ok(p.projected-normal<.2);
 g.hockeyLive.state=c.MatchdayHockeyFeed.onIce('1560');p=c.MatchdaySports.scoringPace(g,undefined,now);assert.ok(p.hockeyEstimate.used.includes('observed empty net'));assert.ok(!p.hockeyEstimate.used.includes('observed power play'));assert.ok(p.projected>normal);assert.ok(p.projected-normal<.3);
 g.hockeyLive.state=c.MatchdayHockeyFeed.onIce('1460');p=c.MatchdaySports.scoringPace(g,undefined,now);assert.ok(p.hockeyEstimate.used.includes('observed power play'));assert.ok(p.hockeyEstimate.used.includes('observed empty net'));assert.equal(c.MatchdayHockeyModel.advantage(g.hockeyLive.state),'home');
 g.hockeyLive.stateAt=now-36000;p=c.MatchdaySports.scoringPace(g,undefined,now);assert.equal(p.projected,normal);assert.ok(!p.hockeyEstimate.used.includes('observed empty net'));
 for(const patch of [{at:now-66000},{at:now+1},{stale:true},{homeScore:2},{remaining:1700},{live:false}]){g.hockeyLive=data(patch);assert.equal(c.MatchdaySports.scoringPace(g,undefined,now).hockeyEstimate,undefined);}
});
test('native resources share persisted cache and repeated last-play state cannot be refreshed into a new observation after restart',async()=>{
 const c=setup(),stored={},calls=[];let time=now;
 const board=structuredClone(fixture.board);board.games[0].gameState='LIVE';
 const play={...structuredClone(fixture.play),gameState:'LIVE',clock:{secondsRemaining:480,inIntermission:false},plays:[{eventId:4,periodDescriptor:{number:3},timeRemaining:'08:00',situationCode:'1451',typeDescKey:'faceoff'}]};
 const storage={get:async()=>structuredClone(stored),set:async v=>Object.assign(stored,structuredClone(v))},fetch=async url=>{calls.push(url);const d=url.includes('/score/')?board:url.endsWith('/right-rail')?{teamGameStats:fixture.rail}:play;return {ok:true,headers:{get:()=>null},text:async()=>JSON.stringify(d)};};
 const worker=()=>c.MatchdayHockeyFeed.create({storage,now:()=>time,resource:c.MatchdayContext.create({fetch,storage,now:()=>time}).resource});
 let engine=worker(),r=await engine.get(m,{details:true});assert.equal(calls.length,3);assert.equal(r.stateAt,now);assert.ok(r.teamStats.some(s=>s.category==='powerPlay'));
 engine=worker();r=await engine.get(m,{details:true});assert.equal(calls.length,3);time+=26000;engine=worker();r=await engine.get(m);assert.equal(r.stateAt,now);assert.equal(calls.length,5);
 time+=26000;engine=worker();r=await engine.get(m);assert.equal(r.stateAt,now);assert.ok(time-r.stateAt>35000);
});
test('ESPN fallback uses explicit shots stat names and never reads SOG abbreviation as shots when it means shootout goals',()=>{
 const a=setup().MatchdayHockeyFeed,r={at:now,url:'https://site.api.espn.com/test',matched:{home:{team:{id:'1'}},away:{team:{id:'2'}}},data:{phase:'in',period:3,clock:'08:00',homeScore:1,awayScore:2,boxscore:{teams:[{team:{id:'1'},statistics:[{name:'shootoutGoals',abbreviation:'SOG',displayValue:'9'},{name:'shotsTotal',displayValue:'23'}]},{team:{id:'2'},statistics:[{name:'shotsTotal',displayValue:'18'}]}]}}};
 const d=a.espn(r);assert.equal(d.shots.home,23);assert.equal(d.state,null);assert.equal(d.remaining,480);assert.equal(a.espn({...r,stale:true}),null);
});
test('new hockey forecasts journal the exact inputs, version and unchanged counterfactual projection',()=>{
 const c=setup(),g=game();g.hockeyLive=data({shots:{home:28,away:19}});const p=c.MatchdaySports.scoringPace(g,undefined,now),saved=c.MatchdayPredictionLog.capture(g,now);
 assert.equal(saved.snapshot.modelVersion,'hockey-1');assert.equal(saved.snapshot.forecast.total,p.projected);assert.equal(saved.snapshot.forecast.baselineTotal,p.hockeyEstimate.baseline);assert.equal(saved.snapshot.inputs.hockey.shots.home,28);assert.equal(saved.snapshot.forecast.range.method,'poisson-remaining-1');
});
test('short-lived power-play changes are recorded before the ordinary two-minute interval, without recording unchanged polls',async()=>{
 const c=setup(),store={};let clock=now;const journal=c.MatchdayPredictionLog.create({now:()=>clock,storage:{get:async()=>store,set:async v=>Object.assign(store,structuredClone(v))}}),g=game();g.hockeyLive=data();await journal.record([g]);
 clock+=25000;g.receivedAt=clock;g.hockeyLive={...data(),at:clock,state:c.MatchdayHockeyFeed.onIce('1451')};await journal.record([g]);assert.equal((await journal.exportData()).records[0].snapshots.length,2);
 clock+=25000;g.receivedAt=clock;g.hockeyLive.at=clock;await journal.record([g]);assert.equal((await journal.exportData()).records[0].snapshots.length,2);
});
