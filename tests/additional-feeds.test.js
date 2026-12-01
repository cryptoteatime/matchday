import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const c=vm.createContext({URLSearchParams});for(const name of ['context.js','additional-feeds.js'])vm.runInContext(readFileSync(new URL('../extension/'+name,import.meta.url),'utf8'),c);const api=c.MatchdayAdditionalFeeds;
const now=Date.parse('2026-11-24T22:00Z'),m={title:'NYG Giants at DAL Cowboys',start_date:'2026-11-24T23:00Z',details:{league:'NFL'}},game={game:{id:123,date:{timestamp:Date.parse(m.start_date)/1000}},league:{name:'NFL'},teams:{away:{id:1,name:'New York Giants'},home:{id:2,name:'Dallas Cowboys'}}};
test('additional match lookup checks both teams, home/away, league, kickoff and uniqueness',()=>{
 assert.ok(api.match(m,'nfl',[game]));assert.equal(api.match(m,'nfl',[game,game]),null);assert.equal(api.match(m,'nfl',[{...game,league:{name:'NCAA'}}]),null);assert.equal(api.match(m,'nfl',[{...game,game:{...game.game,date:{timestamp:Date.parse(m.start_date)/1000+3600}}}]),null);assert.equal(api.match({...m,title:'DAL Cowboys at NYG Giants'},'nfl',[game]),null);
 const h={title:'Vegas at Edmonton',start_date:m.start_date,details:{league:'NHL'}},row={id:5,date:h.start_date,league:{name:'NHL'},teams:{away:{id:3,name:'Vegas Golden Knights'},home:{id:4,name:'Edmonton Oilers'}}};assert.ok(api.match(h,'hockey',[row]));assert.equal(api.match({...h,details:{league:'KHL'}},'hockey',[row]),null);
});
test('API-Sports reuses the saved key only at fixed sport endpoints, joins stats by team ID and retains dated current injury reports',async()=>{
 const calls=[],storage={get:async()=>({matchdayDataKeys:{apiFootball:'secret-fixture-key'}})},resource=async(provider,key,url,opt)=>{
   calls.push({provider,url,opt});const u=new URL(url);let data=[];
   if(u.pathname==='/games')data=[game];
   if(u.pathname==='/games/events')data=[{quarter:'First',minute:'4:46',team:{id:1},type:'Touchdown',player:{name:'Scorer'}},{team:{id:99},type:'Foreign'}];
   if(u.pathname==='/games/statistics/teams')data=[{team:{id:2},statistics:{first_downs:{total:12},yards:{total:210}}},{team:{id:1},statistics:{first_downs:{total:0},yards:{total:180}}}];
   if(u.pathname==='/injuries')data=[{team:{id:Number(u.searchParams.get('team'))},player:{name:'Long-term IR'},date:'2026-09-01',status:'Injured Reserve',description:'Knee'}];
   return {data:opt.parse(JSON.stringify({errors:[],response:data})),at:now,url};
 },engine=api.create({storage,resource,liveBackup:{details:async()=>null},now:()=>now});const r=await engine.enrich(m,'nfl',{ok:false});
 assert.equal(r.ok,true);assert.equal(r.teams[0].name,'NYG Giants');assert.equal(r.teams[0].matchStats[0].value,'0');assert.equal(r.teams[0].injuries[0].name,'Long-term IR');assert.equal(r.matchEvents.length,1);assert.equal(r.matchEvents[0].text,'Touchdown · Scorer');assert.ok(calls.every(r=>r.provider==='api-nfl'&&new URL(r.url).origin==='https://v1.american-football.api-sports.io'&&r.opt.headers['x-apisports-key']==='secret-fixture-key'));assert.doesNotMatch(JSON.stringify(r),/secret-fixture-key/);
});
test('keyless details preserve existing history and block quota-consuming backups when useful stats, events and injury reports already exist',async()=>{
 let queried=false;const match={away:{team:{id:'1'}},home:{team:{id:'2'}}},data={phase:'pre',boxscore:{teams:[{team:{id:'1'},statistics:[{name:'yards',displayValue:'0'}]},{team:{id:'2'},statistics:[{name:'yards',displayValue:'210'}]}]},injuries:[{team:{id:'1'},injuries:[{athlete:{displayName:'A'},status:'Out'}]},{team:{id:'2'},injuries:[{athlete:{displayName:'B'},status:'Questionable'}]}],plays:[{id:'1',team:{id:'1'},text:'Touchdown',period:{number:2},clock:{displayValue:'2:00'}}]};
 const engine=api.create({storage:{get:async()=>{queried=true;return {}; }},resource:async()=>{},liveBackup:{details:async()=>({matched:match,data,at:now,url:'https://site.api.espn.com/match'})}}),base={ok:true,teams:[{name:'NYG Giants',played:10,recent:[]},{name:'DAL Cowboys',played:10,recent:[]}],sources:[]};const r=await engine.enrich(m,'nfl',base);assert.equal(queried,false);assert.equal(r.teams[0].played,10);assert.equal(r.teams[0].statsLabel,'Season comparison');assert.equal(r.teams[0].matchStats[0].value,'0');assert.equal(r.matchEvents.length,1);
});
test('API plan errors do not become fake empty stats, and one unavailable sport does not invoke unsupported tennis endpoints',async()=>{
 let calls=0;const engine=api.create({storage:{get:async()=>({matchdayDataKeys:{apiFootball:'key'}})},resource:async(provider,key,url,opt)=>{calls++;return {data:opt.parse(JSON.stringify({errors:{plan:'Unsupported season'},response:[]}))};},liveBackup:{details:async()=>null}}),base={ok:false,message:'Unavailable'};
 assert.equal(await engine.enrich(m,'nfl',base),base);assert.equal(calls,1);assert.equal(await engine.enrich(m,'tennis',base),base);assert.equal(calls,1);
});
