import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const read=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
const load=()=>{const c=vm.createContext({URLSearchParams,AbortSignal});vm.runInContext(read('polymarket-streams.js'),c);return c.MatchdayPolymarketStreams;};
const now=Date.parse('2026-11-23T19:00:00Z'),start='2026-11-23T18:00:00Z';
const game={sport:'soccer',title:'Hammarby vs Goteborg',league:'Allsvenskan',live:true,start};
const event={slug:'alsv-hif-ifk-2026-11-23',title:'Hammarby IF vs. IFK Goteborg',live:true,closed:false,ended:false,startTime:start,streamProvider:'genius',streamRequiresAuth:true,tags:[{sport:{slug:'soccer'}},{league:{name:'Allsvenskan',slug:'alsv'}}],teams:[{name:'Hammarby IF'},{name:'IFK Goteborg'}]};
test('Polymarket stream requires exact teams, sport, league, kickoff and published stream availability',()=>{
 const s=load(),entries=s.slim({events:[event]});assert.equal(s.match(game,entries,now).slug,event.slug);
 const swedish={...event,slug:'alsv-org-kal-2026-11-23',teams:[{name:'Orgryte IS'},{name:'Kalmar FF'}]};assert.equal(s.match({...game,title:'Orgryte vs Kalmar'},s.slim({events:[swedish]}),now).slug,swedish.slug);
 for(const patch of [{streamProvider:'',livestreamUrl:null},{ended:true},{closed:true},{live:false},{slug:'../evil'},{startTime:'2026-11-23T19:00:00Z'},{teams:[{name:'Hammarby IF'},{name:'Another Goteborg'}]},{tags:[{sport:{slug:'basketball'}},{league:{name:'Allsvenskan',slug:'alsv'}}]},{tags:[{sport:{slug:'soccer'}},{league:{name:'Another league',slug:'other'}}]}])assert.equal(s.match(game,s.slim({events:[{...event,...patch}]}),now),null);
 assert.equal(s.match(game,[...entries,...entries],now),null);assert.equal(s.match({...game,live:false},entries,now),null);assert.equal(s.match({...game,sport:'basketball'},entries,now),null);
 assert.throws(()=>s.slim({events:Array(200).fill(event)}),/Incomplete/);
 // Persist minimal public listing metadata; no price, account data, auth token or raw video URL.
 const raw=JSON.stringify(s.slim({events:[{...event,privateToken:'test-token',livestreamUrl:'https://video.example/private?token=secret',markets:[{price:99}]}]}));assert.doesNotMatch(raw,/privateToken|secret|markets|streamRequiresAuth/);
});
test('Polymarket public listings are credential-free, cache across restarts and honor Retry-After',async()=>{
 const s=load(),store={};let clock=now,calls=0,rateLimit=false;
 const options={now:()=>clock,storage:{get:async()=>store,set:async v=>Object.assign(store,v)},fetch:async(url,opt)=>{calls++;assert.equal(new URL(url).origin,'https://gateway.polymarket.us');assert.equal(new URL(url).pathname,'/v1/events');assert.equal(new URL(url).searchParams.get('live'),'true');assert.equal(opt.credentials,'omit');return rateLimit?{ok:false,status:429,headers:{get:()=> '3600'}}:{ok:true,json:async()=>({events:[event]})};}};
 const run=async()=>{const g={...game};await s.create(options).enrich([{game:g}]);return g;};
 assert.equal((await run()).polyBroadcast.slug,event.slug);assert.equal((await run()).polyBroadcast.slug,event.slug);assert.equal(calls,1);
 clock+=6*60000;rateLimit=true;assert.equal((await run()).polyBroadcast,undefined);assert.equal(calls,2);clock+=10*60000;assert.equal((await run()).polyBroadcast,undefined);assert.equal(calls,2);
});
test('Monza stream matches when Polymarket includes an unrelated team from another league',()=>{
 const s=load(),monza={...event,slug:'sea-mon-fio-2026-11-23',title:'AC Monza vs. ACF Fiorentina',tags:[{sport:{slug:'soccer'}},{league:{name:'Serie A',slug:'sea'}}],teams:[{name:'AC Monza',safeName:'Monza',league:'sea'},{name:'ACF Fiorentina',safeName:'Fiorentina',league:'sea'},{name:'PARIVISION',league:'dota2'}]};
 const g={...game,title:'Monza vs Fiorentina',league:'Serie A'};
 assert.equal(s.match(g,s.slim({events:[monza]}),now).slug,monza.slug);
 for(const extra of [{name:'Another team',league:'sea'},{name:'Unclassified team'}])assert.equal(s.match(g,s.slim({events:[{...monza,teams:[...monza.teams.slice(0,2),extra]}]}),now),null);
});
test('Watch prefers Polymarket over AFC broadcasts, safely links Polymarket listings, and falls back to search',()=>{
 const c=vm.createContext({URLSearchParams,AbortSignal});vm.runInContext(read('streams.js'),c);const start=new Date().toISOString();
 const g={...game,start,polyBroadcast:{source:'Polymarket US',slug:event.slug,league:'alsv',start}};
 assert.equal(c.MatchdayStreams.link(g).url,'https://polymarket.us/sports/alsv/'+event.slug);assert.match(c.MatchdayStreams.link(g).title,/eligibility.*playback/);
 g.broadcast={source:'The AFC Hub',id:'JH6aqUX3ItI',start};assert.equal(c.MatchdayStreams.link(g).label,'Polymarket');
 delete g.broadcast;g.polyBroadcast.slug='../bad';assert.equal(c.MatchdayStreams.link(g).label,'Google');g.polyBroadcast.slug=event.slug;g.polyBroadcast.start='2020-01-01';assert.equal(c.MatchdayStreams.link(g).label,'Google');
});

test('NBA Polymarket streams normalize franchises and still require explicit stream proof, league and kickoff',()=>{
 const c=vm.createContext({URLSearchParams,AbortSignal});for(const f of ['tim-streams.js','polymarket-streams.js'])vm.runInContext(read(f),c);const a=c.MatchdayPolymarketStreams;
 const g={sport:'basketball',league:'NBA',title:'MEM Grizzlies at PHI 76ers',start,live:true},e={...event,slug:'nba-mem-phi',tags:[{sport:{slug:'basketball'}},{league:{name:'NBA',slug:'nba'}}],teams:[{name:'Memphis Grizzlies'},{name:'Philadelphia 76ers'}]};
 assert.equal(a.match(g,a.slim({events:[e]}),now).slug,e.slug);
 for(const patch of [{streamProvider:'',livestreamUrl:null},{startTime:'2026-11-23T20:00:00Z'},{tags:[{sport:{slug:'basketball'}},{league:{name:'WNBA',slug:'wnba'}}]},{teams:[{name:'Memphis Grizzlies'},{name:'Phoenix Suns'}]}])assert.equal(a.match(g,a.slim({events:[{...e,...patch}]}),now),null);
});
