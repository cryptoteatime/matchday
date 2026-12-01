import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const read=n=>readFileSync(new URL('../extension/'+n,import.meta.url),'utf8');
const c=vm.createContext({});for(const f of ['context.js','soccer-events.js'])vm.runInContext(read(f),c);const api=c.MatchdaySoccerEvents;
const m={title:'Bodoe/Glimt vs LASK',start_date:'2026-11-24T17:45:00Z'},matched={p:{league:'uefa.champions',start:Date.parse(m.start_date)},event:{id:'123'},home:{team:{id:'2980',displayName:'Bodo/Glimt'}},away:{team:{id:'4411',displayName:'LASK Linz'}}};
const event=(id,type,minute,period=2,team={id:'4411'})=>({id,type:{type},period:{number:period},clock:{displayValue:minute},team,participants:[{athlete:{displayName:'Player <One>'}}]});
const summary=()=>({header:{id:'123',league:{slug:'uefa.champions'},competitions:[{id:'123',date:m.start_date,competitors:[{homeAway:'home',team:{id:'2980',displayName:'Bodø/Glimt'}},{homeAway:'away',team:{id:'4411',displayName:'LASK Linz'}}]}]},keyEvents:[],commentary:[],boxscore:{teams:[{team:{id:'2980'},statistics:[{name:'yellowCards',displayValue:'0'},{name:'wonCorners',displayValue:'4'}]},{team:{id:'4411'},statistics:[{name:'yellowCards',displayValue:'—'}]}]}});
test('ESPN timeline validates event, competition, kickoff and both team IDs before accepting events',()=>{
 assert.ok(api.espn(m,matched,summary(),1));
 for(const mutate of [d=>d.header.id='456',d=>d.header.league.slug='eng.1',d=>d.header.competitions[0].date='invalid',d=>d.header.competitions[0].date='2026-11-24T20:45:00Z',d=>d.header.competitions[0].competitors[1].team.id='999']){const d=summary();mutate(d);assert.equal(api.espn(m,matched,d,1),null);}
});
test('timeline deduplicates key/commentary events, resolves exact team aliases, sorts halves correctly and separates unknown totals from zero',()=>{
 const d=summary(),sub=event('sub','substitution',"61'");sub.participants.push({athlete:{displayName:'Player Two'}});
 d.keyEvents=[sub,event('yellow','yellow-card',"45'+3'",1),event('second','yellow-card',"46'",2),event('var','goal-cancelled',"60'"),event('foul','foul',"62'"),{...event('shot','shot',"63'"),text:'Attempt missed, following a corner. Goalkeeper watched it.'}];
 d.commentary=[{text:'Substitution, LASK. Player <One> replaces Player Two because of an injury.',play:{...sub,team:{displayName:'LASK Linz'}}},{text:'Corner, Bodø/Glimt. Conceded by Away.',play:event('corner','corner-awarded',"35'",1,{displayName:'Bodo/Glimt'})},{text:'Unknown',play:event('foreign','yellow-card',"59'",2,{id:'999',displayName:'LASK Linz'})}];
 const r=api.espn(m,matched,d,1);assert.equal(r.events.length,6);assert.equal(r.events[0].id,'sub');assert.equal(r.events[0].playerIn,'Player <One>');assert.equal(r.events[0].playerOut,'Player Two');assert.equal(r.events[0].side,'away');assert.equal(r.events.find(e=>e.id==='corner').side,'home');assert.equal(r.events.find(e=>e.id==='foreign').side,null);assert.equal(r.events.find(e=>e.id==='var').kind,'var');assert.ok(r.events.findIndex(e=>e.id==='second')<r.events.findIndex(e=>e.id==='yellow'));assert.equal(r.events.find(e=>e.id==='yellow').minute,'45+3′');assert.equal(r.totals.home.yellow,0);assert.equal(r.totals.away.yellow,null);assert.equal(r.totals.home.corners,4);assert.equal(r.totals.away.corners,null);
 const unclear=summary();unclear.keyEvents=[sub];assert.equal(api.espn(m,matched,unclear,1).events[0].playerIn,undefined);
});
test('API-Football timeline keeps individual corners distinct from cumulative statistics and rejects foreign-team events',()=>{
 const fixture={teams:{home:{id:1,name:'Bodo'},away:{id:2,name:'LASK'}}};
 const rows=[{time:{elapsed:90,extra:4},team:{id:1},type:'Card',detail:'Yellow Card',player:{name:'Captain'}},{time:{elapsed:65},team:{id:2},type:'subst',detail:'Substitution 1',player:{name:'Leaving'},assist:{name:'Entering'}},{time:{elapsed:66},team:{id:999},type:'Card',detail:'Red Card'}];
 const r=api.api(m,fixture,rows,[{team:{id:1},statistics:[{type:'Corner Kicks',value:8},{type:'Yellow Cards',value:0}]}],1);assert.equal(r.events.length,2);assert.equal(r.events[0].minute,'90+4′');assert.equal(r.events[1].playerIn,'Entering');assert.equal(r.events[1].playerOut,'Leaving');assert.equal(r.totals.home.corners,8);assert.equal(r.events.some(e=>e.kind==='corner'),false);assert.equal(api.api(m,fixture,undefined,[],1).coverage,false);
});

test('goal technique event types are accepted while goal kicks and shot commentary cannot invent goals or corners',()=>{
 const d=summary();d.keyEvents=[event('header','goal---header',"70'"),event('kick','goal-kick',"71'"),{...event('shot','attempt-missed',"72'"),text:'Following a corner. No goal.'}];const r=api.espn(m,matched,d,1);assert.equal(r.events.length,1);assert.equal(r.events[0].kind,'goal');
});
test('booked-player substitution markers require the same team, player and a later confirmed exit',()=>{
 const yellow=(name,id,minute=42)=>({kind:'yellow',side:'home',period:1,order:minute*60,minute:minute+'′',players:[name],athletes:[{id,name}]}),sub=(name,id,period=2,minute=68,side='home')=>({kind:'sub',side,period,order:minute*60,minute:minute+'′',playerOut:name,playerOutId:id});
 const r=api.bookings({events:[yellow('José Captain','1'),yellow('Twin Name','2'),yellow('Name Only',null),yellow('Earlier Exit','4'),sub('Jose Captain','1'),sub('Twin Name','9'),sub('Name Only',null),sub('Earlier Exit','4',1,30),sub('Twin Name','2',2,70,'away')]});
 assert.equal(r.home.length,4);assert.equal(r.home[0].substituted,true);assert.equal(r.home[0].offAt,'68′');assert.equal(r.home[1].substituted,false);assert.equal(r.home[2].substituted,true);assert.equal(r.home[3].substituted,false);
});
test('ESPN participant IDs survive commentary deduplication so later substitution matching does not rely on initials',()=>{
 const d=summary(),card=event('card','yellow-card',"42'",1);card.participants=[{athlete:{id:'77',displayName:'Full Name'}}];const sub=event('sub','substitution',"68'");sub.participants=[{athlete:{id:'88',displayName:'Fresh Player'}},{athlete:{id:'77',displayName:'Full Name'}}];
 d.keyEvents=[card,sub];d.commentary=[{text:'Full Name is shown the yellow card.',play:{...card,participants:[{athlete:{displayName:'Full Name'}}]}},{text:'Substitution, LASK. Fresh Player replaces Full Name.',play:{...sub,participants:[{athlete:{displayName:'Fresh Player'}},{athlete:{displayName:'Full Name'}}]}}];
 const result=api.espn(m,matched,d,1),booked=api.bookings(result).away[0];assert.equal(booked.id,'77');assert.equal(booked.substituted,true);assert.equal(booked.offAt,'68′');
});
test('announced added time comes from explicit official commentary, keeps halves separate and never guesses from an elapsed +clock',()=>{
 const r=api.addedTime([{text:'Fourth official has announced 0 minutes of added time.',time:{displayValue:"45'"}},{text:'Fourth official has announced 5 minutes of added time.',time:{displayValue:"90'"}},{text:'Fourth official has announced 99 minutes of added time.',time:{displayValue:"90'"}},{text:'90+7',time:{displayValue:"90+7'"}}]);assert.equal(r[1],0);assert.equal(r[2],5);assert.equal(api.addedTime([{text:'Five minutes played',time:{displayValue:"90+5'"}}])[2],undefined);
});
test('Kalshi significant events fill a partial card timeline immediately; verified game_stats adds corners and separate player exits without fabricated substitution pairs',()=>{
 const m={title:'Home vs Away',details:{home_team_id:'h',away_team_id:'a'}},details={home_significant_events:[{event_type:'yellow_card',player:'Booked Player',time:"42'"}],away_significant_events:[]};
 const basic=api.kalshi(m,details,null,1);assert.equal(basic.ok,true);assert.equal(basic.coverage,false);assert.equal(basic.events[0].kind,'yellow');assert.equal(basic.totals.away.yellow,null);assert.equal(basic.totals.home.corners,null);
 const stats={pbp:{periods:[{home_team_id:'h',away_team_id:'a',period_number:1,events:[{type:'soccer_event',event_type:'yellow_card',id:'y',competitor:'home',match_time:42,stoppage_time:0,player_name:'Booked Player'}]},{home_team_id:'h',away_team_id:'a',period_number:2,events:[{type:'soccer_event',event_type:'corner_kick',id:'c',competitor:'away',match_time:67},{type:'soccer_event',event_type:'substitution_out',id:'s',competitor:'home',match_time:68,player_name:'Booked Player'},{type:'soccer_event',event_type:'substitution_in',id:'s2',competitor:'home',match_time:68,player_name:'Fresh Player'},{type:'soccer_event',event_type:'yellow_card',id:'foreign',competitor:'unknown',match_time:69,player_name:'Unknown'}]}]}};
 const full=api.kalshi(m,details,stats,2);assert.equal(full.coverage,true);assert.equal(full.events.length,4);assert.equal(full.totals.home.yellow,1);assert.equal(full.totals.away.yellow,0);assert.equal(full.totals.away.corners,1);assert.equal(api.bookings(full).home[0].offAt,'68′');assert.equal(full.events.find(e=>e.playerOut).playerIn,undefined);
 const wrong=structuredClone(stats);wrong.pbp.periods[1].away_team_id='foreign';const rejected=api.kalshi(m,details,wrong,3);assert.equal(rejected.coverage,false);assert.equal(rejected.events.length,1);
});
test('ESPN shot totals and possession use verified home/away team IDs, preserve real zeros and reject inconsistent on-target counts',()=>{
 const d=summary();d.boxscore.teams=[{team:{id:'2980'},statistics:[{name:'shotsOnTarget',displayValue:'3'},{name:'totalShots',displayValue:'15'},{name:'possessionPct',displayValue:'58'}]},{team:{id:'4411'},statistics:[{name:'shotsOnTarget',displayValue:'0'},{name:'totalShots',displayValue:'9'},{name:'possessionPct',displayValue:'42'}]},{team:{id:'foreign'},statistics:[{name:'shotsOnTarget',displayValue:'99'}]}];
 const r=api.espn(m,matched,d,Date.now());assert.equal(r.stats.home.onTarget,3);assert.equal(r.stats.away.onTarget,0);assert.equal(r.stats.home.shots,15);assert.equal(r.stats.home.possession,58);assert.equal(api.completeStats(r),true);
 d.boxscore.teams[0].statistics[0].displayValue='16';d.boxscore.teams[1].statistics[2].displayValue='—';const invalid=api.espn(m,matched,d,1);assert.equal(invalid.stats.home.onTarget,null);assert.equal(invalid.stats.away.possession,null);assert.equal(api.completeStats(invalid),false);
});
test('automatic metric fallbacks use complete paired snapshots, prefer fresh data and never invent missing possession',()=>{
 const now=1000000,make=(source,stats,extra={})=>({ok:true,source,at:now,stats,...extra}),a=make('ESPN',{home:{onTarget:2,shots:8,possession:55},away:{onTarget:1,shots:4,possession:null}}),b=make('API-Football',{home:{onTarget:3,shots:9,possession:52},away:{onTarget:2,shots:5,possession:48}});
 const rows=api.pickStats([a,b],now);assert.equal(rows.onTarget.source,'ESPN');assert.equal(rows.possession.source,'API-Football');assert.equal(rows.possession.away,48);
 assert.equal(api.pickStats([{...a,stale:true},b],now).onTarget.source,'API-Football');assert.equal(api.pickStats([a],now).possession.away,null);assert.equal(api.pickStats([make('Bad',{home:{onTarget:true,possession:101},away:{onTarget:-1,possession:'bad'}})],now).onTarget,undefined);
});
test('API-Football stats-only normalization accepts shots and percentages and rejects unrelated teams',()=>{
 const f={teams:{home:{id:1,name:'Bodo'},away:{id:2,name:'LASK'}}},stats=[{team:{id:1},statistics:[{type:'Shots on Goal',value:4},{type:'Total Shots',value:10},{type:'Ball Possession',value:'63.5%'}]},{team:{id:2},statistics:[{type:'Shots on Goal',value:1},{type:'Total Shots',value:5},{type:'Ball Possession',value:'36.5%'}]},{team:{id:9},statistics:[{type:'Shots on Goal',value:99}]}];
 const r=api.api(m,f,undefined,stats,1);assert.equal(r.stats.home.possession,63.5);assert.equal(r.stats.away.onTarget,1);assert.equal(r.stats.home.onTarget,4);assert.equal(r.coverage,false);assert.equal(api.completeStats(r),true);
});
test('confirmed ESPN lineups preserve starting and on-field player IDs, scorer exits and dismissals without treating unused bench players as active',()=>{
 const d=summary();d.rosters=[{team:{id:'2980'},roster:Array.from({length:13},(_,i)=>({athlete:{id:String(i+1),displayName:'Player '+i},starter:i<11,subbedOut:i===0,subbedIn:i===11,stats:[{name:'totalGoals',value:i===0?1:0},{name:'redCards',value:i===1?1:0}]}))}];
 const r=api.espn(m,matched,d,1);assert.equal(r.lineups.home.players.filter(p=>p.onPitch).length,10);assert.equal(r.lineups.home.players[0].off,true);assert.equal(r.lineups.home.players[0].goals,1);assert.equal(r.lineups.home.players[12].onPitch,false);assert.equal(r.lineups.away,undefined);
 d.rosters[0].roster[12].athlete.id='1';assert.equal(api.espn(m,matched,d,1).lineups.home,undefined);
});
test('official announcement wording variants are parsed without turning elapsed stoppage clocks into announced minutes',()=>{
 const d=api.addedTime([{text:'Fourth official indicates a minimum of 7 minutes of stoppage time.',period:{number:2}},{text:'There will be 3 additional minutes.',period:{number:1}}]);assert.equal(d[2],7);assert.equal(d[1],3);assert.deepEqual(Object.keys(api.addedTime([{text:'Goal at 90+7',period:{number:2}}])),[]);
});
