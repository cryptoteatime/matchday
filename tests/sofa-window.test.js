import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=n=>fs.readFileSync(new URL('../src/'+n,import.meta.url),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
const page='https://www.sofascore.com/football/match/home-away/x#id:123,tab:statistics';
function harness(){
 const c=vm.createContext({URL,Date}),store={matchdayForecastSettings:{kept:true},matchdayDataKeys:{kept:true}},wins=new Map(),pages=new Map(),opens=[],updates=[],windowUpdates=[],removed=[],sent=[],reloads=[];let noReader=false,redirect=false,version='1.77.14',windowId=40,tabId=80,clock=Date.now(),failGet=false,failCreate=false,minimized=true,refuseMinimize=false,pendingSource=false,delayedMinimize=false,pauses=0;
 for(const n of ['sofascore.js','sofascore-standings.js','sofa-window.js'])vm.runInContext(source(n),c);
 const storage={get:async key=>({[key]:structuredClone(store[key])}),set:async v=>Object.assign(store,plain(v))},runtime={id:'test',getManifest:()=>({version}),getURL:n=>'chrome-extension://test/'+n};
 const windows={create:async v=>{opens.push(v);if(failCreate)throw Error('create failed');const win={id:windowId++,type:v.type,state:minimized?v.state:'normal',focused:false,incognito:false},tab={id:tabId++,windowId:win.id,url:v.url,active:true};wins.set(win.id,win);pages.set(tab.id,tab);return {...win,tabs:[tab]};},get:async id=>{if(failGet)throw Error('transient API failure');const w=wins.get(id);if(!w)throw Error('No window with id '+id);return {...w,tabs:[...pages.values()].filter(t=>t.windowId===id)};},remove:async id=>{removed.push(id);wins.delete(id);for(const [tid,t]of pages)if(t.windowId===id)pages.delete(tid);}};
 const tabOpens=[];const tabs={reload:async id=>{reloads.push(id);},create:async v=>{assert.ok(Number.isInteger(v.windowId),'must explicitly use the owned source window');assert.ok(wins.has(v.windowId));assert.equal(v.active,false);tabOpens.push(v);const tab={id:tabId++,windowId:redirect?999:v.windowId,url:v.url,active:false};pages.set(tab.id,tab);return {...tab};},get:async id=>{if(!pages.has(id))throw Error('No tab');return {...pages.get(id)};},update:async(id,v)=>{updates.push({id,...v});Object.assign(pages.get(id),v);return {...pages.get(id)};},remove:async id=>{removed.push('tab:'+id);pages.delete(id);},sendMessage:async(id,m)=>{sent.push({id,...m});if(noReader)throw Error('Could not establish connection. Receiving end does not exist.');}};
 const createWindow=windows.create;windows.create=async options=>{const w=await createWindow(options);if(pendingSource){const t=pages.get(w.tabs[0].id);t.pendingUrl=t.url;t.url='about:blank';}return w;};
 windows.update=async(id,v)=>{windowUpdates.push({id,...v});if(!refuseMinimize&&!delayedMinimize)Object.assign(wins.get(id),v);return wins.get(id);};
 const make=()=>c.MatchdaySofaWindow.create({storage,tabs,windows,runtime,now:()=>clock,nonce:()=>String(clock),pause:async()=>{pauses++;if(delayedMinimize)for(const w of wins.values())w.state='minimized';for(const t of pages.values())if(t.pendingUrl){t.url=t.pendingUrl;delete t.pendingUrl;}}});
 return {api:c.MatchdaySofascore,make,store,wins,pages,opens,updates,windowUpdates,removed,sent,reloads,tabOpens,runtime,tabs,windows,storage,set noReader(v){noReader=v;},set redirect(v){redirect=v;},set version(v){version=v;},get clock(){return clock;},set clock(v){clock=v;},get pauses(){return pauses;},set failGet(v){failGet=v;},set failCreate(v){failCreate=v;},set minimized(v){minimized=v;},set refuseMinimize(v){refuseMinimize=v;},set pendingSource(v){pendingSource=v;},set delayedMinimize(v){delayedMinimize=v;}};
}
test('one minimized source window keeps one hub plus reusable match tabs, and closes only after idle release',async()=>{
 const h=harness(),host=h.make(),first=await host.create({url:page});
 assert.equal(h.opens.length,1);assert.equal(h.opens[0].type,'normal');assert.equal(h.opens[0].state,'minimized');assert.equal(h.opens[0].focused,false);assert.equal(h.opens[0].url,'https://www.sofascore.com/football');assert.equal(h.pages.size,2);
 assert.equal(first.active,false);assert.equal((await host.get(first.id)).active,false);await host.sendMessage(first.id,{nonce:'one'});assert.equal(h.sent.length,1);
 await host.remove(first.id);assert.equal(h.pages.get(first.id).url,page);assert.equal(h.store.matchdaySofaWindow.host.pages.find(p=>p.tabId===first.id).busy,false);
 const next=await host.create({url:page});assert.equal(next.id,first.id);assert.equal(next.windowId,first.windowId);assert.equal(h.tabOpens.length,1);assert.equal(h.updates.length,0);
 await host.remove(next.id);const other=await host.create({url:page.replace('123','124')});assert.notEqual(other.id,first.id);assert.equal(h.pages.size,3);assert.equal(h.pages.get(first.id).url,page);await host.remove(other.id);await host.release();assert.deepEqual(h.removed,[first.windowId]);assert.equal(h.store.matchdaySofaWindow.host,null);assert.deepEqual(h.store.matchdayForecastSettings,{kept:true});assert.deepEqual(h.store.matchdayDataKeys,{kept:true});
});
test('all owned page identities and original cache times survive worker restarts',async()=>{
 const h=harness();let host=h.make();const first=await host.create({url:page});await host.remove(first.id);h.store.matchdaySofaPages={originalAt:123};host=h.make();await host.ready;
 assert.equal((await host.get(first.id)).active,false);const second=await host.create({url:page});assert.equal(second.id,first.id);assert.equal(h.opens.length,1);assert.equal(h.tabOpens.length,1);assert.equal(h.updates.length,0);assert.equal(h.store.matchdaySofaPages.originalAt,123);await host.release();assert.equal(h.wins.size,1);await host.remove(first.id);await host.release();assert.equal(h.wins.size,0);
});
test('directory probes and completed matches keep the same hub; finished-match cleanup leaves the hub open',async()=>{
 const h=harness(),host=h.make(),hub=await host.create({url:'https://www.sofascore.com/football'});await host.remove(hub.id);const match=await host.create({url:page});assert.notEqual(match.id,hub.id);assert.equal(h.store.matchdaySofaWindow.host.pages.find(p=>p.tabId===hub.id).busy,false);await host.remove(match.id);const next=await host.create({url:'https://www.sofascore.com/football'});assert.equal(next.id,hub.id);assert.equal(h.opens.length,1);assert.equal(h.updates.length,0);await host.remove(hub.id);await host.reconcile([]);assert.equal(h.pages.size,1);assert.ok(h.pages.has(hub.id));await host.release();assert.equal(h.wins.size,0);
});
test('migration closes only the exact recorded legacy logo popup and preserves caches and settings',async()=>{
 for(const variation of ['exact','extra','away','moved']){
  const h=harness(),token='legacy-token',logo='https://www.sofascore.com/static/images/apple-icon-180x180.png#matchday-'+token;
  h.store.matchdaySofaWindow={schema:1,host:{windowId:1,tabId:2,token,expected:logo,idleUrl:logo},retryAt:0};h.store.matchdaySofaPages={originalAt:123};
  h.wins.set(1,{id:1,type:'popup',state:'normal',focused:true,incognito:false});h.pages.set(2,{id:2,windowId:1,url:logo,active:true});
  if(variation==='extra')h.pages.set(3,{id:3,windowId:1,url:'https://example.com/'});if(variation==='away')h.pages.get(2).url='https://example.com/';if(variation==='moved')h.pages.get(2).windowId=9;
  const host=h.make();await host.ready;assert.equal(h.wins.has(1),variation!=='exact');assert.equal(h.updates.length,0);assert.equal(h.windowUpdates.length,0);assert.equal(h.store.matchdaySofaPages.originalAt,123);assert.deepEqual(h.store.matchdayDataKeys,{kept:true});
 }
});
test('restoring or focusing an exclusive collector pauses it without replacement windows',async()=>{
 for(const alter of [(h,t)=>{h.wins.get(t.windowId).state='normal';},(h,t)=>{h.wins.get(t.windowId).focused=true;}]){
  const h=harness(),host=h.make(),t=await host.create({url:page});alter(h,t);const writes=h.updates.length;
  assert.equal((await host.get(t.id)).active,true);await assert.rejects(host.sendMessage(t.id,{}));await host.remove(t.id);await host.release();await assert.rejects(host.create({url:page}));assert.equal(h.opens.length,1);assert.equal(h.updates.length,writes);assert.equal(h.windowUpdates.length,0,'never re-minimize a user-restored or modified window');assert.equal(h.removed.length,0);
 }
});
test('closed windows recover, but transient inspection errors and failed minimization cannot spawn replacements or fall back to working tabs',async()=>{
 const h=harness(),host=h.make(),t=await host.create({url:page});h.failGet=true;await assert.rejects(host.create({url:page}));assert.equal(h.opens.length,1);h.failGet=false;h.wins.delete(t.windowId);h.pages.delete(t.id);await assert.rejects(host.create({url:page}),/cooling down/);assert.equal(h.opens.length,1);h.clock+=30*60000;await host.create({url:page});assert.equal(h.opens.length,2);
 const bad=harness();bad.minimized=false;bad.refuseMinimize=true;const b=bad.make();await assert.rejects(b.create({url:page}));await assert.rejects(b.create({url:page}));assert.equal(bad.opens.length,1);assert.equal(bad.updates.length,0,'never navigate after minimization fails');assert.equal(bad.windowUpdates.length,1,'only the new owned window gets a preparation attempt');
 const failure=harness();failure.failCreate=true;const f=failure.make();await assert.rejects(f.create({url:page}));await assert.rejects(f.create({url:page}));assert.equal(failure.opens.length,1,'creation failure cooldown persists');
});
test('Brave ignoring the initial minimized state is repaired only on the fresh unfocused exclusive source page',async()=>{
 const h=harness();h.minimized=false;const host=h.make(),t=await host.create({url:page});assert.equal(h.windowUpdates.length,1);assert.equal(h.wins.get(t.windowId).state,'minimized');assert.equal(h.updates.length,0);assert.equal(h.opens.length,1);
 h.wins.get(t.windowId).state='normal';await assert.rejects(host.create({url:page}));assert.equal(h.windowUpdates.length,1,'a restored existing window is not minimized again');
});
test('a pending initial source and asynchronous minimization finish before collection starts',async()=>{
 const h=harness();h.minimized=false;h.pendingSource=true;h.delayedMinimize=true;const host=h.make(),t=await host.create({url:page});assert.equal(h.windowUpdates.length,1);assert.ok(h.pauses>0);assert.equal(h.wins.get(t.windowId).state,'minimized');assert.equal(h.updates.length,0);assert.equal(h.opens[0].url,'https://www.sofascore.com/football');
});
test('window cleanup is scoped to a completed owned page and legacy cleanup can only remove the recorded inactive matching tab',async()=>{
 const h=harness(),host=h.make(),t=await host.create({url:page});await host.release();assert.equal(h.removed.length,0,'never close an in-flight source page');
 h.pages.set(1,{id:1,active:false,url:page});await host.retireLegacy({id:1,url:page,kind:'match'});assert.ok(h.removed.includes('tab:1'));
 for(const [id,active,url]of [[2,true,page],[3,false,'https://example.com/'],[4,false,page]]){h.pages.set(id,{id,active,url});await host.retireLegacy({id,url:page,kind:'match',transport:id===4?'window':'tab'});assert.ok(h.pages.has(id));}
});
test('the real source manager discovers and collects through isolated minimized windows, reuses it after restart and closes it when no matches remain',async()=>{
 const h=harness(),host=h.make(),start=h.clock-3600000,m={id:'match',title:'Home vs Away',start_date:new Date(start).toISOString()},g={id:'match',sport:'soccer',live:true,homeScore:0,awayScore:0,elapsedMinutes:60},entries=[{milestone:m,game:g}],make=()=>h.api.create({storage:h.storage,tabs:host,runtime:h.runtime,now:()=>h.clock});let engine=make();
 await engine.tick(entries);let w=h.store.matchdaySofaPages.worker;assert.equal(w.transport,'window');const sender=()=>({id:'test',frameId:0,tab:{id:w.id},url:h.pages.get(w.id).url});
 await engine.lookup({at:h.clock,rows:[{url:page.split(',tab:')[0],home:'Home',away:'Away'}]},sender(),w.nonce);await engine.done(sender(),w.nonce);h.clock+=60000;engine=make();await engine.ready;await engine.tick(entries);w=h.store.matchdaySofaPages.worker;
 assert.equal(h.opens.length,1);assert.equal(h.wins.size,1);assert.equal(await engine.lookup({url:page,identity:{home:'Home',away:'Away',start}},sender(),w.nonce),true);
 await engine.receive({schema:1,url:page,at:h.clock,identity:{home:'Home',away:'Away',start,score:[0,0],minute:60},stats:{home:{shots:1,onTarget:0,possession:40},away:{shots:7,onTarget:1,possession:60}}},sender());assert.equal(engine.forGame(m,g).statsData.stats.away.shots,7);
 await engine.done(sender(),w.nonce);const statsAt=h.clock;h.clock+=6*60000;await engine.tick(entries);w=h.store.matchdaySofaPages.worker;assert.equal(w.kind,'directory','known matches still revisit the retained live hub at the existing directory bound');assert.equal(h.pages.get(w.id).url,'https://www.sofascore.com/football');await engine.done(sender(),w.nonce);await engine.tick([]);assert.equal(h.wins.size,0);assert.equal(h.store.matchdaySofaPages.entries[0].statsAt,statsAt);
});
test('an installed-version change reloads only the owned match reader once while worker restarts reuse the page without another reload',async()=>{
 const h=harness();let host=h.make();const t=await host.create({url:page});await host.remove(t.id);h.store.matchdaySofaPages={originalAt:123};h.version='1.77.15';host=h.make();await host.ready;const next=await host.create({url:page});assert.equal(next.id,t.id);assert.equal(h.opens.length,1);assert.deepEqual(h.reloads,[t.id]);assert.equal(h.store.matchdaySofaPages.originalAt,123);await host.remove(t.id);
 host=h.make();await host.ready;await host.create({url:page});assert.deepEqual(h.reloads,[t.id]);assert.equal(h.store.matchdaySofaWindow.host.pages.find(p=>p.tabId===t.id).version,'1.77.15');assert.deepEqual(h.store.matchdayDataKeys,{kept:true});
});
test('repeated hub/match jobs reuse their tabs across restarts and a closed window is respected',async()=>{
 const h=harness();let host=h.make();const first=await host.create({url:'https://www.sofascore.com/football'});await host.remove(first.id);
 for(let n=0;n<5;n++){host=h.make();const t=await host.create({url:page.replace('123',String(123+n))});await host.remove(t.id);const hub=await host.create({url:'https://www.sofascore.com/football'});assert.equal(hub.id,first.id);await host.remove(hub.id);}
 assert.equal(h.opens.length,1);assert.equal(h.wins.size,1);assert.equal(h.pages.size,6);h.wins.delete(first.windowId);for(const [id,t]of h.pages)if(t.windowId===first.windowId)h.pages.delete(id);await assert.rejects(host.create({url:page}),/cooling down/);const retry=h.store.matchdaySofaWindow.retryAt;host=h.make();await assert.rejects(host.create({url:page}),/cooling down/);assert.equal(h.opens.length,1);assert.equal(h.store.matchdaySofaWindow.retryAt,retry);assert.deepEqual(h.store.matchdayForecastSettings,{kept:true});
});
test('match pool is bounded, only idle owned tabs retire, and manual tab closure backs off across restarts',async()=>{
 const h=harness();let host=h.make();const first=await host.create({url:page});await host.remove(first.id);
 for(let n=1;n<15;n++){h.clock+=60000;const t=await host.create({url:page.replace('123',String(123+n))});await host.remove(t.id);assert.ok(h.pages.size<=13);}
 assert.equal(h.opens.length,1);const hub=[...h.pages.values()].find(t=>h.api.directoryUrl(t.url));assert.ok(hub);const t=await host.create({url:page.replace('123','137')});await host.remove(t.id);h.pages.delete(t.id);await assert.rejects(host.create({url:t.url}),/cooling down/);host=h.make();await assert.rejects(host.create({url:t.url}),/cooling down/);assert.ok(h.pages.has(hub.id));h.clock+=30*60000;await host.create({url:t.url});assert.equal(h.opens.length,1);
});
test('schema 1 popup migration retires only the idle owned popup and creates one minimized normal hub window',async()=>{
 const h=harness();h.store.matchdaySofaWindow={schema:1,host:{windowId:1,tabId:2,token:'old',expected:page,busy:false,version:'1.77.19'},retryAt:0};h.wins.set(1,{id:1,type:'popup',state:'minimized',focused:false,incognito:false});h.pages.set(2,{id:2,windowId:1,url:page,active:true});const host=h.make();const match=await host.create({url:page});await host.remove(match.id);const hub=await host.create({url:'https://www.sofascore.com/football'});await host.remove(hub.id);assert.equal(h.opens.length,1);assert.equal(h.opens[0].type,'normal');assert.equal(h.wins.has(1),false);assert.equal(h.pages.has(2),false);const again=await host.create({url:'https://www.sofascore.com/football'});assert.equal(again.id,hub.id);assert.equal(h.pages.size,2);assert.equal(h.store.matchdaySofaWindow.schema,2);
});

test('a redirected new source tab is removed immediately without adopting a working window',async()=>{
 const h=harness(),host=h.make();const hub=await host.create({url:'https://www.sofascore.com/football'});await host.remove(hub.id);h.redirect=true;await assert.rejects(host.create({url:page}),/ownership/);assert.equal([...h.pages.values()].some(t=>t.windowId===999),false);assert.equal(h.pages.size,1);assert.equal(h.opens.length,1);assert.equal(h.store.matchdaySofaWindow.host.pages.length,1);
});

test('a missing owned reader gets one bounded recovery reload; its cooldown survives restart and user use revokes recovery',async()=>{
 const h=harness();let host=h.make();const t=await host.create({url:'https://www.sofascore.com/football'});h.noReader=true;h.pages.get(t.id).status='loading';await assert.rejects(host.sendMessage(t.id,{}));assert.equal(h.reloads.length,0);h.pages.get(t.id).status='complete';await assert.rejects(host.sendMessage(t.id,{}));assert.deepEqual(h.reloads,[t.id]);await assert.rejects(host.sendMessage(t.id,{}));host=h.make();await assert.rejects(host.sendMessage(t.id,{}));assert.deepEqual(h.reloads,[t.id]);h.clock+=600000;h.wins.get(t.windowId).state='normal';await assert.rejects(host.sendMessage(t.id,{}));assert.deepEqual(h.reloads,[t.id]);assert.deepEqual(h.store.matchdayDataKeys,{kept:true});
});

test('changed collector ownership leaves the working window untouched and recovers once into a fresh minimized window, bounded across restart',async()=>{
 for(const alter of [(h,t)=>{h.pages.get(t.id).url='https://example.com/';},(h,t)=>{h.pages.set(999,{id:999,windowId:t.windowId,url:'https://example.com/'});},(h,t)=>{h.pages.get(t.id).windowId=999;}]){
 const h=harness();let host=h.make();const t=await host.create({url:page});alter(h,t);const before=structuredClone([...h.pages.values()]),windowUpdates=h.windowUpdates.length;assert.equal((await host.get(t.id)).active,true);await assert.rejects(host.sendMessage(t.id,{}));
 const next=await host.create({url:page});assert.notEqual(next.windowId,t.windowId);assert.equal(h.opens.length,2);assert.equal(h.wins.get(next.windowId).state,'minimized');assert.equal(h.wins.get(next.windowId).focused,false);assert.equal(h.updates.length,0);assert.equal(h.windowUpdates.length,windowUpdates);assert.equal(h.removed.length,0);for(const p of before)assert.deepEqual(h.pages.get(p.id),p);
 h.pages.set(998,{id:998,windowId:next.windowId,url:'https://example.com/'});host=h.make();await assert.rejects(host.create({url:page}),/in use/);assert.equal(h.opens.length,2,'persistent handoff bound prevents replacement loops');assert.deepEqual(h.store.matchdayDataKeys,{kept:true});assert.deepEqual(h.store.matchdayForecastSettings,{kept:true});
 }
});

test('verified club jobs stay in the isolated source window and close their temporary tab after the lease',async()=>{const h=harness(),host=h.make(),url='https://www.sofascore.com/football/team/feyenoord/2959',tab=await host.create({url});assert.equal(h.pages.get(tab.id).url,url);assert.equal((await host.get(tab.id)).active,false);await host.sendMessage(tab.id,{type:'matchday:sofa-probe',kind:'team'});await host.remove(tab.id);assert.equal(h.pages.has(tab.id),false);assert.equal(h.pages.size,1);assert.deepEqual(h.store.matchdayDataKeys,{kept:true});assert.equal((await host.status()).state,'minimized');await assert.rejects(host.create({url:url+'?key=bad'}),/Unsupported/);});
