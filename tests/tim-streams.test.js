import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const read=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
function load(){const c=vm.createContext({URLSearchParams,AbortSignal});vm.runInContext(read('tim-streams.js'),c);return c.MatchdayTimStreams;}
const now=Date.parse('2026-11-23T20:20:00Z'),start='2026-11-23T20:00:00Z';
const genres=[{id:1,name:'Soccer',sub_categories:[{id:1,name:'Premier League'},{id:6,name:'Major League Soccer'}]},{id:8,name:'American Football',sub_categories:[{id:1,name:'National Football League'},{id:2,name:'NCAA Football'}]},{id:11,name:'Hockey',sub_categories:[{id:1,name:'National Hockey League'}]},{id:7,name:'Basketball'}];
const event={name:'Everton @ Brentford',url:'everton-v-brentford-401879237',genre:1,sub_genre:1,time:'2026-11-23T15:00',isevent:true,vip:false,streams:[{url:'https://stream.example/unused',vip:false}]};
const game={title:'Brentford vs Everton',sport:'soccer',league:'EPL',start};
test('Tim Streams matches exact teams, category, league and New York kickoff; rejects unrelated, premium and ambiguous listings',()=>{
 const s=load(),slim=e=>s.slim({genres,events:e});const entries=slim([event]);assert.equal(s.match(game,entries,now).slug,event.url);
 for(const patch of [{genre:7},{name:'Everton @ Chelsea'},{sub_genre:6},{url:'../elsewhere'},{isevent:false},{vip:true},{streams:[{url:'https://stream.example/unused',vip:true}]},{time:'2026-11-23T17:00'},{name:'Everton Women @ Brentford Women'}])assert.equal(s.match(game,slim([{...event,...patch}]),now),null);
 assert.equal(s.match(game,[...entries,...entries],now),null);assert.doesNotMatch(JSON.stringify(entries),/stream\.example|streams|viewers/);
 const nfl={...event,name:'Buffalo Bills @ Detroit Lions',url:'bills-lions',genre:8,sub_genre:1};assert.equal(s.match({...game,title:'BUF Bills at DET Lions',sport:'nfl',league:'NFL'},slim([nfl]),now).slug,'bills-lions');
 const nhl={...event,name:'New York Rangers @ New Jersey Devils',url:'rangers-devils',genre:11,sub_genre:1};assert.equal(s.match({...game,title:'NY Rangers at NJ Devils',sport:'hockey',league:'NHL'},slim([nhl]),now).slug,'rangers-devils');
 const mls={...event,name:'Atlanta United vs NYCFC',url:'atlanta-nycfc',sub_genre:6};assert.equal(s.match({...game,title:'Atlanta United vs NYCFC',league:'MLS'},slim([mls]),now).slug,'atlanta-nycfc');
});
test('Tim Streams timezone conversion rejects DST ambiguity and invalid dates',()=>{
 const s=load();assert.equal(s.startTime('2026-11-23T15:00'),Date.parse(start));assert.equal(s.startTime('2026-07-01T15:00'),Date.parse('2026-07-01T19:00:00Z'));assert.equal(s.startTime('2026-11-23T20:00:00Z'),Date.parse(start));
 for(const t of ['2026-11-01T01:30','2026-03-08T02:30','2026-02-31T15:00','2026-11-23T24:60','not a date'])assert.equal(s.startTime(t),null,t);
});
test('Tim Streams caches public listings, sends no credentials, and falls back on cooldown without retaining stale links',async()=>{
 const s=load(),store={};let clock=now,calls=0,rate=false;
 const options={now:()=>clock,storage:{get:async()=>store,set:async v=>Object.assign(store,v)},fetch:async(url,opt)=>{calls++;assert.equal(url,'https://tim-streams.com/api/live-upcoming');assert.equal(opt.credentials,'omit');assert.equal(opt.headers,undefined);return rate?{ok:false,status:429,headers:{get:()=> '3600'}}:{ok:true,json:async()=>({genres,events:[event]})};}};
 const run=async()=>{const g={...game};await s.create(options).enrich([{game:g}]);return g;};
 assert.equal((await run()).timBroadcast.slug,event.url);await run();assert.equal(calls,1);clock+=6*60000;rate=true;assert.equal((await run()).timBroadcast,undefined);clock+=10*60000;await run();assert.equal(calls,2);
});
test('Tim Streams event links are secondary to official providers and cannot redirect to arbitrary hosts',()=>{
 const c=vm.createContext({URLSearchParams,AbortSignal});vm.runInContext(read('streams.js'),c);const date=new Date().toISOString(),g={...game,start:date,timBroadcast:{source:'Tim Streams',slug:event.url,start:date}};
 assert.equal(c.MatchdayStreams.link(g).url,'https://tim-streams.com/watch/'+event.url);assert.equal(c.MatchdayStreams.link(g).label,'Tim Streams');g.timBroadcast.slug='https://elsewhere.example/';assert.equal(c.MatchdayStreams.link(g).label,'Google');g.timBroadcast.slug=event.url;
 g.polyBroadcast={source:'Polymarket US',slug:'epl-bre-eve-2026-11-23',league:'epl',start:date};assert.equal(c.MatchdayStreams.link(g).label,'Polymarket');g.broadcast={source:'The AFC Hub',id:'JH6aqUX3ItI',start:date};assert.equal(c.MatchdayStreams.link(g).label,'Polymarket');
 const night=c.MatchdayStreams.link({...game,start:'2026-11-24T01:15:00Z'});assert.match(new URL(night.url).searchParams.get('q'),/2026-11-23/);
});
test('upcoming NHL city-only titles resolve exact franchises, preserve Islanders/Rangers and reject other leagues',()=>{
 const s=load(),pairs=[['Columbus at New Jersey','Columbus Blue Jackets @ New Jersey Devils'],['Calgary at Ottawa','Calgary Flames @ Ottawa Senators'],['Los Angeles at Montreal','Los Angeles Kings @ Montreal Canadiens'],['Utah at Winnipeg','Utah Mammoth @ Winnipeg Jets'],['Toronto at New York I','Toronto Maple Leafs @ New York Islanders'],['Anaheim at Seattle','Anaheim Ducks @ Seattle Kraken'],['Minnesota at San Jose','Minnesota Wild @ San Jose Sharks']];
 for(const [title,name] of pairs){const g={title,sport:'hockey',league:'NHL',start:'2026-11-24T00:00:00Z',live:false};const entries=s.slim({genres,events:[{...event,genre:11,sub_genre:1,name,time:'2026-11-23T19:00'}]});assert.equal(s.match(g,entries,now).slug,event.url,title);assert.equal(s.match({...g,league:'AHL'},entries,now),null);}
 const entries=s.slim({genres,events:[{...event,genre:11,sub_genre:1,name:'Toronto Maple Leafs @ New York Rangers'}]});assert.equal(s.match({...game,title:'Toronto at New York I',sport:'hockey',league:'NHL'},entries,now),null);
 const tomorrow={...game,start:'2026-11-25T01:00:00Z'};const entry={sport:'soccer',league:'Premier League',start:Date.parse(tomorrow.start),title:game.title,slug:'tomorrow'};assert.equal(s.match(tomorrow,[entry],now).slug,'tomorrow');assert.equal(s.match({...tomorrow,start:'2026-11-27T01:00:00Z'},[entry],now),null);
});
test('upcoming NHL/NFL fallback names the Tim Streams directory without pretending a match stream is confirmed',()=>{
 const c=vm.createContext({URLSearchParams});vm.runInContext(read('streams.js'),c);const start=new Date(Date.now()+3600000).toISOString();
 for(const league of ['NHL','NFL','NCAA Football','EPL','MLS']){const link=c.MatchdayStreams.link({...game,start,league,live:false});assert.equal(link.label,'Tim Streams');assert.equal(link.url,'https://tim-streams.com/streams');assert.match(link.title,/not published or could not be verified/);}
 assert.equal(c.MatchdayStreams.link({...game,start,league:'NHL',live:true}).label,'Google');
 assert.equal(c.MatchdayStreams.link({...game,start,league:'KHL',live:false}).label,'Google');
 const direct=c.MatchdayStreams.link({...game,start,live:false,timBroadcast:{source:'Tim Streams',slug:'verified-game',start}});assert.equal(direct.url,'https://tim-streams.com/watch/verified-game');
});

test('NBA uses all 30 exact franchise aliases and requires NBA league, both teams and kickoff',()=>{
 const s=load(),gs=[...genres.filter(g=>g.id!==7),{id:7,name:'Basketball',sub_categories:[{id:1,name:'National Basketball Association'},{id:2,name:'WNBA'}]}],g={...game,title:'MEM Grizzlies at PHI 76ers',sport:'basketball',league:'NBA'},e={...event,genre:7,sub_genre:1,name:'Memphis Grizzlies @ Philadelphia 76ers',url:'memphis-grizzlies-v-philadelphia-76ers-401910069'};
 const entries=s.slim({genres:gs,events:[e]});assert.equal(s.match(g,entries,now).slug,e.url);
 for(const [a,b] of [['GS Warriors','Golden State Warriors'],['NY Knicks','New York Knicks'],['LA Clippers','Los Angeles Clippers'],['SA Spurs','San Antonio Spurs'],['NO Pelicans','New Orleans Pelicans'],['PHI 76ers','Philadelphia 76ers']])assert.equal(s.teamKey(a,'basketball','NBA'),s.teamKey(b,'basketball','NBA'));
 assert.equal(s.nbaTeamKey('Memphis Grizzlies'),'mem');assert.equal(s.nbaTeamKey('First'),null);
 for(const patch of [{sub_genre:2},{name:'Memphis Grizzlies @ Phoenix Suns'},{time:'2026-11-23T16:00'},{vip:true}])assert.equal(s.match(g,s.slim({genres:gs,events:[{...e,...patch}]}),now),null);
 assert.equal(s.match(g,[...entries,...entries],now),null);
});
