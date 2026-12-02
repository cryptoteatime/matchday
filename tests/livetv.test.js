import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const read=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
const fixture=readFileSync(new URL('fixtures/livetv-women.html',import.meta.url),'utf8');
function load(extra={}){const c=vm.createContext({AbortSignal,URLSearchParams,...extra});vm.runInContext(read('livetv.js'),c);return c.MatchdayLiveTV;}
const indexUrl=url=>/\/enx\/(?:allupcomingsports\/1\/)?$/.test(url);
const game={title:'Espanyol vs Valencia',sport:'soccer',league:'Spanish Liga F',start:'2026-11-23T19:00:00Z'};
const path='/enx/eventinfo/654856765__espanyol_w__valencia_w/';
const listing=`<img alt="Football. Spain. Women. Primera Division" src="icon"><a class="live" href="${path}"> Espanyol (W) &ndash; Valencia (W)</a>`;
test('LiveTV verifies the recorded Liga F listing, gender, teams and zoned kickoff metadata',()=>{
 const a=load(),e=a.listings(listing)[0];assert.equal(a.matches(game,e),true);assert.equal(a.detail(fixture,e).start,Date.parse(game.start));
 for(const patch of [{sport:'hockey'},{league:'La Liga'},{title:'Espanyol vs Real Madrid'}])assert.equal(a.matches({...game,...patch},e),false);
 assert.equal(a.matches(game,{...e,path:'https://elsewhere.example/'}),false);
 assert.equal(a.listings(listing.replace('eventinfo/','other/')).length,0);
 for(const html of [fixture.replaceAll('"isAccessibleForFree": true','"isAccessibleForFree": false'),fixture.replaceAll('"isLiveBroadcast": true','"isLiveBroadcast": false'),fixture.replace('2026-11-23T22:00:00+03:00','2026-11-23T23:00:00+03:00'),fixture.replaceAll('+03:00',''),fixture+'<script type="application/ld+json">null</script>']){
   // A null unrelated JSON-LD node is harmless; all other changes invalidate a required observation.
   assert.equal(Boolean(a.detail(html,e)),html.endsWith('null</script>'));
 }
});
test('LiveTV automatic discovery caches, respects request limits and never forwards credentials',async()=>{
 const a=load(),store={};let now=Date.parse('2026-11-23T20:00:00Z'),calls=[];
 const options={now:()=>now,storage:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},fetch:async(url,opt)=>{calls.push(url);assert.equal(opt.credentials,'omit');return {ok:true,text:async()=>indexUrl(url)?listing:fixture};}};
 const run=async(start=game.start)=>{const g={...game,start};await a.create(options).enrich([{game:g}]);return g;};
 assert.equal((await run()).liveTvBroadcast.path,path);assert.equal(calls.length,3);assert.equal((await run()).liveTvBroadcast.path,path);assert.equal(calls.length,3);
 assert.equal((await run('2026-11-23T21:00:00Z')).liveTvBroadcast,undefined);
 now+=6*60000;options.fetch=async()=>({ok:false,status:429,headers:{get:()=> '3600'}});assert.equal((await run()).liveTvBroadcast,undefined);assert.ok(store.matchdayLiveTV.blockedUntil>now);
 let attempted=false;options.fetch=async()=>{attempted=true;throw Error();};await run();assert.equal(attempted,false);
});
test('LiveTV rejects ambiguous same-name matches and bounds event detail requests',async()=>{
 const a=load(),store={};let details=0;
 const index=[1,2,3].map(n=>listing.replace('654856765',String(n))).join('');
 const engine=a.create({now:()=>Date.parse('2026-11-23T20:00:00Z'),storage:{get:async()=>store,set:async v=>Object.assign(store,v)},fetch:async url=>{if(!indexUrl(url))details++;return {ok:true,text:async()=>indexUrl(url)?index:fixture};}});
 const g={...game};await engine.enrich([{game:g}]);assert.equal(g.liveTvBroadcast,undefined);assert.equal(details,0);
 const two=index.slice(0,index.lastIndexOf('<img'));const other=a.create({now:()=>Date.parse('2026-11-23T20:00:00Z'),storage:{get:async()=>({}),set:async()=>{}},fetch:async url=>{if(!indexUrl(url))details++;return {ok:true,text:async()=>indexUrl(url)?two:fixture};}});
 await other.enrich([{game:g}]);assert.equal(details,2);assert.equal(g.liveTvBroadcast,undefined);
});
test('LiveTV link uses the original match page with an explicit label and safe path',()=>{
 const c=vm.createContext({URLSearchParams,Date:class extends Date{static now(){return Date.parse(game.start)+3600000;}}});vm.runInContext(read('streams.js'),c);const g={...game,liveTvBroadcast:{source:'LiveTV',path,start:game.start}};
 assert.equal(c.MatchdayStreams.link(g).label,'LiveTV');assert.equal(c.MatchdayStreams.link(g).url,'https://livetv.sx'+path);
 g.liveTvBroadcast.path='//elsewhere.example/';assert.equal(c.MatchdayStreams.link(g).label,'Google');
});
test('Brazilian aliases match the recorded Internacional–Vitoria listing while excluding other Inter/Vitoria clubs',async()=>{
 const a=load(),html=readFileSync(new URL('fixtures/livetv-internacional.html',import.meta.url),'utf8');
 const listing='<img alt="Football. Brazil. Serie A"><a href="/enx/eventinfo/655394559_inter_rs_vitoria_ba/">Inter-RS &ndash; Vitoria-BA</a>',entry=a.listings(listing)[0];
 const g={title:'Internacional vs Vitória',sport:'soccer',league:'Brasileiro Serie A',start:'2026-11-23T22:30:00Z'};
 assert.equal(a.matches(g,entry),true);assert.equal(a.detail(html,entry).start,Date.parse(g.start));
 assert.equal(a.matches({...g,title:'SC Internacional RS vs EC Vitoria BA'},entry),true);
 for(const title of ['Inter Milan vs Vitoria','Internacional vs Vitoria Guimaraes','Internacional U20 vs Vitoria','Internacional Women vs Vitoria','Internacional vs Internacional'])assert.equal(a.matches({...g,title},entry),false,title);
 assert.equal(a.matches({...g,league:'Serie A'},entry),false);
 const engine=a.create({now:()=>Date.parse('2026-11-23T22:45:00Z'),storage:{get:async()=>({}),set:async()=>{}},fetch:async url=>({ok:true,text:async()=>indexUrl(url)?listing:html})});
 g.broadcast={source:'The AFC Hub',id:'JH6aqUX3ItI',start:g.start};await engine.enrich([{game:g}]);assert.equal(g.liveTvBroadcast.path,entry.path);
});
test('recorded Newcastle–Kashiwa AFC listing resolves legacy competition and full team names without crossing leagues',async()=>{
 const a=load(),html=readFileSync(new URL('fixtures/livetv-newcastle.html',import.meta.url),'utf8');
 const listing='<img alt="Football. AFC Champions League Elite"><a href="/enx/eventinfo/656762831_newcastle_jets_kashiwa_reysol/">Newcastle Jets &ndash; Kashiwa Reysol</a>',entry=a.listings(listing)[0];
 const g={title:'Newcastle vs Kashiwa',sport:'soccer',league:'AFC Champions League',start:'2026-11-24T07:45:00Z'};
 assert.equal(a.matches(g,entry),true);assert.equal(a.detail(html,entry).start,Date.parse(g.start));
 assert.equal(a.matches({...g,league:'AFC Champions League Elite'},entry),true);
 for(const patch of [{league:'EPL'},{league:'AFC Champions League Two'},{title:'Newcastle United vs Kashiwa'},{title:'Newcastle Jets Women vs Kashiwa'},{title:'Newcastle vs Kashiwa U21'}])assert.equal(a.matches({...g,...patch},entry),false);
 const options={now:()=>Date.parse('2026-11-24T08:50:00Z'),storage:{get:async()=>({}),set:async()=>{}},fetch:async url=>({ok:true,text:async()=>indexUrl(url)?listing:html})};
 await a.create(options).enrich([{game:g}]);assert.equal(g.liveTvBroadcast.path,entry.path);
 const wrongTime={...g,start:'2026-11-24T09:45:00Z'};await a.create(options).enrich([{game:wrongTime}]);assert.equal(wrongTime.liveTvBroadcast,undefined);
});
test('scheduled Kyoto–Pohang and Daejeon–Beijing listings are available before kickoff with explicit scheduled labels',async()=>{
 const a=load(),start='2026-11-24T10:00:00Z',matches=[['kyoto','657096837','Kyoto Sanga','Pohang Steelers'],['daejeon','657096838','Daejeon Citizen','Beijing Guoan']];
 const entries=matches.map(([file,id,home,away])=>({id,path:`/enx/eventinfo/${id}_${file}/`,competition:'Football. AFC Champions League Elite',teams:[home,away],html:readFileSync(new URL(`fixtures/livetv-${file}.html`,import.meta.url),'utf8')}));
 for(const e of entries){const d=a.detail(e.html,e);assert.equal(d.start,Date.parse(start));assert.equal(d.scheduled,true);assert.equal(a.detail(e.html.replaceAll('EventScheduled','EventCancelled'),e),null);assert.equal(a.detail(e.html.replaceAll('isAccessibleForFree": true','isAccessibleForFree": false'),e),null);assert.equal(a.detail(e.html.replace('2026-11-24T13:00:00+03:00','2026-11-24T14:00:00+03:00'),e),null);}
 const board=entries.map(e=>`<img alt="${e.competition}"><a href="${e.path}">${e.teams.join(' &ndash; ')}</a>`).join(''),games=entries.map(e=>({game:{title:e.teams.join(' vs '),sport:'soccer',league:'AFC Champions League',start,live:false}}));
 const engine=a.create({now:()=>Date.parse('2026-11-24T09:30:00Z'),storage:{get:async()=>({matchdayLiveTV:{at:Date.parse('2026-11-24T09:29:00Z'),entries:[],details:{}}}),set:async()=>{}},fetch:async url=>({ok:true,text:async()=>indexUrl(url)?board:entries.find(e=>url.endsWith(e.path)).html})});
 await engine.enrich(games);
 const Clock=class extends Date{static now(){return Date.parse('2026-11-24T09:30:00Z');}};const c=vm.createContext({URLSearchParams,Date:Clock});vm.runInContext(read('streams.js'),c);
 for(const {game:g} of games){assert.equal(g.liveTvBroadcast.scheduled,true);assert.equal(c.MatchdayStreams.link(g).label,'LiveTV');assert.match(c.MatchdayStreams.link(g).title,/Scheduled.*kickoff/);}
});
test('LiveTV verifies up to twelve details with two in flight and retains successful links while later games are checked',async()=>{
 const a=load(),store={};let now=Date.parse('2026-11-24T09:30:00Z'),calls=0,inFlight=0,peak=0;
 const games=Array.from({length:14},(_,i)=>({game:{title:`Home ${i} vs Away ${i}`,league:'EPL',sport:'soccer',start:'2026-11-24T10:00:00Z',live:false}}));
 const board=games.map((_,i)=>`<img alt="Football. England. Premier League"><a href="/enx/eventinfo/${i+1}_match/">Home ${i} &ndash; Away ${i}</a>`).join('');
 const engine=a.create({now:()=>now,storage:{get:async()=>store,set:async v=>Object.assign(store,v)},fetch:async url=>{if(indexUrl(url))return {ok:true,text:async()=>board};calls++;inFlight++;peak=Math.max(peak,inFlight);await new Promise(r=>setTimeout(r,2));inFlight--;const i=Number(/eventinfo\/(\d+)/.exec(url)[1])-1;return {ok:true,text:async()=>`<meta property="event:start_time" content="2026-11-24T10:00:00Z"><script type="application/ld+json">${JSON.stringify([{'@type':'VideoObject',isAccessibleForFree:true},{'@type':'BroadcastEvent',isLiveBroadcast:true,startDate:'2026-11-24T10:00:00Z',broadcastOfEvent:{'@type':'SportsEvent',startDate:'2026-11-24T10:00:00Z',competitor:[{name:`Home ${i}`},{name:`Away ${i}`}]}}])}</script>`};}});
 await engine.enrich(games);assert.equal(calls,12);assert.equal(peak,2);assert.equal(games.filter(g=>g.game.liveTvBroadcast).length,12);
 now+=6*60000;await engine.enrich(games);assert.equal(calls,14);assert.equal(games.filter(g=>g.game.liveTvBroadcast).length,14);
});
const schedule=readFileSync(new URL('fixtures/livetv-soccer-schedule-20261124.html',import.meta.url),'utf8');
const repaired=[
 ['galatasaray','399041267','Galatasaray vs Aston Villa','Champions League','17:45'],
 ['bodoe','399041225','Bodoe/Glimt vs LASK','Champions League','17:45'],
 ['realmadrid','399041269','Real Madrid vs Eindhoven','Champions League','20:00'],
 ['orlando','672893248','Orlando Pirates vs Arrows','South African Premiership','17:30'],
 ['durban','658256230','Durban City vs Polokwane','South African Premiership','17:30'],
 ['stabia','658331628','Stabia vs Catanzaro','Serie B','18:00'],
 ['masry','658331426','Al Masry vs Asyut Petroleum','Egyptian Premier League','18:00'],
 ['palermo','658490654','Palermo vs Sudtirol Bolzano','Serie B','19:00']
].map(([file,id,title,league,time])=>({file,id,title,league,sport:'soccer',live:true,start:'2026-11-24T'+time+':00Z'}));
test('real full soccer schedule retains sport, dates, short URLs and duplicated featured listings; eight previously missed games verify',async()=>{
 const a=load(),entries=a.listings(schedule,{sport:'soccer'}),seen=new Set();
 for(const g of repaired){const candidates=entries.filter(e=>a.matches(g,e));assert.equal(candidates.length,1,g.title);assert.ok(a.detail(readFileSync(new URL(`fixtures/livetv-${g.file}-20261124.html`,import.meta.url),'utf8'),candidates[0]),g.title);assert.equal(candidates[0].date.day,24);assert.ok(!seen.has(candidates[0].id));seen.add(candidates[0].id);}
 const calls=[],store={},engine=a.create({now:()=>Date.parse('2026-11-24T18:00:00Z'),storage:{get:async()=>store,set:async v=>Object.assign(store,structuredClone(v))},fetch:async(url,opt)=>{calls.push(url);assert.equal(opt.credentials,'omit');return {ok:true,text:async()=>indexUrl(url)?schedule:readFileSync(new URL(`fixtures/livetv-${repaired.find(g=>url.includes('/'+g.id+'_')).file}-20261124.html`,import.meta.url),'utf8')};}});
 const games=repaired.map(g=>({game:{...g}}));await engine.enrich(games);assert.ok(calls.some(u=>u.endsWith('/allupcomingsports/1/')));assert.equal(games.filter(x=>x.game.liveTvBroadcast).length,8);
 const count=calls.length;await engine.enrich(games);assert.equal(calls.length,count);assert.equal(games.filter(x=>x.game.liveTvBroadcast).length,8);
});
test('row parsing tolerates wrappers and long markup while unprefixed competition labels require a verified soccer schedule page',()=>{
 const a=load(),html='<title>Football / Upcoming Video Broadcasts / LiveTV</title><tr><td><img alt="Champions League"></td><td>'+('<span> </span>'.repeat(50))+'<a href="/enx/eventinfo/123_/" class="live"><b>Bodø/Glimt</b> &ndash; <span>LASK Linz</span></a><span>24 November at 18:45</span></td></tr>';
 const e=a.listings(html,{sport:'soccer'})[0];assert.ok(a.matches(repaired[1],e));assert.equal(e.path,'/enx/eventinfo/123_/');assert.equal(a.matches(repaired[1],a.listings(html)[0]),false);
 assert.equal(a.matches({...repaired[1],title:'Bodoe/Glimt Women vs LASK'},e),false);assert.equal(a.matches({...repaired[1],league:'AFC Champions League'},e),false);assert.equal(a.matches({...repaired[1],start:'2026-12-01T17:45:00Z'},e),false);
 const two=a.listings(schedule,{sport:'soccer'}).find(e=>e.id==='658017882');assert.equal(two.competition,'Football. AFC Champions League Two');assert.equal(a.matches({title:two.teams.join(' vs '),sport:'soccer',league:'AFC Champions League Two',start:'2026-11-24T16:00:00Z'},two),true);assert.equal(a.matches({title:two.teams.join(' vs '),sport:'soccer',league:'AFC Champions League',start:'2026-11-24T16:00:00Z'},two),false);
});
test('manual refresh discovers newly published schedule listings without waiting five minutes and invalidates obsolete negative caches',async()=>{
 const a=load(),store={matchdayLiveTV:{version:2,at:Date.parse('2026-11-24T18:00:00Z'),entries:[],details:{'399041225':{at:Date.parse('2026-11-24T18:00:00Z'),value:null}}}},g={...repaired[1]};let now=Date.parse('2026-11-24T18:00:00Z'),published=false,indexCalls=0;
 const engine=a.create({now:()=>now,storage:{get:async()=>store,set:async v=>Object.assign(store,structuredClone(v))},fetch:async url=>{if(indexUrl(url))indexCalls++;return {ok:true,text:async()=>indexUrl(url)?published?schedule:'':readFileSync(new URL('fixtures/livetv-bodoe-20261124.html',import.meta.url),'utf8')};}});
 await engine.enrich([{game:g}]);assert.equal(g.liveTvBroadcast,undefined);published=true;now+=31000;await engine.enrich([{game:g}]);assert.equal(g.liveTvBroadcast,undefined);await engine.enrich([{game:g}],{force:true});assert.ok(g.liveTvBroadcast);assert.equal(indexCalls,4);assert.equal(store.matchdayLiveTV.version,3);
});
test('temporary listing failures retain recently verified links; obsolete catalogue entries expire and rate limits still stop work',async()=>{
 const a=load(),store={},g={...repaired[1]};let now=Date.parse('2026-11-24T18:00:00Z'),fail=false;
 const engine=a.create({now:()=>now,storage:{get:async()=>store,set:async v=>Object.assign(store,structuredClone(v))},fetch:async url=>fail?{ok:false,status:503}:{ok:true,text:async()=>indexUrl(url)?schedule:readFileSync(new URL('fixtures/livetv-bodoe-20261124.html',import.meta.url),'utf8')}});
 await engine.enrich([{game:g}]);assert.ok(g.liveTvBroadcast);now+=6*60000;fail=true;await engine.enrich([{game:g}]);assert.ok(g.liveTvBroadcast);now+=10*60000;await engine.enrich([{game:g}]);assert.equal(g.liveTvBroadcast,undefined);
});
test('detail work has a time budget as well as a count limit and continues with the remaining games next refresh',async()=>{
 let wall=0,details=0;const a=load({Date:class extends Date{static now(){return wall;}}}),now=Date.parse('2026-11-24T18:00:00Z');
 const engine=a.create({now:()=>now,storage:{get:async()=>({}),set:async()=>{}},fetch:async url=>{if(indexUrl(url))return {ok:true,text:async()=>schedule};details++;wall+=5001;const g=repaired.find(g=>url.includes('/'+g.id+'_'));return {ok:true,text:async()=>readFileSync(new URL(`fixtures/livetv-${g.file}-20261124.html`,import.meta.url),'utf8')};}}),games=repaired.map(g=>({game:{...g}}));
 await engine.enrich(games);assert.equal(details,2);assert.equal(games.filter(x=>x.game.liveTvBroadcast).length,2);await engine.enrich(games);assert.equal(details,4);assert.equal(games.filter(x=>x.game.liveTvBroadcast).length,4);
});

test('LiveTV NBA matches exact franchises and competition without confusing other basketball leagues',()=>{
 const c=vm.createContext({AbortSignal,URLSearchParams});for(const f of ['tim-streams.js','livetv.js'])vm.runInContext(read(f),c);const a=c.MatchdayLiveTV,g={sport:'basketball',league:'NBA',title:'MEM Grizzlies at PHI 76ers',start:game.start},entry={path:'/enx/eventinfo/123_memphis_philadelphia/',competition:'Basketball. NBA',teams:['Memphis Grizzlies','Philadelphia 76ers']};
 assert.equal(a.matches(g,entry),true);assert.equal(a.matches(g,{...entry,competition:'Basketball. WNBA'}),false);assert.equal(a.matches({...g,title:'MEM Grizzlies at PHX Suns'},entry),false);
});
