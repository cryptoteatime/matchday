import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';import {JSDOM} from 'jsdom';
const read=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8'),now=Date.parse('2026-12-16T17:00Z');
const m={id:'saudi',type:'soccer_game',title:'Al Shabab vs Al Suqoor',start_date:'2026-12-16T14:45Z',details:{league:'Saudi Pro League'}};
const entry=(name,rank,points=23)=>({team:{displayName:name},stats:[{name:'rank',value:rank},{name:'points',value:points},{name:'gamesPlayed',value:15}]});
const payload=()=>({season:{year:2026,startDate:'2026-07-01',endDate:'2027-07-01',displayName:'2026–27 Saudi Pro League'},children:[{standings:{season:2026,entries:[entry('Al Shabab',1),entry('NEOM SC',2)]}}]});
function api(){const c=vm.createContext({URLSearchParams,AbortSignal,console});for(const n of ['sports.js','context.js','live-backup.js','league-ranks.js'])vm.runInContext(read(n),c);return c;}
test('league standings use exact shared aliases, authentic season and table positions; no guessed youth or group ranks',async()=>{
 const c=api(),d=payload(),calls=[];const f=c.MatchdayLeagueRanks.create({now:()=>now,resource:async(p,k,url,o)=>{calls.push(url);return {at:now,data:o.parse(JSON.stringify(d))};}});
 const r=await f.get(m);assert.deepEqual([...r.teams.map(t=>t.rank)],[1,2]);assert.equal(r.teams[1].name,'Al Suqoor');assert.match(calls[0],/soccer\/ksa\.1\/standings\?season=2026$/);assert.equal(await f.get({...m,title:'Al Shabab vs Neom Women'}),null);
 for(const mutate of [d=>d.season.year=2025,d=>d.children.push(d.children[0]),d=>d.children[0].standings.entries[0].stats[0].value=99]){const x=payload();mutate(x);assert.throws(()=>c.MatchdayLeagueRanks.table(x,2026));}
 const cup=await f.get({...m,details:{league:'Champions League'}});assert.equal(cup,null);
});
test('standings share persistent context requests across games and reloads; expire once without changing original timestamps',async()=>{
 const c=api(),stored={};let time=now,calls=0;const storage={get:async()=>structuredClone(stored),set:async v=>Object.assign(stored,structuredClone(v))};
 const worker=()=>{const context=c.MatchdayContext.create({storage,now:()=>time,fetch:async()=>{calls++;return {ok:true,headers:{get:()=>null},text:async()=>JSON.stringify(payload())};}});return c.MatchdayLeagueRanks.create({resource:context.resource,now:()=>time});};
 const a=worker();const [r,s]=await Promise.all([a.get(m),a.get({...m,id:'other'})]);assert.equal(calls,1);assert.equal(r.at,s.at);time+=30000;assert.equal((await worker().get(m)).at,now);assert.equal(calls,1);time+=6*3600000;assert.ok(await worker().get(m));assert.equal(calls,2);
});
test('missing/stale standings never produce badges and the per-pass league budget stays bounded',async()=>{
 const c=api();let calls=0;const f=c.MatchdayLeagueRanks.create({now:()=>now,resource:async(p,k,url,o)=>{calls++;return {at:now-6*3600000,stale:true,data:o.parse(JSON.stringify(payload()))};}});assert.equal(await f.get(m),null);
 const entries=['Saudi Pro League','EPL','La Liga','Serie A','Bundesliga'].map(league=>({milestone:{...m,details:{league}},game:{sport:'soccer'}}));await f.enrich(entries);assert.equal(calls,4);assert.ok(entries.every(e=>!e.game.leagueRanks));
});
test('Kalshi page ranks annotate names, preserve original heading/ticket nodes, survive rerenders and remove on navigation',async t=>{
 const dom=new JSDOM('<main><h1><span>Saudi Pro League</span><span id="original">Al Shabab vs Al Suqoor</span></h1><input id="price" value="85"></main>',{url:'https://kalshi.com/markets/kxsaudiplgame/a/event',runScripts:'outside-only'});t.after(()=>dom.window.close());const w=dom.window;let calls=0;const original=w.document.getElementById('original'),price=w.document.getElementById('price');
 w.chrome={runtime:{sendMessage:async()=>{calls++;return {ok:true,ranks:{at:Date.now(),league:'Saudi Pro League',teams:[{name:'Al Shabab',rank:6,points:23,played:15},{name:'NEOM SC',rank:7,points:23,played:16}]}};}}};w.eval(read('context.js'));w.eval(read('league-ranks-page.js'));await new Promise(r=>setTimeout(r,300));
 assert.equal(w.document.querySelector('[data-matchday-ranked-heading]').textContent,'Al Shabab#6 vs Al Suqoor#7');assert.equal(w.document.getElementById('original'),original);assert.equal(original.textContent,'Al Shabab vs Al Suqoor');assert.equal(w.document.getElementById('price'),price);assert.equal(price.value,'85');assert.equal(calls,1);
 w.document.querySelector('[data-matchday-ranked-heading]').remove();await new Promise(r=>setTimeout(r,300));assert.equal(w.document.querySelectorAll('.matchday-league-rank').length,2);assert.equal(calls,1);
 w.history.pushState({},'','/portfolio');w.dispatchEvent(new w.PopStateEvent('popstate'));await new Promise(r=>setTimeout(r,300));assert.equal(w.document.querySelector('[data-matchday-ranked-heading]'),null);assert.equal(original.hasAttribute('data-matchday-rank-original'),false);
});
test('companion renders compact league positions next to names, retaining Min / goal and Compare',async t=>{
 const dom=new JSDOM(read('sidebar.html'),{url:'https://extension.test/sidebar.html',runScripts:'outside-only'});t.after(()=>dom.window.close());const w=dom.window,at=Date.now();
 const g={id:'ranked',sport:'soccer',title:m.title,league:'Saudi Pro League',homeIndex:0,start:new Date(at-1200000).toISOString(),url:'https://kalshi.com/markets/kxsaudiplgame/game/example',live:true,receivedAt:at,elapsedMinutes:20,soccerPeriod:1,remaining:4200,total:1,score:'1 – 0',stage:"1st - 20'",leagueRanks:{at,league:'Saudi Pro League',teams:[{rank:6,points:23,played:15},{rank:7,points:23,played:16}]}};
 w.chrome={storage:{local:{get:async()=>({matchdayPreferences:{marketMode:'all'}}),set:async()=>{}},onChanged:{addListener(){}}},runtime:{sendMessage:async()=>({ok:true,games:[g],fetchedAt:at})}};for(const s of w.document.querySelectorAll('script[src]'))w.eval(read(s.getAttribute('src')));await new Promise(r=>setTimeout(r,40));const card=w.document.querySelector('article');assert.match(card.querySelector('h2').textContent,/Al Shabab#6.*NEOM SC#7/);assert.match(card.textContent,/Min \/ goal/);assert.ok(card.querySelector('[data-compare]'));assert.match(card.querySelector('.league-rank').title,/23 pts/);
});
test('published standings supplements retain the table source time instead of extending freshness after reload',()=>{
 const c=vm.createContext({URL,URLSearchParams,AbortSignal,console,setTimeout});c.chrome={runtime:{},storage:{local:{get:async()=>({}),set:async()=>{}}}};
 // Exercise the production publication function with a previously cached table.
 const source=read('background.js'),start=source.indexOf('function publishSupplements('),end=source.indexOf('\nfunction comparisonMilestone',start);
 vm.runInContext(`const supplements=new Map(),extraFields=['leagueRanks'];let writes=0;function persistSupplements(){writes++;}function applySupplements(){}const cache=null;${source.slice(start,end)}`,c);
 const sourceAt=Date.now()-5*3600000;c.entry={game:{id:'same',start:m.start_date,leagueRanks:{at:sourceAt,teams:[{rank:1},{rank:2}]}}};vm.runInContext("publishSupplements([entry],['leagueRanks'])",c);assert.equal(vm.runInContext("supplements.get('same').fields.leagueRanks.at",c),sourceAt);
});
