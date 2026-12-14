import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
const source=n=>fs.readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
const plain=v=>JSON.parse(JSON.stringify(v));
const start=Date.parse('2026-12-08T23:00Z'),page='https://www.sofascore.com/football/match/alianza-lima-universitario-de-deportes/fWslW#id:17701829';
const identity={home:'Universitario de Deportes',away:'Alianza Lima',start};
const milestone={id:'peru',title:'Universitario vs Alianza Lima',start_date:new Date(start).toISOString()},game={id:'peru',sport:'soccer',live:true,homeScore:0,awayScore:0,elapsedMinutes:60};
const active=[{milestone,game}];
function harness(){
 const c=vm.createContext({URL,Date});for(const n of ['context.js','sofascore.js'])vm.runInContext(source(n),c);
 const store={matchdayDataKeys:{kept:true},matchdayForecastSettings:{kept:true}},rows=new Map(),opens=[],closes=[],messages=[];let clock=start+3600000,next=8,writes=0;
 const storage={get:async()=>structuredClone(store),set:async v=>{writes++;Object.assign(store,plain(v));}},tabs={create:async v=>{const t={id:next++,...v};opens.push(t);rows.set(t.id,t);return t;},get:async id=>{if(!rows.has(id))throw Error('gone');return rows.get(id);},remove:async id=>{closes.push(id);rows.delete(id);},sendMessage:async(id,m)=>messages.push({id,...m})};
 const make=()=>c.MatchdaySofascore.create({storage,tabs,runtime:{id:'test'},now:()=>clock}),sender=()=>({id:'test',frameId:0,tab:{id:store.matchdaySofaPages.worker.id},url:rows.get(store.matchdaySofaPages.worker.id).url});
 return {api:c.MatchdaySofascore,store,rows,opens,closes,messages,make,sender,get clock(){return clock;},set clock(v){clock=v;},get writes(){return writes;},get worker(){return store.matchdaySofaPages.worker;}};
}
async function directory(h,engine,rows=[{url:page,home:identity.home,away:identity.away}]){
 await engine.tick(active);assert.equal(h.worker.kind,'directory');assert.equal(h.opens.at(-1).active,false);
 const sender=h.sender(),nonce=h.worker.nonce;assert.equal(await engine.lookup({at:h.clock,rows},sender,nonce),true);await engine.done(sender,nonce);
}
test('observed public schedule rows retain exact event IDs and both full team names; unrelated, unsafe and ambiguous event links are rejected',()=>{
 const a=harness().api,dom=new JSDOM(`<main>
 <a data-id="17701829" href="/football/match/alianza-lima-universitario-de-deportes/fWslW#id:17701829"><button aria-label="Favourite Universitario de Deportes - Alianza Lima"></button></a>
 <a data-id="16395269" href="/football/match/albirex-niigata-inac-kobe-leonessa/vKLbsxKLb#id:16395269"><button aria-label="Favourite INAC Kobe Leonessa - Albirex Niigata"></button></a>
 <a data-id="1" href="https://evil.test/football/match/home-away/x#id:1"><button aria-label="Favourite Home - Away"></button></a>
 <a data-id="3" href="/football/match/home-away/x#id:4"><button aria-label="Favourite Home - Away"></button></a>
 <a data-id="5" href="/basketball/match/home-away/x#id:5"><button aria-label="Favourite Home - Away"></button></a>
 </main><a data-id="6" href="/football/match/home-away/x#id:6"><button aria-label="Favourite Home - Away"></button></a>`);
 const r=a.directory(dom.window.document,'https://www.sofascore.com/',start);assert.equal(r.rows.length,2);assert.equal(r.rows[0].url,page);assert.equal(r.rows[0].home,identity.home);
 assert.equal(a.url(page+',tab:statistics'),page);assert.equal(a.url(page+',tab:lineups'),page);assert.equal(a.url(page+',id:99'),null);assert.equal(a.url(page+'?token=private'),null);assert.equal(a.url('https://u:p@www.sofascore.com/football/match/home-away/x'),null);
 assert.equal(a.directory(dom.window.document,'https://evil.test',start),null);dom.window.close();
});
test('cold background lookup learns a verified event without a visited page, captures fresh stats, then resumes from persistent links and deadlines',async()=>{
 const h=harness();let engine=h.make();await directory(h,engine);h.clock+=60000;await engine.tick(active);
 assert.equal(h.worker.kind,'match');assert.equal(h.opens.at(-1).url,page+',tab:statistics');const sender=h.sender(),nonce=h.worker.nonce;
 assert.equal(await engine.lookup({url:page,identity},sender,nonce),true);
 const raw={schema:1,url:page,at:h.clock,identity:{...identity,score:[0,0],minute:60},stats:{home:{shots:0,onTarget:0,possession:40},away:{shots:7,onTarget:1,possession:60}}};
 assert.equal(await engine.receive(raw,sender),true);assert.equal(engine.forGame(milestone,game).statsData.stats.home.shots,0);await engine.done(sender,nonce);
 const original=h.store.matchdaySofaPages.entries[0].statsAt;engine=h.make();await engine.ready;await engine.tick(active);assert.equal(h.opens.length,2);assert.equal(engine.forGame(milestone,game).statsData.at,original);
 h.clock+=120000;await engine.tick(active);assert.equal(h.worker.kind,'match');assert.equal(h.opens.length,3);assert.equal(h.store.matchdaySofaPages.links.length,1);assert.equal(h.store.matchdaySofaPages.directoryAt,start+3600000);
 assert.deepEqual(h.store.matchdayDataKeys,{kept:true});assert.deepEqual(h.store.matchdayForecastSettings,{kept:true});
});
test('event-ID migration preserves original stat times, while upcoming games neither open pages nor become forecasts before confirmed live',async()=>{
 const h=harness(),engine=h.make(),base=page.split('#')[0],sender={id:'test',frameId:0,url:base,tab:{id:99}},raw={schema:1,url:base,at:h.clock,identity:{...identity,score:[0,0],minute:60},stats:{home:{shots:0},away:{shots:7}}};
 await engine.receive(raw,sender);const original=h.clock;h.clock+=60000;await engine.receive({...raw,url:page,at:h.clock},{...sender,url:page});
 assert.equal(h.store.matchdaySofaPages.entries.length,1);assert.equal(h.store.matchdaySofaPages.entries[0].url,page);assert.equal(h.store.matchdaySofaPages.entries[0].statsAt,original);
 const future={...milestone,id:'future',start_date:new Date(h.clock+60000).toISOString()},h2=harness(),e2=h2.make();await directory(h2,e2);h2.clock+=60000;await e2.tick([{milestone:future,game:{id:'future',sport:'soccer',future:true,live:false}}]);
 assert.equal(h2.worker,null);assert.equal(h2.opens.length,1,'the earlier fixture directory is the only page opened');assert.equal(e2.forGame(future,{...game,live:false}),null);assert.equal(h2.store.matchdaySofaPages.entries.length,0);
 h2.clock+=60000;await e2.tick([{milestone:future,game:{...game,id:'future'}}]);assert.equal(h2.worker.kind,'match','the same candidate is still collected when confirmed live');assert.equal(await e2.lookup({url:page,identity:{...identity,start:Date.parse(future.start_date)}},h2.sender(),h2.worker.nonce),true);
});
test('candidate links never become verified from names alone: wrong kickoff, home/away, event, nonce and foreign sender remain rejected',async()=>{
 const h=harness();let engine=h.make();await directory(h,engine);h.clock+=60000;await engine.tick(active);const s=h.sender(),n=h.worker.nonce;
 for(const [data,sender,nonce] of [[{url:page,identity:{...identity,start:start+86400000}},s,n],[{url:page,identity:{home:identity.away,away:identity.home,start}},s,n],[{url:page.replace('17701829','17701830'),identity},s,n],[{url:page,identity},{...s,id:'foreign'},n],[{url:page,identity},{...s,frameId:1},n],[{url:page,identity},s,'wrong']])assert.equal(await engine.lookup(data,sender,nonce),false);
 assert.equal(h.store.matchdaySofaPages.links.length,0);await engine.done(s,n);engine=h.make();await engine.ready;h.clock+=60000;await engine.tick(active);assert.equal(h.opens.length,2,'negative attempt survives restart');
 const writes=h.writes;await engine.tick(active);assert.equal(h.writes,writes,'idle ticks do not rewrite the catalogue');
});
test('one cached directory serves several matches; missing or duplicate candidates back off, protected youth identities never merge, and bounded workers survive reload',async()=>{
 const h=harness();let engine=h.make();await directory(h,engine,[{url:page,home:'Universitario de Deportes U23',away:'Alianza Lima U23'}]);h.clock+=60000;await engine.tick(active);assert.equal(h.opens.length,1);const deadline=h.store.matchdaySofaPages.lookups[0].next;
 engine=h.make();await engine.ready;h.clock+=60000;await engine.tick(active);assert.equal(h.opens.length,1);assert.equal(h.store.matchdaySofaPages.lookups[0].next,deadline);
 h.clock=deadline;await engine.tick(active);assert.equal(h.worker.kind,'directory');assert.equal(h.opens.length,2);const id=h.worker.id,nonce=h.worker.nonce;
 engine=h.make();await engine.ready;h.clock+=15000;await engine.tick(active);assert.equal(h.opens.length,2);assert.equal(h.messages.at(-1).nonce,nonce);
 h.rows.get(id).active=true;await engine.tick(active);assert.equal(h.closes.includes(id),false);assert.equal(h.worker,null,'user taking a page relinquishes automation');
});
test('duplicate event candidates are not guessed and closed-sidebar discovery cannot starve behind repeatedly due known games',async()=>{
 const h=harness(),engine=h.make();await directory(h,engine,[{url:page,home:identity.home,away:identity.away},{url:page.replace('17701829','17701830'),home:identity.home,away:identity.away}]);h.clock+=60000;await engine.tick(active);assert.equal(h.opens.length,1);assert.equal(h.store.matchdaySofaPages.lookups.length,1);
 h.clock+=600000;const known={id:'known',title:'Home vs Away',start_date:new Date(start).toISOString()};
 await engine.receive({schema:1,url:'https://www.sofascore.com/football/match/home-away/x',at:h.clock,identity:{home:'Home',away:'Away',start,score:[0,0],minute:70},stats:{home:{shots:1},away:{shots:2}}},{id:'test',frameId:0,url:'https://www.sofascore.com/football/match/home-away/x',tab:{id:99}});
 await engine.tick([{milestone:known,game:{...game,id:'known'}},...active],{priority:['known','peru']});assert.equal(h.worker.kind,'directory','unknown match discovery gets a turn before repeat refreshes');
});
test('a cold or restarted worker stays idle for upcoming, explicitly paused and hidden soccer; confirmed live resumes discovery without clearing settings',async()=>{
 const h=harness();let engine=h.make();
 const skip=async()=>{for(const flags of [{live:false,future:true},{live:true,paused:true},{live:true,paused:true,delayed:true,pauseLabel:'WEATHER'},{live:true,future:true}])await engine.tick([{milestone,game:{...game,...flags}}]);await engine.tick(active,{hidden:['soccer']});};
 await skip();h.clock+=600000;engine=h.make();await engine.ready;await skip();assert.equal(h.opens.length,0);assert.equal(h.writes,0,'idle startup neither opens a directory nor rewrites source state');
 await engine.tick(active);assert.equal(h.worker.kind,'directory');assert.deepEqual(h.store.matchdayDataKeys,{kept:true});assert.deepEqual(h.store.matchdayForecastSettings,{kept:true});
});
test('the installed directory content script gathers default and live rows only in its owned hidden page, then acknowledges completion',async()=>{
 const row=(id,home,away)=>`<a data-id="${id}" href="/football/match/home-away/x#id:${id}"><button aria-label="Favourite ${home} - ${away}"></button></a>`;
 const dom=new JSDOM(`<main><button id="live">Live (1)</button><div id="matches">${row('1','Home','Away')}</div></main>`,{url:'https://www.sofascore.com/'}),sent=[];let listener,resolve,hidden=true,clicks=0;
 Object.defineProperty(dom.window.document,'hidden',{get:()=>hidden});dom.window.document.getElementById('live').onclick=()=>{clicks++;dom.window.document.getElementById('matches').innerHTML=row('2','Another','Opponent');};
 const c=vm.createContext({URL,Date,document:dom.window.document,window:dom.window,location:dom.window.location,MutationObserver:dom.window.MutationObserver,setTimeout:fn=>setTimeout(fn,0),chrome:{runtime:{id:'test',onMessage:{addListener:fn=>listener=fn},sendMessage:async m=>{sent.push(plain(m));if(m.type==='matchday:sofa-done')resolve?.();return {ok:m.type==='matchday:sofa-permit'?hidden:true};}}}});
 for(const n of ['sofascore.js','sofascore-page.js'])vm.runInContext(source(n),c);
 listener({type:'matchday:sofa-probe',kind:'directory',nonce:'x'},{id:'foreign'});hidden=false;listener({type:'matchday:sofa-probe',kind:'directory',nonce:'x'},{id:'test'});await new Promise(setImmediate);assert.equal(clicks,0);
 hidden=true;const done=new Promise(r=>resolve=r);listener({type:'matchday:sofa-probe',kind:'directory',nonce:'x'},{id:'test'});await done;
 assert.equal(clicks,1);assert.deepEqual(sent.find(m=>m.type==='matchday:sofa-lookup').data.rows.map(r=>r.url.split('#')[1]),['id:1','id:2']);assert.equal(sent.at(-1).nonce,'x');assert.ok(sent.every(m=>!JSON.stringify(m).includes('PRIVATE')));dom.window.close();
});
test('a past-start missing scoreboard gets a bounded background lookup while future and explicit weather pauses stay excluded',async()=>{
 const h=harness(),engine=h.make(),waiting=[{milestone,game:{...game,live:false,paused:true,delayed:true,pauseLabel:'DATA DELAYED',score:'',total:null}}];
 await engine.tick(waiting);assert.equal(h.worker.kind,'directory');await engine.lookup({at:h.clock,rows:[{url:page,home:identity.home,away:identity.away}]},h.sender(),h.worker.nonce);await engine.done(h.sender(),h.worker.nonce);h.clock+=60000;await engine.tick(waiting);assert.equal(h.worker.kind,'match');assert.equal(await engine.lookup({url:page,identity},h.sender(),h.worker.nonce),true);assert.equal(engine.scoreForGame(milestone,waiting[0].game),null,'directory and metadata alone never prove a live score');
});
test('owned halftime checks renew only status confirmation, survive restart and never re-age scores or stats from repeated passive captures',async()=>{
 const h=harness();let engine=h.make();await directory(h,engine);h.clock+=60000;await engine.tick(active);let sender=h.sender(),nonce=h.worker.nonce;
 const first=h.clock,raw={schema:1,url:page,at:first,live:true,phase:'halftime',identity:{...identity,score:[1,2],minute:45},stats:{home:{shots:4},away:{shots:7}}},waiting={...game,delayed:true,paused:true,pauseLabel:'DATA DELAYED',score:''};
 await engine.receive(raw,sender,nonce);await engine.done(sender,nonce);assert.equal(engine.scoreForGame(milestone,waiting).stage,'Halftime');h.clock+=190000;
 await engine.receive({...raw,at:h.clock},sender,'wrong');assert.equal(engine.scoreForGame(milestone,waiting),null,'passive repeat does not extend confirmation');await engine.tick(active);sender=h.sender();nonce=h.worker.nonce;await engine.receive({...raw,at:h.clock},sender,nonce);await engine.done(sender,nonce);
 let g=engine.scoreForGame(milestone,waiting);assert.equal(g.stage,'Halftime');assert.equal(g.remaining,2700);assert.equal(g.receivedAt,first);assert.equal(g.scoreCheckedAt,h.clock);assert.equal(engine.forGame(milestone,{...waiting,...g}).statsData.at,first);
 engine=h.make();await engine.ready;assert.equal(engine.scoreForGame(milestone,waiting).scoreCheckedAt,h.clock);h.clock+=180001;assert.equal(engine.scoreForGame(milestone,waiting),null,'confirmation has a real deadline');
 h.clock=first+26*60000;await engine.tick(active);await engine.receive({...raw,at:h.clock},h.sender(),h.worker.nonce);assert.equal(engine.scoreForGame(milestone,waiting),null,'repeated unchanged halftime cannot persist indefinitely');
});
test('owned match collection follows primary tab anchors, captures asynchronously rendered stats and returns to Statistics for ongoing updates',async()=>{
 const event={'@type':'SportsEvent',sport:'Football',homeTeam:{name:identity.home,url:'https://www.sofascore.com/football/team/home/1'},awayTeam:{name:identity.away,url:'https://www.sofascore.com/football/team/away/2'},startDate:new Date(start).toISOString()},dom=new JSDOM(`<script type="application/ld+json">${JSON.stringify(event)}</script><div><a href="/football/team/home/1">Home</a><span>1 - 2</span><span class="c_status.live">Halftime</span><a href="/football/team/away/2">Away</a></div><button role="tab"><a id="stats" href="#id:17701829,tab:statistics">Statistics</a></button><button role="tab"><a id="lineups" href="#id:17701829,tab:lineups">Lineups</a></button><button role="tab">Player stats</button><div id="panels"></div><table></table>`,{url:page}),doc=dom.window.document,sent=[];let listener,resolve,view='lineups',statsVisits=0;
 Object.defineProperty(doc,'hidden',{value:false});doc.getElementById('stats').onclick=e=>{e.preventDefault();statsVisits++;view='statistics';setTimeout(()=>doc.getElementById('panels').innerHTML='<div role="tabpanel" id="_r_x_-tabpanel-statistics"><button role="tab" aria-selected="true">All</button><div role="tabpanel" id="_r_y_-tabpanel-ALL"><div><bdi>2</bdi><div><span>Total shots</span></div><bdi>7</bdi></div></div></div>',0);};doc.getElementById('lineups').onclick=e=>{e.preventDefault();view='lineups';doc.getElementById('panels').innerHTML='';};
 const c=vm.createContext({URL,Date,document:doc,window:dom.window,location:dom.window.location,MutationObserver:dom.window.MutationObserver,setTimeout:fn=>setTimeout(fn,0),chrome:{runtime:{id:'test',onMessage:{addListener:f=>listener=f},sendMessage:async m=>{sent.push(plain(m));if(m.type==='matchday:sofa-done')resolve?.();return {ok:true};}}}});for(const n of ['sofascore.js','sofascore-page.js'])vm.runInContext(source(n),c);
 const done=new Promise(r=>resolve=r);listener({type:'matchday:sofa-probe',kind:'match',nonce:'verified-job'},{id:'test'});await done;
 assert.equal(view,'statistics');assert.equal(statsVisits,2);assert.ok(sent.some(m=>m.type==='matchday:sofa-page'&&m.nonce==='verified-job'&&m.data.phase==='halftime'));assert.ok(sent.some(m=>m.type==='matchday:sofa-page'&&m.data.stats?.away.shots===7));dom.window.close();
});
test('source permission checks require the recorded nonce, top frame, current matching page and inactive owned transport',async()=>{
 const h=harness(),engine=h.make();await directory(h,engine);h.clock+=60000;await engine.tick(active);const s=h.sender(),nonce=h.worker.nonce;
 assert.equal(await engine.permit(s,nonce),true);assert.equal(await engine.permit(s,'wrong'),false);assert.equal(await engine.permit({...s,id:'other'},nonce),false);assert.equal(await engine.permit({...s,frameId:1},nonce),false);
 h.rows.get(s.tab.id).active=true;assert.equal(await engine.permit(s,nonce),false);assert.equal(await engine.lookup({url:page,identity},s,nonce),false);h.rows.get(s.tab.id).active=false;h.rows.get(s.tab.id).url='https://example.com/';assert.equal(await engine.permit(s,nonce),false);
});
test('women aliases are provisional directory candidates only until source competition and kickoff verify the exact fixture',async()=>{
 const h=harness(),a=h.api,m={id:'women',title:'Western Sydney Wanderers vs Newcastle United Jets Women',start_date:new Date(start).toISOString(),details:{league:'Australia A League Women'}},i={home:'Western Sydney Wanderers',away:'Newcastle Jets',start};
 assert.equal(a.matches(m,{provisional:true,identity:i}),true);assert.equal(a.matches(m,{identity:i}),false);assert.equal(a.matches(m,{identity:{...i,competition:'A-League Men 26/27'}}),false);
 assert.equal(a.matches(m,{identity:{...i,competition:'A-League Women 26/27 Round 7'}}),true);assert.equal(a.matches(m,{identity:{...i,start:start+120000,competition:'A-League Women'}}),false);assert.equal(a.matches({...m,title:m.title.replace('Wanderers','Wanderers U23')},{provisional:true,identity:i}),false);
 assert.equal(a.matches({title:'Adelaide vs Macarthur',start_date:m.start_date},{identity:{home:'Adelaide United',away:'Macarthur FC',start}}),true);
 const page='https://www.sofascore.com/football/match/western-sydney-wanderers-newcastle-jets/cHubsiHub#id:16893042',engine=h.make(),list=[{milestone:m,game:{...game,id:m.id}}];await engine.tick(list);await engine.lookup({at:h.clock,rows:[{url:page,home:i.home,away:i.away}]},h.sender(),h.worker.nonce);await engine.done(h.sender(),h.worker.nonce);h.clock+=60000;await engine.tick(list);assert.equal(h.worker.kind,'match');assert.equal(await engine.lookup({url:page,identity:i},h.sender(),h.worker.nonce),false);assert.equal(await engine.lookup({url:page,identity:{...i,competition:'A-League Women'}},h.sender(),h.worker.nonce),true);
});
test('cold unentered candidates cannot starve behind repeatedly due entered matches, including after restart',async()=>{
 const h=harness();let engine=h.make();await directory(h,engine);h.clock+=60000;
 const known={id:'held',title:'Home vs Away',start_date:new Date(start).toISOString()},knownPage='https://www.sofascore.com/football/match/home-away/x';await engine.receive({schema:1,url:knownPage,at:h.clock,identity:{home:'Home',away:'Away',start,score:[0,0],minute:60},live:true,clock:'60:00'},{id:'test',frameId:0,url:knownPage,tab:{id:90}});
 h.store.matchdaySofaPages.entries.find(r=>r.url===knownPage).attempt=h.clock-120000;engine=h.make();await engine.ready;await engine.tick([{milestone:known,game:{...game,id:'held'}},...active],{priority:['held']});assert.equal(h.worker.target.id,'peru');
});
test('past-kickoff primary pregame may be independently checked, without treating scheduled time as proof of play',async()=>{
 const h=harness(),engine=h.make(),waiting={...game,live:false,future:true,awaitingStart:true};await directory(h,engine);h.clock+=60000;await engine.tick([{milestone,game:waiting}]);assert.equal(h.worker.kind,'match');assert.equal(engine.scoreForGame(milestone,waiting),null);
 await engine.receive({schema:1,url:page,at:h.clock,identity:{...identity,score:[1,0],minute:12},live:true,clock:'12:00'},h.sender(),h.worker.nonce);const g=engine.scoreForGame(milestone,waiting);assert.equal(g.live,true);assert.equal(g.future,false);assert.equal(g.score,'1 – 0');assert.equal(engine.scoreForGame({...milestone,start_date:new Date(h.clock+1).toISOString()},waiting),null);
});

test('the directory opens leagues even when background timers never fire, keeps Live selected and never clicks unrelated expanders',async()=>{
 const row=id=>`<a data-id="${id}" href="/football/match/home-away/x#id:${id}"><button aria-label="Favourite Home${id} - Away${id}"></button></a>`;
 const dom=new JSDOM(`<main><button id="live" aria-pressed="true">Live (2)</button><button id="calendar" aria-haspopup="dialog" aria-expanded="false">Today Calendar</button><a href="/football/tournament/test/league/1"><bdi id="league1">League 1</bdi></a><button id="one" aria-labelledby="league1" aria-expanded="false"></button><a href="/football/tournament/test/league/2"><bdi id="league2">League 2</bdi></a><button id="two" aria-labelledby="league2" aria-expanded="false"></button><button id="other" aria-labelledby="unrelated" aria-expanded="false"></button><bdi id="unrelated">Profile</bdi><div id="rows"></div></main>`,{url:'https://www.sofascore.com/football'}),sent=[];let listener,resolve,allowed=true,blockedClicks=0,opens=0;
 for(const id of ['live','calendar','other'])dom.window.document.getElementById(id).onclick=()=>blockedClicks++;
 for(const [id,n]of [['one',1],['two',2]])dom.window.document.getElementById(id).onclick=e=>{opens++;e.currentTarget.setAttribute('aria-expanded','true');dom.window.document.getElementById('rows').insertAdjacentHTML('beforeend',row(n));};
 const c=vm.createContext({URL,Date,document:dom.window.document,window:dom.window,location:dom.window.location,MutationObserver:dom.window.MutationObserver,setTimeout:()=>0,chrome:{runtime:{id:'test',onMessage:{addListener:fn=>listener=fn},sendMessage:async m=>{sent.push(plain(m));if(m.type==='matchday:sofa-done')resolve?.();return {ok:m.type==='matchday:sofa-permit'?allowed:true};}}}});
 for(const n of ['sofascore.js','sofascore-page.js'])vm.runInContext(source(n),c);
 const probe=async()=>{const done=new Promise(r=>resolve=r);listener({type:'matchday:sofa-probe',kind:'directory',nonce:'n'},{id:'test'});await done;};
 await probe();assert.equal(opens,2);assert.equal(blockedClicks,0);assert.equal(sent.find(m=>m.type==='matchday:sofa-lookup').data.rows.length,2);assert.deepEqual(sent.find(m=>m.type==='matchday:sofa-lookup').data.view,{expanded:2,collapsed:0,live:true});await probe();assert.equal(opens,2,'repeat probes do not collapse leagues or toggle Live off');allowed=false;dom.window.document.getElementById('one').setAttribute('aria-expanded','false');await probe();assert.equal(opens,2,'ownership denial stops all controls');dom.window.close();
});

test('an explicit hub check uses the normal owned nonce and preserves automatic directory deadlines',async()=>{
 const h=harness(),engine=h.make();await directory(h,engine);const prior=h.store.matchdaySofaPages.directoryNext,at=h.store.matchdaySofaPages.directoryAt;assert.equal(await engine.refreshDirectory(),true);assert.equal(h.worker.kind,'directory');assert.equal(await engine.refreshDirectory(),false,'one explicit worker at a time');assert.equal(h.store.matchdaySofaPages.directoryNext,prior);assert.equal(h.store.matchdaySofaPages.directoryAt,at);assert.equal(await engine.lookup({at:h.clock,rows:[{url:page,home:identity.home,away:identity.away}],view:{expanded:17,collapsed:0,live:true}},h.sender(),h.worker.nonce),true);assert.deepEqual(h.store.matchdaySofaPages.directoryView,{at:h.clock,expanded:17,collapsed:0,live:true});await engine.done(h.sender(),h.worker.nonce);const next=h.make();await next.ready;assert.deepEqual(h.store.matchdaySofaPages.directoryView,{at:h.clock,expanded:17,collapsed:0,live:true});assert.equal(h.store.matchdaySofaPages.directoryNext,prior);
});
