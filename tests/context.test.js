import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../extension/context.js',import.meta.url),'utf8');
function setup(handler,store={},time=Date.parse('2026-11-23T18:00:00Z')) {
  const c=vm.createContext({AbortSignal,Intl,URLSearchParams,console});vm.runInContext(code,c);vm.runInContext(readFileSync(new URL('../extension/soccer-events.js',import.meta.url),'utf8'),c);const calls=[];
  const storage={get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))};
  const fetch=async(url,options)=>{calls.push({url,options});return handler(url,options);};
  return {api:c.MatchdayContext,engine:c.MatchdayContext.create({fetch,storage,now:()=>time}),store,calls,advance:ms=>time+=ms,restart:()=>c.MatchdayContext.create({fetch,storage,now:()=>time})};
}
const response=(body,status=200,headers={})=>({ok:status===200,status,headers:{get:n=>headers[n]||null},text:async()=>typeof body==='string'?body:JSON.stringify(body)});
const soccer={title:'Manchester United vs Arsenal',start_date:'2026-11-23T20:00:00Z',details:{league:'EPL'}};
const csv='Date,HomeTeam,AwayTeam,FTHG,FTAG\n20/11/2026,Man United,Arsenal,2,1\n12/11/2026,Arsenal,Man United,3,0\n';
test('new keyless season-roster requests have a persisted small budget and share cached responses',async()=>{
 const s=setup(()=>response({players:[]}));
 await s.engine.resource('espn-roster','same','https://site.api.espn.com/roster');await s.restart().resource('espn-roster','same','https://site.api.espn.com/roster');assert.equal(s.calls.length,1);
 for(let i=0;i<3;i++)await s.engine.resource('espn-roster','other'+i,'https://site.api.espn.com/roster');
 await assert.rejects(s.restart().resource('espn-roster','fifth','https://site.api.espn.com/roster'),/budget/);assert.equal(s.calls.length,4);
});
test('fresh metered responses survive more than thirty unrelated lookups and restart without consuming another request',async()=>{
 const s=setup(()=>response({value:1}));await s.engine.resource('api-football','kept','https://v3.football.api-sports.io/fixtures');
 for(let i=0;i<40;i++)await s.engine.resource('public-history',String(i),'https://example.test/'+i);
 const before=s.calls.length,used=s.store.matchdayContextQuota['api-football'].dayUsed;
 assert.equal((await s.restart().resource('api-football','kept','https://v3.football.api-sports.io/fixtures')).cached,true);assert.equal(s.calls.length,before);assert.equal(s.store.matchdayContextQuota['api-football'].dayUsed,used);
 s.advance(7*3600000);await s.restart().resource('api-football','kept','https://v3.football.api-sports.io/fixtures');assert.equal(s.calls.length,before+1);
});
test('byte-bounded cache prunes other entries before a fresh metered response and persists safe network-failure retries',async()=>{
 const s=setup(url=>response(url.includes('api-sports')?{value:'kept'}:{value:'x'.repeat(100000)}));await s.engine.resource('api-football','kept','https://v3.football.api-sports.io/fixtures');
 for(let i=0;i<15;i++)await s.engine.resource('public-history',String(i),'https://example.test/'+i);
 assert.ok(Object.keys(s.store.matchdayContextCache).length<16);assert.ok(JSON.stringify(s.store.matchdayContextCache).length*2<2010000);const before=s.calls.length;await s.restart().resource('api-football','kept','https://v3.football.api-sports.io/fixtures');assert.equal(s.calls.length,before);
 const failed=setup(()=>{throw Error('network failure with private-test-token');});await assert.rejects(failed.engine.resource('api-football','failed','https://v3.football.api-sports.io/fixtures'),/network/);
 await assert.rejects(failed.restart().resource('api-football','failed','https://v3.football.api-sports.io/fixtures'),/Try again shortly/);assert.equal(failed.calls.length,1);assert.doesNotMatch(JSON.stringify(failed.store),/private-test-token/);
 failed.advance(120001);await assert.rejects(failed.restart().resource('api-football','failed','https://v3.football.api-sports.io/fixtures'),/network/);assert.equal(failed.calls.length,2);
});
test('CSV and results reject missing scores and ambiguous team mappings, preserve quoted names and reciprocal results',()=>{
 const {api}=setup(()=>{});assert.equal(api.supports({details:{league:'Egyptian Premier League'}},'soccer'),true);assert.equal(api.supports({details:{league:'EPL'}},'soccer'),true);assert.equal(api.supports({},'tennis'),true);const rows=api.csv('Date,HomeTeam,AwayTeam,FTHG,FTAG\r\n"20/11/2026","A, FC",B,2,1\r\n');assert.equal(rows[0].HomeTeam,'A, FC');
 assert.throws(()=>api.csv('A,B\n"broken,B'),/Invalid CSV/);
 const matches=[{date:'2026-11-20',home:'Manchester United FC',away:'Arsenal FC',homeScore:2,awayScore:1},{date:'2026-11-12',home:'Arsenal FC',away:'Manchester United FC',homeScore:3,awayScore:0},{date:'2026-11-22',home:'Manchester United FC',away:'Arsenal FC',homeScore:null,awayScore:1}];
 const teams=api.resultsFor(['Man United','Arsenal'],matches);assert.equal(teams[0].played,2);assert.equal(teams[0].record,'1–0–1');assert.equal(teams[0].averageFor,1);assert.equal(teams[1].averageFor,2);
 assert.throws(()=>api.resultsFor(['Manchester','Arsenal'],matches),/coverage/);
 assert.throws(()=>api.resultsFor(['Man United','Arsenal'],[...matches,{date:'2026-11-01',home:'Man United',away:'Arsenal FC',homeScore:0,awayScore:0}]),/ambiguous/);
});
test('NFL keyless history excludes today and unfinished games, reverses home/away correctly and uses only matching-week injury reports',async()=>{
 const m={title:'CIN Bengals at WAS Commanders',start_date:'2026-11-23T23:00:00Z',details:{season:{year:2026,week:11}}};
 const s=setup(url=>response(url.includes('injuries_')?'season,game_type,team,week,full_name,report_status,report_primary_injury,practice_status\n2026,REG,CIN,11,Player One,Out,Knee,\n2026,REG,WAS,10,Old Report,Out,Knee,\n':'game_id,season,game_type,gameday,away_team,away_score,home_team,home_score\na,2026,REG,2026-11-16,CIN,20,WAS,17\nb,2026,REG,2026-11-17,WAS,10,CIN,10\nc,2026,REG,2026-11-23,CIN,50,WAS,1\nd,2026,REG,2026-11-15,CIN,,WAS,\n'));
 const r=await s.engine.compare(m,'nfl');assert.equal(r.ok,true);assert.equal(r.teams[0].played,2);assert.equal(r.teams[0].record,'1–0–1');assert.equal(r.teams[1].record,'0–1–1');assert.equal(r.teams[0].injuries[0].name,'Player One');assert.equal(r.teams[1].injuries.length,0);assert.match(r.injuryNotice,/daily/);
 await s.engine.compare(m,'nfl');assert.equal(s.calls.length,2);assert.ok(s.calls.every(c=>c.options.credentials==='omit'));assert.equal(Object.keys(s.store.matchdayContextCache).length,2);
});
test('soccer switches to free CSV on 429, caches league-wide, stores cooldown across restarts and never stores API keys with data',async()=>{
 const s=setup(url=>url.includes('api.football-data.org')?response({},429,{'Retry-After':'120'}):response(csv),{matchdayDataKeys:{footballData:'secret-test-token'}});
 const r=await s.engine.compare(soccer,'soccer');assert.equal(r.ok,true);assert.match(r.notice,/quota/);assert.equal(r.sources[0].backup,true);assert.equal(r.teams[0].record,'1–0–1');assert.equal(s.calls[0].options.headers['X-Auth-Token'],'secret-test-token');
 await s.restart().compare(soccer,'soccer');assert.equal(s.calls.length,2);assert.doesNotMatch(JSON.stringify(s.store.matchdayContextCache),/secret-test-token/);assert.doesNotMatch(JSON.stringify(s.store.matchdayContextQuota),/secret-test-token/);
});
test('soccer free CSV works without a key, flags old results and leaves unsupported leagues unavailable',async()=>{
 const s=setup(()=>response(csv.replaceAll('/11/2026','/10/2026')));
 const r=await s.engine.compare(soccer,'soccer');assert.equal(r.ok,true);assert.equal(r.sources[0].stale,true);assert.match(r.notice,/free key/);
 const unsupported=await s.engine.compare({...soccer,details:{league:'Egyptian Premier League'}},'soccer');assert.equal(unsupported.ok,false);assert.match(unsupported.message,/not covered/);assert.equal(s.calls.length,1);
});
test('primary soccer JSON and calendar-year season mapping work; no injuries are inferred from results',async()=>{
 const s=setup(()=>response({matches:[{id:1,status:'FINISHED',utcDate:'2026-11-20T20:00:00Z',homeTeam:{name:'Manchester United FC'},awayTeam:{name:'Arsenal FC'},score:{fullTime:{home:1,away:1}}}]}),{matchdayDataKeys:{footballData:'token'}});
 const r=await s.engine.compare({...soccer,start_date:'2026-03-23T20:00:00Z',details:{league:'Brasileiro Serie A'}},'soccer');assert.equal(r.ok,false);assert.match(s.calls[0].url,/season=2026/);
 const r2=await s.engine.compare(soccer,'soccer');assert.equal(r2.ok,true);assert.equal(r2.teams[0].record,'0–1–0');assert.equal(r2.teams[0].injuries,null);
});
test('college respects monthly free budget and can return cached results without inventing a backup provider',async()=>{
 const m={title:'Alpha at Beta',start_date:'2026-11-23T20:00:00Z',details:{season:{year:2026}}};
 const s=setup(()=>response([{id:1,completed:true,startDate:'2026-11-20T20:00:00Z',homeTeam:'Alpha',awayTeam:'Beta',homePoints:10,awayPoints:20},{id:2,completed:false,startDate:'2026-11-22T20:00:00Z',homeTeam:'Alpha',awayTeam:'Beta',homePoints:null,awayPoints:null}]),{matchdayDataKeys:{cfbd:'college-test-token'}});
 const r=await s.engine.compare(m,'ncaaf');assert.equal(r.ok,true);assert.equal(r.teams[0].record,'0–1');assert.equal(r.teams[0].played,1);assert.equal(s.calls[0].options.headers.Authorization,'Bearer college-test-token');
 s.advance(7*3600000);s.store.matchdayContextQuota.cfbd.monthUsed=950;const cached=await s.restart().compare(m,'ncaaf');assert.equal(cached.ok,true);assert.equal(cached.sources[0].stale,true);assert.match(cached.notice,/cached/);assert.equal(s.calls.length,1);
 const missing=setup(()=>{throw Error('must not call');});assert.match((await missing.engine.compare(m,'ncaaf')).message,/free CollegeFootballData key/);
});
test('NHL failure uses clearly scoped recent games and excludes missing scores and unverified injuries',async()=>{
 const m={title:'Columbus at New Jersey',start_date:'2026-11-24T00:00:00Z',details:{league:'NHL',season_year:2026,away_last_games:[{date:'2026-11-20',points:4,opponent_points:3,winner:true},{date:'2026-11-21',points:null,opponent_points:2}],home_last_games:[{date:'2026-11-20',points:3,opponent_points:4,winner:false}],game_injuries:{fake:[{name:'Unverified injury'}]}}};
 const s=setup(()=>response({},403));const r=await s.engine.compare(m,'hockey');assert.equal(r.ok,true);assert.equal(r.teams[0].played,1);assert.equal(r.teams[0].record,'1–0');assert.equal(r.teams[1].record,'0–1');assert.match(r.notice,/not a full-season/);assert.equal(r.teams[0].injuries,null);
 await s.engine.compare(m,'hockey');assert.equal(s.calls.length,1);
});
test('free request budget uses a sliding minute, deduplicates requests and ages cached failures out',async()=>{
 const s=setup(()=>response({value:1}));await Promise.all(Array.from({length:9},(_,i)=>s.engine.resource('football-data',String(i),'https://api.football-data.org/'+i)));
 await assert.rejects(s.engine.resource('football-data','10','https://api.football-data.org/10'),/budget/);assert.equal(s.calls.length,9);s.advance(60001);await s.engine.resource('football-data','10','https://api.football-data.org/10');assert.equal(s.calls.length,10);
 let fail=false;const c=setup(()=>fail?response({},503):response({value:1}));await Promise.all([c.engine.resource('x','one','https://example.test/'),c.engine.resource('x','one','https://example.test/')]);assert.equal(c.calls.length,1);fail=true;c.advance(7*3600000);assert.equal((await c.engine.resource('x','one','https://example.test/')).stale,true);c.advance(8*86400000);await assert.rejects(c.engine.resource('x','one','https://example.test/'),/unavailable/);
});
test('NHL season history separates overtime losses and ignores unfinished or future games',async()=>{
 const club=abbr=>({teamAbbrev:{default:abbr},placeName:{default:abbr==='CBJ'?'Columbus':'New Jersey'},seasonId:20262027});
 const game=(id,home,away,hs,as,period,state='OFF')=>({id,gameType:2,gameState:state,startTimeUTC:'2026-11-20T00:00:00Z',gameDate:'2026-11-19',homeTeam:{abbrev:home,score:hs},awayTeam:{abbrev:away,score:as},gameOutcome:{lastPeriodType:period}});
 const s=setup(url=>response(url.endsWith('/standings/now')?{standings:[club('CBJ'),club('NJD')]}:{games:[game(1,'CBJ','NJD',3,4,'OT'),game(2,'NJD','CBJ',1,5,'REG'),game(3,'CBJ','NJD',0,0,'REG','LIVE')]}));
 const r=await s.engine.compare({title:'Columbus at New Jersey',start_date:'2026-11-24T00:00:00Z',details:{league:'NHL',season_year:2026}},'hockey');assert.equal(r.ok,true);assert.equal(r.teams[0].played,2);assert.equal(r.teams[0].record,'1–0–1');assert.equal(r.teams[1].record,'1–1–0');assert.equal(r.teams[0].recordLabel,'W–L–OTL');assert.equal(s.calls.length,3);
});
test('verified Greek alias maps Aris Thessaloniki without fuzzy matching other Aris clubs',async()=>{
 const s=setup(()=>response('Date,HomeTeam,AwayTeam,FTHG,FTAG\n20/11/2026,Asteras Tripolis,Aris,2,1\n'));
 const r=await s.engine.compare({title:'Asteras Tripolis vs Aris Thessaloniki',start_date:'2026-11-23T20:00:00Z',details:{league:'Greece Super League'}},'soccer');assert.equal(r.ok,true);assert.equal(r.teams[0].record,'1–0–0');assert.equal(s.api.identity('Aris Limassol')===s.api.identity('Aris Thessaloniki'),false);
});
const apiFixture=(id=10,league=142)=>({fixture:{id,date:'2026-11-23T19:00:00Z',status:{short:'NS'}},league:{id:league,name:'Primera Division Women',country:'Spain',season:2026},teams:{home:{id:1,name:'Espanyol W'},away:{id:2,name:'Valencia W'}},goals:{home:null,away:null},score:{fulltime:{home:null,away:null}}});
const apiGame={title:'Espanyol vs Valencia',start_date:'2026-11-23T19:00:00Z',details:{league:'Spanish Liga F'}};
const apiBody=response=>({errors:[],paging:{current:1,total:1},response});
const apiPast=()=>({...apiFixture(9),fixture:{id:9,date:'2026-11-20T19:00:00Z',status:{short:'FT'}},goals:{home:2,away:1},score:{fulltime:{home:2,away:1}}});
test('optional API-Football matches a women’s competition and rolls up regulation results with fixture-specific injuries',async()=>{
 const s=setup(url=>{const u=new URL(url);assert.equal(u.origin,'https://v3.football.api-sports.io');return response(apiBody(u.pathname==='/injuries'?[{fixture:{id:10},team:{id:2},player:{name:'Reported Player',type:'Missing Fixture',reason:'Suspended'}},{fixture:{id:999},team:{id:1},player:{name:'Wrong match'}}]:u.searchParams.has('date')?[apiFixture()]:[apiPast(),{...apiPast(),fixture:{id:11,date:apiGame.start_date,status:{short:'FT'}}},{...apiPast(),fixture:{id:12,date:'2026-11-19T19:00:00Z',status:{short:'LIVE'}}},{...apiPast(),league:{id:999,season:2026}}]));},{matchdayDataKeys:{apiFootball:'test-api-sports-key'}});
 const r=await s.engine.compare(apiGame,'soccer');assert.equal(r.ok,true);assert.equal(r.teams[0].played,1);assert.equal(r.teams[0].record,'1–0–0');assert.equal(r.teams[1].averageAgainst,2);assert.equal(r.teams[0].injuries.length,0);assert.equal(r.teams[1].injuries[0].name,'Reported Player');assert.equal(s.calls.length,4);
 assert.ok(s.calls.every(c=>c.options.headers['x-apisports-key']==='test-api-sports-key'&&c.options.redirect==='error'&&c.options.credentials==='omit'));
 await s.restart().compare(apiGame,'soccer');assert.equal(s.calls.length,4);assert.doesNotMatch(JSON.stringify(s.store.matchdayContextCache),/test-api-sports-key/);
});
test('API-Football never matches the men’s competition or ambiguous fixtures and honors body-level plan errors',async()=>{
 for(const rows of [[{...apiFixture(),league:{...apiFixture().league,name:'La Liga'}}],[apiFixture(),apiFixture(11)]]){
  const s=setup(()=>response(apiBody(rows)),{matchdayDataKeys:{apiFootball:'token'}});assert.equal((await s.engine.compare(apiGame,'soccer')).ok,false);assert.equal(s.calls.length,1);
 }
 const s=setup(()=>response({errors:{requests:'Daily request limit reached'},response:[]}),{matchdayDataKeys:{apiFootball:'token'}});assert.equal((await s.engine.compare(apiGame,'soccer')).ok,false);await s.restart().compare(apiGame,'soccer');assert.equal(s.calls.length,1);assert.equal(Object.keys(s.store.matchdayContextCache||{}).length,0);assert.ok(s.store.matchdayContextQuota['api-football'].blockedUntil);
});
test('API-Football daily free budget persists, resets by UTC day, and never exceeds nine calls per minute',async()=>{
 const day='2026-11-23',s=setup(()=>response({}),{matchdayContextQuota:{'api-football':{day,dayUsed:89}}});
 await s.engine.resource('api-football','one','https://v3.football.api-sports.io/fixtures');await assert.rejects(s.restart().resource('api-football','two','https://v3.football.api-sports.io/fixtures'),/budget/);assert.equal(s.calls.length,1);
 s.advance(86400000);await s.restart().resource('api-football','two','https://v3.football.api-sports.io/fixtures');assert.equal(s.calls.length,2);
 const minute=setup(()=>response({}));await Promise.all(Array.from({length:9},(_,i)=>minute.engine.resource('api-football',String(i),'https://v3.football.api-sports.io/fixtures')));await assert.rejects(minute.engine.resource('api-football','10','https://v3.football.api-sports.io/fixtures'),/budget/);assert.equal(minute.calls.length,9);
});
test('API-Football is only an automatic backup and cannot replace fresh primary results or turn empty injuries into a health claim',async()=>{
 const primary=setup(()=>response(csv),{matchdayDataKeys:{apiFootball:'token'}});assert.equal((await primary.engine.compare(soccer,'soccer')).ok,true);assert.equal(primary.calls.length,1);assert.match(primary.calls[0].url,/football-data.co.uk/);
 const backup=setup(url=>response(apiBody(url.includes('/injuries')?[]:url.includes('date=')?[apiFixture()]:[apiPast()])) ,{matchdayDataKeys:{apiFootball:'token'}});const r=await backup.engine.compare(apiGame,'soccer');assert.equal(r.ok,true);assert.equal(r.teams[0].injuries,null);assert.match(r.injuryNotice,/No verified/);
});
test('on-demand soccer context keeps verified history and joins lineup, player and shot stats by fixture/team IDs',async()=>{
 const s=setup(url=>{
  const u=new URL(url);if(u.hostname==='www.football-data.co.uk')return response(csv);
  if(u.pathname==='/injuries')return response(apiBody([]));
  const fixture={...apiFixture(),league:{id:39,name:'Premier League',country:'England',season:2026},teams:{home:{id:1,name:'Manchester United'},away:{id:2,name:'Arsenal'}}};
  if(u.searchParams.has('ids'))return response(apiBody([{...fixture,lineups:[{team:{id:1},formation:'4-3-3',startXI:[{player:{id:99,name:'Starter',pos:'F'}}]},{team:{id:999},formation:'Wrong',startXI:[]}],statistics:[{team:{id:1},statistics:[{type:'Shots on Goal',value:4},{type:'expected_goals',value:'1.42'}]}],players:[{team:{id:1},players:[{player:{id:99,name:'Starter'},statistics:[{games:{minutes:62,rating:'7.2'},goals:{total:1,assists:0}}]}]}]}]));
  return response(apiBody([fixture]));
 },{matchdayDataKeys:{apiFootball:'test-key'}});
 const result=await s.engine.compare({...soccer,start_date:'2026-11-23T19:00:00Z'},'soccer',{details:true});assert.equal(result.ok,true);assert.equal(result.teams[0].record,'1–0–1');assert.equal(result.teams[0].lineup.starters[0].id,99);assert.equal(result.teams[0].players[0].goals,1);assert.equal(result.teams[0].matchStats[0].value,'4');assert.equal(result.teams[1].lineup,null);assert.equal(result.teams[0].injuries,null);assert.doesNotMatch(JSON.stringify(s.store.matchdayContextCache),/test-key/);
});
test('primary Champions League results normalize FK Bodø/Glimt and LASK Linz without an injury or paid-data dependency',async()=>{
 const s=setup(()=>response({matches:[{id:1,status:'FINISHED',utcDate:'2026-11-20T20:00:00Z',homeTeam:{name:'FK Bodø/Glimt'},awayTeam:{name:'LASK Linz'},score:{fullTime:{home:2,away:1}}}]}),{matchdayDataKeys:{footballData:'test-key'}});
 const r=await s.engine.compare({title:'Bodoe/Glimt vs LASK',start_date:'2026-11-24T17:45:00Z',details:{league:'Champions League'}},'soccer');assert.equal(r.ok,true);assert.equal(r.teams[0].averageFor,2);assert.equal(r.teams[1].averageFor,1);assert.match(s.calls[0].url,/competitions\/CL\/matches/);assert.equal(s.calls[0].options.headers['X-Auth-Token'],'test-key');
});
test('on-demand API-Football events authenticate only to fixed provider endpoints and cache inside the existing free quota',async()=>{
 const s=setup(url=>{const u=new URL(url);return response(apiBody(u.pathname==='/fixtures/events'?[{type:'Card',detail:'Yellow Card',team:{id:2},player:{name:'Defender'},time:{elapsed:45,extra:2}}]:u.pathname==='/fixtures/statistics'?[{team:{id:1},statistics:[{type:'Corner Kicks',value:3}]}]:[apiFixture()]));},{matchdayDataKeys:{apiFootball:'timeline-test-key'}});
 const r=await s.engine.soccerTimeline(apiGame);assert.equal(r.ok,true);assert.equal(r.events[0].side,'away');assert.equal(r.events[0].minute,'45+2′');assert.equal(r.totals.home.corners,3);assert.equal(s.calls.length,3);
 assert.deepEqual(s.calls.map(c=>new URL(c.url).pathname).sort(),['/fixtures','/fixtures/events','/fixtures/statistics']);assert.ok(s.calls.every(c=>c.options.headers['x-apisports-key']==='timeline-test-key'&&c.options.credentials==='omit'&&c.options.redirect==='error'));assert.doesNotMatch(JSON.stringify(s.store.matchdayContextCache),/timeline-test-key/);
 s.advance(30000);await s.restart().soccerTimeline(apiGame);assert.equal(s.calls.length,3);s.advance(300000);await s.engine.soccerTimeline(apiGame);assert.equal(s.calls.length,5);
 const unkeyed=setup(()=>{throw Error('should not request');});assert.equal(await unkeyed.engine.soccerTimeline(apiGame),null);assert.equal(unkeyed.calls.length,0);
});
test('stats-only backup reuses the exact fixture-statistics cache and free budget without fetching events or injuries',async()=>{
 const s=setup(url=>{const u=new URL(url);return response(apiBody(u.pathname==='/fixtures/statistics'?[{team:{id:1},statistics:[{type:'Shots on Goal',value:3},{type:'Total Shots',value:8},{type:'Ball Possession',value:'60%'}]},{team:{id:2},statistics:[{type:'Shots on Goal',value:1},{type:'Total Shots',value:4},{type:'Ball Possession',value:'40%'}]}]:[apiFixture()]));},{matchdayDataKeys:{apiFootball:'stats-only-test-key'}});
 const result=await s.engine.soccerMatchStats(apiGame);assert.equal(result.stats.home.onTarget,3);assert.equal(result.stats.away.possession,40);assert.equal(s.calls.length,2);assert.ok(s.calls.every(c=>c.options.headers['x-apisports-key']==='stats-only-test-key'));assert.equal(s.calls.some(c=>/events|injuries/.test(new URL(c.url).pathname)),false);s.advance(30000);await s.restart().soccerMatchStats(apiGame);assert.equal(s.calls.length,2);assert.doesNotMatch(JSON.stringify(s.store.matchdayContextCache),/stats-only-test-key/);
});
test('Champions League statistics backup recognizes the exact UEFA competition and Leipzig/PSV names without broad matching',async()=>{
 const m={title:'Leipzig vs Eindhoven',start_date:apiGame.start_date,details:{league:'Champions League'}},fixture={...apiFixture(),league:{id:2,name:'UEFA Champions League',country:'World',season:2026},teams:{home:{id:1,name:'RB Leipzig'},away:{id:2,name:'PSV Eindhoven'}}};
 const s=setup(url=>response(apiBody(new URL(url).pathname==='/fixtures/statistics'?[{team:{id:1},statistics:[{type:'Total Shots',value:10}]}]:[fixture])),{matchdayDataKeys:{apiFootball:'test-key'}});
 assert.equal((await s.engine.soccerMatchStats(m)).stats.home.shots,10);
 assert.equal(s.api.identity('RB Leipzig'),s.api.identity('Leipzig'));assert.equal(s.api.identity('PSV Eindhoven'),s.api.identity('Eindhoven'));assert.notEqual(s.api.identity('Leipzig Women'),s.api.identity('Leipzig'));
});
test('saving a corrected provider key clears old authentication cooldowns/cache while preserving consumed request budgets',async()=>{
 let denied=true;const s=setup(()=>response({ok:true},denied?401:200));
 await assert.rejects(s.engine.resource('api-hockey','game','https://v1.hockey.api-sports.io/games'));assert.ok(s.store.matchdayContextQuota['api-hockey'].blockedUntil);
 denied=false;await s.engine.resetKeys(['apiFootball']);const r=await s.engine.resource('api-hockey','game','https://v1.hockey.api-sports.io/games');assert.ok(r.data.ok);assert.equal(s.store.matchdayContextQuota['api-hockey'].dayUsed,2);assert.equal(s.calls.length,2);
});
test('Serie C backup accepts an exact Italian group fixture and retains league, kickoff and team guards',async()=>{
 const m={title:'Atalanta U23 vs Pineto',start_date:apiGame.start_date,details:{league:'Serie C'}},f={...apiFixture(),league:{id:136,name:'Serie C - Girone B',country:'Italy',season:2026},teams:{home:{id:100,name:'Atalanta U23'},away:{id:200,name:'Pineto'}}};
 for(const [fixture,ok] of [[f,true],[{...f,league:{...f.league,country:'Brazil'}},false],[{...f,teams:{...f.teams,home:{id:101,name:'Atalanta'}}},false]]){
  const s=setup(url=>response(apiBody(new URL(url).searchParams.has('date')?[fixture]:[{team:{id:100},statistics:[{type:'Total Shots',value:4}]}])),{matchdayDataKeys:{apiFootball:'mock-serie-c'}});
  if(ok){assert.equal((await s.engine.soccerMatchStats(m)).stats.home.shots,4);await s.restart().soccerMatchStats(m);assert.equal(s.calls.length,2);}else await assert.rejects(s.engine.soccerMatchStats(m),/coverage/);
 }
});
test('PSG and Roma aliases also match the primary season feed without merging women or youth sides',async()=>{
 const s=setup(()=>response({matches:[{id:1,status:'FINISHED',utcDate:'2026-11-20T20:00:00Z',homeTeam:{name:'Paris Saint-Germain FC'},awayTeam:{name:'AS Roma'},score:{fullTime:{home:2,away:1}}}]}),{matchdayDataKeys:{footballData:'mock-psg-key'}});
 const m={title:'PSG vs Roma',start_date:'2026-11-25T20:00:00Z',details:{league:'Champions League'}};
 const r=await s.engine.compare(m,'soccer');assert.equal(r.ok,true);assert.equal(r.teams[0].record,'1–0–0');assert.equal(r.teams[1].record,'0–0–1');await s.restart().compare(m,'soccer');assert.equal(s.calls.length,1);
 assert.equal(s.api.identity('PSG'),s.api.identity('Paris Saint-Germain'));assert.equal(s.api.identity('Roma'),s.api.identity('AS Roma'));assert.notEqual(s.api.identity('PSG Women'),s.api.identity('PSG'));assert.notEqual(s.api.identity('AS Roma U19'),s.api.identity('Roma'));
});
test('a missing team endpoint backs off only that resource, while real rate limits still block the provider across restarts',async()=>{
 const s=setup(url=>response({value:1},url.endsWith('/missing')?404:200));
 await assert.rejects(s.engine.resource('espn-roster','missing','https://site.api.espn.com/missing'));
 const good=await s.restart().resource('espn-roster','covered','https://site.api.espn.com/covered');assert.equal(good.data.value,1);assert.equal(s.calls.length,2);
 await assert.rejects(s.restart().resource('espn-roster','missing','https://site.api.espn.com/missing'));assert.equal(s.calls.length,2);
 const rate=setup(()=>response({},429,{'Retry-After':'120'}));await assert.rejects(rate.engine.resource('espn-roster','one','https://site.api.espn.com/one'));await assert.rejects(rate.restart().resource('espn-roster','two','https://site.api.espn.com/two'));assert.equal(rate.calls.length,1);
});
test('an unsupported API season is cached per query without disabling other available fixtures on that provider',async()=>{
 const later={...apiGame,start_date:'2026-11-24T19:00:00Z'};
 const s=setup(url=>{const u=new URL(url);return response(u.searchParams.get('date')==='2026-11-23'?{errors:{plan:'This season is unavailable'},response:[]}:apiBody(u.searchParams.has('date')?[{...apiFixture(),fixture:{...apiFixture().fixture,date:later.start_date}}]:[{team:{id:1},statistics:[{type:'Total Shots',value:4}]}]));},{matchdayDataKeys:{apiFootball:'mock-plan-key'}});
 await assert.rejects(s.engine.soccerMatchStats(apiGame));const r=await s.restart().soccerMatchStats(later);assert.equal(r.stats.home.shots,4);assert.equal(s.calls.length,3);
 await assert.rejects(s.restart().soccerMatchStats(apiGame));assert.equal(s.calls.length,3);
});
