import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=n=>readFileSync(new URL('../src/'+n+'.js',import.meta.url),'utf8');
const at=Date.parse('2026-12-14T23:30Z'),m={type:'basketball_game',title:'GS Warriors at NY Knicks',start_date:'2026-12-15T00:30:00Z',details:{league:'NBA'}};
const injury=(name,team,id,status='Out',more={})=>({id,name,status,date:new Date(at-3600000).toISOString(),athlete:{displayName:name,team:{id,displayName:team}},details:{type:'Knee',side:'Left'},...more});
const payload=()=>({timestamp:new Date(at).toISOString(),status:'success',season:{year:2027},injuries:[{id:'9',displayName:'Golden State Warriors',injuries:[injury('Fixture Guard','Golden State Warriors','9')]},{id:'18',displayName:'New York Knicks',injuries:[injury('Fixture Center','New York Knicks','18','Day-To-Day')]}]});
function setup(){const c=vm.createContext({Date,URL,AbortSignal,console});for(const n of ['context','nba-availability'])vm.runInContext(source(n),c);return c;}
const plain=v=>JSON.parse(JSON.stringify(v));
test('NBA availability requires explicit NBA identities, strict team ownership and original report times; conflicts remain uncertain',()=>{
 const a=setup().MatchdayNBAAvailability,d=payload();d.injuries[0].injuries.push(injury('Wrong Team','New York Knicks','18'));d.injuries[0].injuries.push(injury('Conflicting Guard','Golden State Warriors','9','Out',{details:{fantasyStatus:{abbreviation:'GTD'}}}));
 const p=a.parse(JSON.stringify(d),at);assert.equal(p.at,at);assert.equal(p.teams[0].players.length,2);assert.equal(p.teams[0].players[1].status,'Uncertain');assert.equal(p.teams[0].players[1].conflict,true);assert.equal(p.teams[0].players[0].noteAt,at-3600000);assert.equal(p.teams[1].players[0].status,'Day-to-day');
 assert.deepEqual(plain(a.match({...m,title:'NYK Knicks vs GSW Warriors'}).ids),['18','9']);assert.deepEqual(plain(a.match({...m,title:'Golden State Warriors at New York Knicks'}).ids),['9','18']);for(const title of ['GS Warriors at GS Warriors','Unknown at NY Knicks','GS Warriors at Unknown','LAL Clippers at NY Knicks'])assert.equal(a.match({...m,title}),null);assert.equal(a.match({...m,details:{league:'NCAA'}}),null);assert.equal(a.match({...m,type:'soccer_match'}),null);
 for(const patch of [{status:'error'},{timestamp:new Date(at+1).toISOString()},{timestamp:new Date(at-86400001).toISOString()},{injuries:[d.injuries[0],d.injuries[0]]},{season:{year:'2027'}}])assert.throws(()=>a.parse(JSON.stringify({...d,...patch}),at));
});
test('one shared persistent league read serves every NBA matchup, preserves freshness and cooldown through restart, and does not spend a sports key',async()=>{
 let clock=at,calls=0,fail=false;const store={matchdayDataKeys:{apiFootball:'keep-private'},matchdayForecastSettings:{kept:true}};
 const c=setup(),resource=()=>c.MatchdayContext.create({storage:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,plain(v))},now:()=>clock,fetch:async(url,opts)=>{calls++;assert.equal(url,'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries');assert.equal(opts.credentials,'omit');assert.deepEqual(plain(opts.headers),{});if(fail)return {ok:false,status:429,headers:{get:()=>null}};return {ok:true,text:async()=>JSON.stringify(payload()),headers:{get:()=>null}};}}).resource;
 const make=()=>c.MatchdayNBAAvailability.create({resource:resource(),now:()=>clock});let a=make();const [x,y]=await Promise.all([a.get(m),a.get({...m,title:'NY Knicks at GS Warriors'})]);assert.equal(calls,1);assert.equal(x.teams[0].id,'9');assert.equal(y.teams[0].id,'18');assert.equal(x.at,at);
 clock+=60000;a=make();assert.equal((await a.get(m)).at,at);assert.equal(calls,1,'reload reuses persistent league cache');clock+=61000;fail=true;const old=await a.get(m);assert.equal(old.stale,true);assert.equal(old.at,at);assert.equal(calls,2);a=make();await a.get(m);assert.equal(calls,2,'reload retains quota/cooldown');
 const f=c.MatchdayNBAAvailability.comparison(m,old,clock);assert.equal(f.teams[0].availability.stale,true);assert.equal(f.sources[0].fetchedAt,at);assert.equal(c.MatchdayNBAAvailability.comparison({...m,start_date:'2026-12-15T01:00Z'},old,clock),null);assert.equal(c.MatchdayNBAAvailability.comparison(m,{...old,teams:[]},clock),null);
 assert.deepEqual(store.matchdayDataKeys,{apiFootball:'keep-private'});assert.deepEqual(store.matchdayForecastSettings,{kept:true});assert.doesNotMatch(JSON.stringify(old),/keep-private/);
});
test('NBA reports clear removed listings without interpreting omitted teams as healthy, do not affect other sports and expire honestly',async()=>{
 const c=setup(),a=c.MatchdayNBAAvailability,parsed=a.parse(JSON.stringify({...payload(),injuries:[{...payload().injuries[0],injuries:[]}]}),at);let calls=0;
 const engine=a.create({now:()=>at,resource:async()=>{calls++;return {data:parsed};}}),value=await engine.get(m);assert.equal(value.teams[0].reported,true);assert.equal(value.teams[0].players.length,0);assert.equal(value.teams[1].reported,false);
 assert.equal(a.comparison(m,value,at+900001).teams[0].availability.stale,true);assert.equal(a.comparison(m,value,at+86400001),null);await engine.enrich([{milestone:{...m,type:'football_game'},game:{sport:'nfl'}}]);assert.equal(calls,1);
});
