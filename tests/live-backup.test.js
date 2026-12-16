import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const read=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
const time=Date.parse('2026-11-23T17:00:00Z');
const milestone={id:'match',type:'soccer_tournament_multi_leg',title:'Al Ain vs Esteghlal',start_date:'2026-11-23T16:00:00Z',details:{league:'AFC Champions League',main_game_event_ticker:'KXAFCCLGAME-TEST'}};
function event({homeScore='1',awayScore='0',clock="50'",period=2,state='in',completed=false,id='123',date=milestone.start_date}={}){return {id,date,competitions:[{status:{displayClock:clock,period,type:{state,completed,name:state==='post'?'STATUS_FULL_TIME':'STATUS_IN_PROGRESS',description:'In Progress',detail:clock}},competitors:[{homeAway:'away',score:awayScore,team:{id:'22',location:'Esteghlal FC',displayName:'Esteghlal FC'}},{homeAway:'home',score:homeScore,team:{id:'11',location:'Al Ain',displayName:'Al Ain'}}]}]};}
const data=e=>({leagues:[{slug:'afc.champions'}],events:Array.isArray(e)?e:[e]});
test('NHL backup history uses the verified ending-year season from the scoreboard, not the calendar starting year',async()=>{
 const s=setup(()=>{}),m={...milestone,type:'hockey_match',title:'Winnipeg at Boston',details:{league:'NHL',season_year:2026}},e=event();e.competitions[0].status={displayClock:'10:00',period:2,type:{state:'in',completed:false}};e.competitions[0].competitors=[{homeAway:'home',score:'1',team:{id:'11',location:'Boston'}},{homeAway:'away',score:'1',team:{id:'22',location:'Winnipeg'}}];
 const board={leagues:[{slug:'nhl',season:{year:2027,startDate:'2026-09-01',endDate:'2027-07-01'}}],events:[e]},store={};let historyCalls=0;
 const engine=s.api.create({fetch:async()=>response(board),storage:{get:async()=>store,set:async v=>Object.assign(store,v)},now:()=>time,historyResource:async(provider,key,url,opt)=>{historyCalls++;assert.match(url,/season=2027$/);const id=/teams\/(\d+)/.exec(url)[1];return {at:time,data:opt.parse(JSON.stringify({team:{id},season:{year:2027},events:[{id:'past',date:'2026-11-01',competitions:[{status:{type:{state:'post',completed:true}},competitors:[{team:{id:'11',displayName:'Boston'},score:'2'},{team:{id:'22',displayName:'Winnipeg'},score:'1'}]}]}]}))};}});
 assert.equal((await engine.compare(m)).ok,true);assert.equal(historyCalls,2);
});
test('one missing ESPN team history does not discard the verified opponent history',async()=>{
 const s=setup(()=>response(data(event()))),store={},historyResource=async(provider,key,url,opt)=>{
   if(url.includes('/teams/22/'))throw Error('Missing history');
   return {at:time,data:opt.parse(JSON.stringify({team:{id:'11'},season:{year:2026},events:[{id:'past',date:'2026-11-01T12:00Z',competitions:[{status:{type:{state:'post',completed:true}},competitors:[{team:{id:'11',displayName:'Al Ain'},score:'2'},{team:{id:'22',displayName:'Esteghlal FC'},score:'0'}]}]}]}))};
 };
 const engine=s.api.create({fetch:async()=>response(data(event())),storage:{get:async()=>store,set:async v=>Object.assign(store,v)},now:()=>time,historyResource});
 const r=await engine.compare(milestone);assert.equal(r.ok,true);assert.equal(r.partial,true);assert.equal(r.teams[0].played,1);assert.equal(r.teams[1].played,0);assert.equal(r.teams[1].averageFor,null);
});

test('European fallback matches all 36 captured fixtures with competition-scoped spellings and rejects unsafe joins',()=>{
 const {api}=setup(()=>{}),groups=JSON.parse(readFileSync(new URL('fixtures/espn-europe-nov26.json',import.meta.url),'utf8'));
 for(const [league,{milestones,board}] of Object.entries(groups)){
   assert.equal(milestones.length,18);
   for(const m of milestones){
     const matched=api.matchEvent(m,board);assert.ok(matched,m.title);assert.equal(api.plan(m).league,board.leagues[0].slug);
     assert.equal(api.matchEvent({...m,title:m.title.replace(' vs ',' Youth vs ')},board),null);
     assert.equal(api.matchEvent({...m,start_date:'2026-11-27T17:45:00Z'},board),null);
     assert.equal(api.matchEvent(m,{...board,events:[matched.event,matched.event]}),null);
   }
   const m=milestones[0],other=league==='Europa League'?'Conference League':'Europa League';
   assert.equal(api.matchEvent({...m,details:{...m.details,league:other}},board),null);
 }
});

test('new domestic feed plans reuse the existing provider paths and shared league date caches',async()=>{
 const {api,engine,calls}=setup(()=>response({leagues:[{slug:'ger.2'}],events:[]}));
 for(const [league,slug] of Object.entries({'Saudi Pro League':'ksa.1','Australia A League':'aus.1','Bundesliga 2':'ger.2','Belgian Pro League':'bel.1','Liga MX':'mex.1','Argentina Primera Division':'arg.1','Ecuador LigaPro':'ecu.1','Liga Portugal':'por.1'})){
   assert.equal(api.plan({...milestone,details:{league}}).path,'soccer/'+slug);
 }
 const m={...milestone,details:{league:'Bundesliga 2'}};
 await Promise.all([engine.getMatch(m),engine.getMatch({...m,id:'second'})]);assert.equal(calls.length,1);
 await engine.getMatch(m);assert.equal(calls.length,1);
});
function setup(handler,stored={}){const c=vm.createContext({URLSearchParams,AbortSignal,console});for(const f of ['sports.js','context.js','live-backup.js'])vm.runInContext(read(f),c);let now=time;const calls=[];const storage={get:async()=>structuredClone(stored),set:async v=>Object.assign(stored,structuredClone(v))};const fetch=async(url,options)=>{calls.push({url,options});return handler(url,options);};const opts={fetch,storage,now:()=>now};return {c,api:c.MatchdayLiveBackup,engine:c.MatchdayLiveBackup.create(opts),calls,stored,advance:ms=>now+=ms,restart:()=>c.MatchdayLiveBackup.create(opts)};}
const response=(payload,status=200,headers={})=>({ok:status===200,status,headers:{get:n=>headers[n]||null},json:async()=>structuredClone(payload)});
function primary(c,home=0,minute=45){return c.MatchdaySports.normalize(milestone,{details:{status:'live',time:minute+"'",half:minute<=45?'1st':'2nd',home_same_game_score:home,away_same_game_score:0}},time);}
test('backup matches exact league, both teams and kickoff; rejects ambiguity, reversed sides, missing identities and unsupported sports',()=>{
 const {api}=setup(()=>{});assert.equal(api.plan({...milestone,start_date:'2026-11-24T01:15:00Z'}).date,'20261123');assert.equal(api.plan({...milestone,details:{league:'Egyptian Premier League'}}),null);assert.equal(api.plan({...milestone,type:'basketball_game'}),null);assert.equal(api.plan({...milestone,type:'tennis_tournament_singles'}),null);
 assert.equal(api.matchEvent(milestone,data(event())).event.id,'123');assert.equal(api.matchEvent({...milestone,title:'Al Ain Youth vs Esteghlal'},data(event())),null);assert.equal(api.matchEvent(milestone,data([event(),event({id:'456'})])),null);assert.equal(api.matchEvent(milestone,data(event({date:'2026-11-23T18:00:00Z'}))),null);assert.equal(api.matchEvent({...milestone,title:'Esteghlal vs Al Ain'},data(event())),null);
});
test('backup selects the board further into the game, accepts score corrections, and pauses estimates on unresolved disagreement',()=>{
 const {api,c}=setup(()=>{}),first=primary(c);const newer=api.board(milestone,api.matchEvent(milestone,data(event())),time);const picked=api.choose(first,newer);assert.equal(picked.score,'1 – 0');assert.equal(picked.total,1);assert.equal(picked.scoreSource,'ESPN');assert.equal(picked.remaining,2400);assert.ok(c.MatchdaySports.scoringPace(picked,null,time));
 const conflict=api.choose(primary(c,0,50),newer);assert.equal(conflict.scoreConflict,true);assert.match(conflict.scoreNote,/Kalshi 0 – 0; ESPN 1 – 0/);assert.equal(c.MatchdaySports.scoringPace(conflict,null,time),null);
 const correction=api.board(milestone,api.matchEvent(milestone,data(event({homeScore:'0',clock:"55'"}))),time);assert.equal(api.choose(primary(c,1,50),correction).score,'0 – 0');assert.equal(api.choose(primary(c,2,60),newer).score,'2 – 0');assert.equal(api.choose(first,{...newer,stalled:true}),first);
});
test('missing and invalid backup scores are withheld; finished backup conflicts do not independently end the Kalshi game',()=>{
 const {api,c}=setup(()=>{});for(const value of [null,undefined,'','garbage','-1']){const e=event();e.competitions[0].competitors[1].score=value;assert.equal(api.board(milestone,api.matchEvent(milestone,data(e)),time),null);}
 const end=api.board(milestone,api.matchEvent(milestone,data(event({state:'post',completed:true}))),time);const chosen=api.choose(primary(c),end);assert.equal(chosen.live,true);assert.equal(chosen.scoreConflict,true);
});
test('away-at-home football mapping preserves title score order and remaining time',()=>{
 const {api}=setup(()=>{}),m={id:'nfl',type:'football_game',title:'CIN Bengals at WAS Commanders',start_date:milestone.start_date,details:{league:'NFL',main_game_event_ticker:'KXNFLGAME-TEST'}};
 const e=event();e.competitions[0].status={displayClock:'2:00',period:4,type:{state:'in',completed:false}};e.competitions[0].competitors=[{homeAway:'home',score:'17',team:{id:'28',abbreviation:'WSH'}},{homeAway:'away',score:'20',team:{id:'4',abbreviation:'CIN'}}];const b=api.board(m,api.matchEvent(m,{events:[e]}),time);assert.equal(b.game.score,'20 – 17');assert.equal(b.game.total,37);assert.equal(b.game.remaining,120);
});
test('league/date boards share requests, respect cache expiry and use no credentials; errors never apply cached old scores',async()=>{
 let fail=false;const s=setup(()=>fail?response({},503):response(data(event())));const second={...milestone,id:'other'};
 const maps=new Map([[milestone.id,primary(s.c)],[second.id,primary(s.c)]]);const r=await s.engine.enrich([milestone,second],maps);assert.equal(r.get(milestone.id).score,'1 – 0');assert.equal(s.calls.length,1);assert.equal(s.calls[0].options.credentials,'omit');assert.equal(s.calls[0].options.cache,'no-store');assert.match(s.calls[0].url,/dates=20261123/);
 await s.engine.enrich([milestone],maps);assert.equal(s.calls.length,1);s.advance(26000);fail=true;const failed=await s.engine.enrich([milestone],maps);assert.equal(failed.get(milestone.id).score,'0 – 0');assert.equal(s.calls.length,2);
});
test('rate limit cooldown survives restarts, frozen running boards are withheld, and wrong league responses are rejected',async()=>{
 const limited=setup(()=>response({},429,{'Retry-After':'120'}));await assert.rejects(limited.engine.getMatch(milestone),/unavailable/);await assert.rejects(limited.restart().getMatch(milestone),/cooling/);assert.equal(limited.calls.length,1);
 const s=setup(()=>response(data(event())));await s.engine.getMatch(milestone);s.advance(181000);assert.equal((await s.restart().getMatch(milestone)).stalled,true);
 const wrong=setup(()=>response({leagues:[{slug:'eng.1'}],events:[event()]}));await assert.rejects(wrong.engine.getMatch(milestone),/coverage/);
});
test('keyless comparison uses matched team IDs, only completed history, and keeps one team’s perspective',async()=>{
 const s=setup(()=>response(data(event()))),historyCalls=[];
 const historyResource=async(provider,key,url,options)=>{historyCalls.push(url);const id=/teams\/(\d+)/.exec(url)[1];const raw={team:{id},season:{year:2026},events:[{id:'past',date:'2026-11-01T16:00:00Z',competitions:[{status:{type:{state:'post',completed:true}},competitors:[{team:{id:'11',displayName:'Al Ain'},score:{value:4}},{team:{id:'22',displayName:'Esteghlal FC'},score:{value:1}}]}]},{id:'current',date:milestone.start_date,competitions:[{status:{type:{state:'in',completed:false}},competitors:[]}]}]};return {data:options.parse(JSON.stringify(raw)),at:time};};
 const store={};const engine=s.api.create({fetch:async()=>response(data(event())),storage:{get:async()=>store,set:async v=>Object.assign(store,v)},now:()=>time,historyResource});const result=await engine.compare(milestone);assert.equal(result.ok,true);assert.equal(result.teams[0].played,1);assert.equal(result.teams[0].record,'1–0–0');assert.equal(result.teams[1].record,'0–0–1');assert.equal(result.teams[0].averageFor,4);assert.equal(result.teams[1].averageFor,1);assert.equal(historyCalls.length,2);assert.equal(result.teams[0].injuries,null);
});
test('ESPN red cards survive slim caching and a score-source switch without double counting or wrong-team attribution',()=>{
 const {api,c}=setup(()=>{}),e=event();e.competitions[0].details=[{id:'red',redCard:true,team:{id:'11'},clock:{displayValue:"18'"},athletesInvolved:[{displayName:'Player One'}]},{redCard:false,type:{text:'Yellow Card'},team:{id:'22'}},{redCard:true,team:{id:'unrelated'},clock:{displayValue:"20'"}}];
 const cached=api.slim(data(e),'afc.champions'),b=api.board(milestone,api.matchEvent(milestone,cached),time);assert.equal(b.game.redCards.home.length,1);assert.equal(b.game.redCards.away.length,0);assert.equal(b.game.redCards.home[0].source,'ESPN');
 const base=primary(c);base.redCards={home:[{player:'Player One',time:"18'",affectsPlayers:true,source:'Kalshi'}],away:[]};
 const picked=api.choose(base,b);assert.equal(picked.redCards.home.length,1);
 const noCards={...b,game:{...b.game,redCards:{home:[],away:[]}}};assert.equal(api.choose(base,noCards).redCards.home.length,1);
 const conflict=api.choose({...base,remaining:b.game.remaining,elapsedMinutes:b.game.elapsedMinutes},b);assert.equal(conflict.scoreConflict,true);assert.equal(conflict.redCards.home.length,1);
});
test('AFC Elite free board maps Daejeon Hana Citizen exactly and keeps Elite/Two and domestic Chinese competitions separate',()=>{
 const {api}=setup(()=>{}),m={...milestone,title:'Daejeon Citizen vs Beijing Guoan',start_date:'2026-11-24T10:00:00Z',details:{league:'AFC Champions League Elite'}};
 const e=event({date:m.start_date});e.competitions[0].competitors=[{homeAway:'home',score:'0',team:{id:'133171',displayName:'Daejeon Hana Citizen FC'}},{homeAway:'away',score:'0',team:{id:'2052',displayName:'Beijing Guoan'}}];
 assert.ok(api.matchEvent(m,{leagues:[{slug:'afc.champions'}],events:[e]}));assert.equal(api.matchEvent({...m,details:{league:'AFC Champions League Two'}},{leagues:[{slug:'afc.champions'}],events:[e]}),null);
 assert.equal(api.plan({...m,details:{league:'Chinese Super League'}}).league,'chn.1');assert.equal(api.plan({...m,details:{league:'Japan J2 League'}}),null);
});
test('Bodoe/Glimt–LASK resolves verified Bodo/Glimt and LASK Linz IDs and returns all four recorded completed Champions League results',async()=>{
 const s=setup(()=>{}),m={id:'bodoe',type:'soccer_tournament_multi_leg',title:'Bodoe/Glimt vs LASK',start_date:'2026-11-24T17:45:00Z',details:{league:'Champions League'}};
 const e={id:'401915380',date:m.start_date,competitions:[{status:{period:1,displayClock:"20'",type:{state:'in',completed:false}},competitors:[{homeAway:'home',score:'0',team:{id:'2980',displayName:'Bodo/Glimt'}},{homeAway:'away',score:'0',team:{id:'4411',displayName:'LASK Linz'}}]}]};
 const ids=[],historyResource=async(provider,key,url,options)=>{const id=/teams\/(\d+)/.exec(url)[1];ids.push(id);return {at:Date.parse('2026-11-24T18:00:00Z'),data:options.parse(readFileSync(new URL(`fixtures/espn-champions-team-${id}.json`,import.meta.url),'utf8'))};},store={};
 const engine=s.api.create({now:()=>Date.parse('2026-11-24T18:00:00Z'),storage:{get:async()=>store,set:async v=>Object.assign(store,v)},fetch:async()=>response({leagues:[{slug:'uefa.champions'}],events:[e]}),historyResource});
 const r=await engine.compare(m);assert.equal(r.ok,true);assert.deepEqual(ids,['2980','4411']);assert.equal(r.teams[0].played,4);assert.equal(r.teams[0].record,'1–1–2');assert.equal(r.teams[1].played,4);assert.equal(r.teams[1].record,'2–0–2');assert.equal(r.teams[0].averageFor,1);assert.equal(r.teams[1].averageFor,2.5);assert.equal(r.teams[0].recent.length,4);
 assert.equal(s.c.MatchdayContext.identity('FK Bodø/Glimt'),s.c.MatchdayContext.identity('Bodoe/Glimt'));assert.equal(s.c.MatchdayContext.identity('LASK Linz'),s.c.MatchdayContext.identity('LASK'));assert.notEqual(s.c.MatchdayContext.identity('Bodo/Glimt Women'),s.c.MatchdayContext.identity('Bodoe/Glimt'));
});
test('expanded soccer timelines share requests, validate identity and keep old events during failures without refreshing their timestamp',async()=>{
 let failed=false;const s=setup(url=>url.includes('/summary?')?failed?response({},503):response({header:{id:'123',league:{slug:'afc.champions'},competitions:[{id:'123',date:milestone.start_date,competitors:[{homeAway:'home',team:{id:'11',displayName:'Al Ain'}},{homeAway:'away',team:{id:'22',displayName:'Esteghlal FC'}}]}]},keyEvents:[{id:'yellow',type:{type:'yellow-card'},clock:{displayValue:"50'"},period:{number:2},team:{id:'11'}}]}):response(data(event())));
 vm.runInContext(read('soccer-events.js'),s.c);
 const [a,b]=await Promise.all([s.engine.timeline(milestone),s.engine.timeline(milestone)]);assert.equal(a.events.length,1);assert.equal(a.at,b.at);assert.equal(s.calls.length,2);assert.equal(s.calls[1].options.credentials,'omit');
 await s.restart().timeline(milestone);assert.equal(s.calls.length,2);s.advance(30000);failed=true;const old=await s.engine.timeline(milestone);assert.equal(old.stale,true);assert.equal(old.at,a.at);assert.equal(old.events[0].kind,'yellow');
});
test('summary 429 cooldown persists and applies to scoreboards and timelines together',async()=>{
 const s=setup(url=>url.includes('/summary?')?response({},429,{'Retry-After':'120'}):response(data(event())));vm.runInContext(read('soccer-events.js'),s.c);
 await assert.rejects(s.engine.timeline(milestone));const n=s.calls.length;s.advance(30000);await assert.rejects(s.restart().timeline(milestone),/cooling/);assert.equal(s.calls.length,n);
});
test('Norwich City alias resolves Norwich vs QPR while requiring the same league and kickoff',()=>{
 const {api}=setup(()=>{}),m={...milestone,title:'Norwich vs QPR',details:{league:'EFL Championship'}};
 const e=event();e.competitions[0].competitors=[{homeAway:'home',score:'1',team:{id:'381',displayName:'Norwich City'}},{homeAway:'away',score:'1',team:{id:'334',displayName:'Queens Park Rangers'}}];
 assert.ok(api.matchEvent(m,{leagues:[{slug:'eng.2'}],events:[e]}));assert.equal(api.matchEvent(m,{leagues:[{slug:'eng.1'}],events:[e]}),null);e.date='2026-11-23T20:00Z';assert.equal(api.matchEvent(m,{leagues:[{slug:'eng.2'}],events:[e]}),null);
});
test('season personnel uses fixed matched-team roster endpoints, validates team/season and preserves missing stats',async()=>{
 const {api}=setup(()=>{}),calls=[],store={};let wrong=false;
 const historyResource=async(provider,key,url,options)=>{calls.push({provider,url,ttl:options.ttl});return {at:time,data:options.parse(JSON.stringify({team:{id:wrong?'99':'11'},season:{year:2026},athletes:[{id:'1',displayName:'Scorer',statistics:{splits:{categories:[{stats:[{name:'appearances',value:12},{name:'subIns',value:3},{name:'totalGoals',value:6}]}]}}},{id:'2',displayName:'Unknown'}]}))};};
 const engine=api.create({storage:{get:async()=>store,set:async v=>Object.assign(store,v)},now:()=>time,fetch:async()=>{},historyResource}),live={ok:true,source:'ESPN',lineups:{home:{teamId:'11'}}};
 const r=await engine.personnel(milestone,live);assert.equal(r.teams.home.players[0].starts,9);assert.equal(r.teams.home.players[0].assists,null);assert.equal(r.teams.home.players[1].appearances,null);assert.match(calls[0].url,/teams\/11\/roster\?season=2026$/);assert.equal(calls[0].provider,'espn-roster');assert.equal(calls[0].ttl,6*3600000);
 wrong=true;await assert.rejects(engine.personnel(milestone,live),/roster mismatch/);assert.equal(await engine.personnel(milestone,{...live,stale:true}),null);
});
test('additional match summaries require verified competition, both teams and kickoff before any stats or injuries are accepted',async()=>{
 const s=setup(()=>{}),m={...milestone,title:'Away at Home',type:'hockey_match',details:{league:'NHL'}},e=event({date:m.start_date});e.competitions[0].competitors=[{homeAway:'home',score:'1',team:{id:'11',displayName:'Home'}},{homeAway:'away',score:'0',team:{id:'22',displayName:'Away'}}];let foreign=false;
 const historyResource=async(provider,key,url,options)=>({at:time,url,data:options.parse(JSON.stringify({header:{id:'123',league:{slug:'nhl'},competitions:[{id:'123',date:m.start_date,competitors:[{homeAway:'home',team:{id:foreign?'99':'11'}},{homeAway:'away',team:{id:'22'}}]}]},boxscore:{teams:[]},injuries:[],plays:[]}))});
 const engine=s.api.create({fetch:async()=>response({leagues:[{slug:'nhl'}],events:[e]}),storage:{get:async()=>({}),set:async()=>{}},now:()=>time,historyResource});assert.ok(await engine.details(m));foreign=true;await assert.rejects(engine.details(m),/team mismatch/);
});
test('Sabah Masazir resolves Sabah FK only in the verified UEFA competition, date and opponent',()=>{
 const {api}=setup(()=>{}),m={...milestone,title:'Sabah Masazir vs Barcelona',start_date:'2026-11-25T17:45:00Z',details:{league:'Champions League'}};
 const e={id:'401915378',date:m.start_date,competitions:[{competitors:[{homeAway:'home',score:'0',team:{id:'21922',displayName:'Sabah FK',shortDisplayName:'Sabah'}},{homeAway:'away',score:'1',team:{id:'83',displayName:'Barcelona'}}]}]};
 assert.ok(api.matchEvent(m,{leagues:[{slug:'uefa.champions'}],events:[e]}));
 assert.equal(api.matchEvent({...m,title:'Sabah Women vs Barcelona'},{leagues:[{slug:'uefa.champions'}],events:[e]}),null);
 assert.equal(api.matchEvent({...m,start_date:'2026-11-25T20:00:00Z'},{leagues:[{slug:'uefa.champions'}],events:[e]}),null);
 assert.equal(api.matchEvent({...m,details:{league:'EPL'}},{leagues:[{slug:'eng.1'}],events:[e]}),null);
});
test('PSG–Roma public fixture resolves both provider aliases and returns all four completed competition results',async()=>{
 const {api}=setup(()=>{}),m={id:'psg-roma',type:'soccer_tournament_multi_leg',title:'PSG vs Roma',start_date:'2026-11-25T20:00:00Z',details:{league:'Champions League'}};
 const board={...JSON.parse(readFileSync(new URL('fixtures/espn-psg-roma-board.json',import.meta.url),'utf8')),leagues:[{slug:'uefa.champions'}]};
 assert.equal(api.matchEvent(m,board).event.id,'401915374');
 assert.equal(api.matchEvent({...m,title:'PSG Women vs Roma'},board),null);assert.equal(api.matchEvent({...m,details:{league:'Serie A'}},board),null);
 const ids=[],store={},engine=api.create({fetch:async()=>response(board),storage:{get:async()=>store,set:async v=>Object.assign(store,v)},now:()=>Date.parse('2026-11-25T20:30:00Z'),historyResource:async(provider,key,url,opt)=>{const id=/teams\/(\d+)/.exec(url)[1];ids.push(id);return {at:Date.parse('2026-11-25T20:30:00Z'),data:opt.parse(readFileSync(new URL(`fixtures/espn-champions-team-${id}.json`,import.meta.url),'utf8'))};}});
 const r=await engine.compare(m);assert.equal(r.ok,true);assert.deepEqual(ids,['160','104']);assert.equal(r.teams[0].played,4);assert.equal(r.teams[0].record,'4–0–0');assert.equal(r.teams[0].scored,20);assert.equal(r.teams[1].played,4);assert.equal(r.teams[1].record,'1–1–2');assert.equal(r.teams[1].scored,10);
});
test('large timeline caches are bounded before saving without refetching an unrelated fresh board',async()=>{
 const timelines=Object.fromEntries(Array.from({length:30},(_,i)=>['old-'+i,{at:time-i*1000,events:[{text:'x'.repeat(25000)}]}]));
 const s=setup(()=>response(data(event())),{matchdayLiveBackup:{timelines}});await s.engine.getMatch(milestone);
 assert.ok(JSON.stringify(s.stored.matchdayLiveBackup).length*2<=1200000);const n=s.calls.length;await s.restart().getMatch(milestone);assert.equal(s.calls.length,n);
});

test('cached backup selection makes no request, preserves original source age and rejects expired or wrong fixtures',async()=>{
 let calls=0;const s=setup(()=>{calls++;return response(data(event()));});const primary=new Map([['match',s.c.MatchdaySports.normalize(milestone,{details:{status:'live',half:'2nd',time:"45'",home_same_game_score:0,away_same_game_score:0}},time)]]);
 await s.engine.enrich([milestone],primary);const before=calls,cached=await s.engine.cached([milestone],primary);assert.equal(calls,before);assert.equal(cached.get('match').score,'1 – 0');assert.equal(cached.get('match').receivedAt,time);assert.equal((await s.engine.cached([{...milestone,start_date:'2026-11-01T12:00Z'}],primary)).get('match').score,'0 – 0');
});

test('NBA backup selects basketball/nba and matches abbreviations with regulation clock parity',()=>{
 const {api}=setup(()=>{}),m={...milestone,type:'basketball_game',title:'DEN Nuggets at DET Pistons',details:{league:'NBA',main_game_event_ticker:'KXNBAGAME-TEST'}};
 const p=api.plan(m);assert.equal(p.path,'basketball/nba');
 const e={id:'123',date:m.start_date,competitions:[{status:{displayClock:'6:00',period:3,type:{state:'in',name:'STATUS_IN_PROGRESS'}},competitors:[{homeAway:'home',score:'70',team:{id:'11',abbreviation:'DET',displayName:'Detroit Pistons'}},{homeAway:'away',score:'65',team:{id:'22',abbreviation:'DEN',displayName:'Denver Nuggets'}}]}]};
 const match=api.matchEvent(m,{leagues:[{slug:'nba'}],events:[e]});assert.ok(match);const b=api.board(m,match,time);assert.equal(b.game.remaining,1080);assert.equal(b.game.score,'65 – 70');assert.equal(b.game.sport,'basketball');
});
test('Saudi fixture matches Al Suqoor to verified Neom SC, retaining league, kickoff, opposite team and ambiguity guards',()=>{const {api}=setup(()=>{}),m={...milestone,title:'Al Shabab vs AL Suqoor',details:{league:'Saudi Pro League'}},e=event();e.competitions[0].competitors=[{homeAway:'home',score:'0',team:{id:'793',displayName:'Al Shabab'}},{homeAway:'away',score:'0',team:{id:'130899',displayName:'Neom SC'}}];const board={leagues:[{slug:'ksa.1'}],events:[e]};assert.equal(api.matchEvent(m,board).away.team.id,'130899');assert.equal(api.matchEvent(m,{...board,leagues:[{slug:'afc.champions'}]}),null);assert.equal(api.matchEvent(m,{...board,events:[e,e]}),null);const wrong=structuredClone(e);wrong.competitions[0].competitors[0].team.displayName='Other club';assert.equal(api.matchEvent(m,{...board,events:[wrong]}),null);});
