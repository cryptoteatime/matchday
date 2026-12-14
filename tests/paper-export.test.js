import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../src/paper-export.js',import.meta.url),'utf8');
function api(){const c=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../src/fifteen-research.js',import.meta.url),'utf8'),c);vm.runInContext(source,c);return c.MatchdayPaperExport;}
const event=()=>({listeners:[],addListener(fn){this.listeners.push(fn);},fire(value){for(const fn of this.listeners)fn(value);}});
function wire(sender={id:'test',url:'chrome-extension://test/sidebar.html'}){
 let accept,closed=false;const messages=[],background={name:'matchday:paper-export',sender,onMessage:event(),onDisconnect:event()},client={onMessage:event(),onDisconnect:event()};
 const disconnect=()=>{if(closed)return;closed=true;background.onDisconnect.fire();client.onDisconnect.fire();};background.disconnect=client.disconnect=disconnect;
 background.postMessage=m=>{messages.push(m);queueMicrotask(()=>{if(!closed)client.onMessage.fire(structuredClone(m));});};client.postMessage=m=>queueMicrotask(()=>{if(!closed)background.onMessage.fire(structuredClone(m));});
 const runtime={id:'test',getURL:n=>'chrome-extension://test/'+n,onConnect:{addListener:fn=>accept=fn},connect:({name})=>{assert.equal(name,background.name);accept(background);return client;}};
 return {runtime,messages,background,client,disconnect,get closed(){return closed;}};
}
test('large individual records stream as bounded valid Unicode chunks with exact JSON and no mutation',()=>{
 const a=api(),data={schema:1,kind:'matchday-fifteen-paper',exportedAt:1,summary:{rounds:2},records:[{id:'one',text:'🙂'.repeat(300000)},{id:'two',value:0}]},before=JSON.stringify(data),parts=[...a.chunks(data)];
 assert.ok(parts.length>2);assert.ok(parts.every(p=>p.length<=a.SIZE));for(const p of parts){const last=p.charCodeAt(p.length-1);assert.ok(!(last>=0xd800&&last<=0xdbff));}
 assert.deepEqual(JSON.parse(parts.join('')),data);assert.equal(JSON.stringify(data),before);assert.throws(()=>[...a.chunks({records:[]})],/Invalid/);
});
test('owner-only export pulls one chunk at a time, preserves source evidence and completes without a giant message',async()=>{
 const a=api(),w=wire(),data={schema:1,kind:'matchday-fifteen-paper',exportedAt:100,summary:{rounds:1,comparison:{cohortSha256:'preserved'}},records:[{id:'one',text:'x'.repeat(a.SIZE*3)}]};let exports=0;
 a.listen({runtime:w.runtime,exportData:async()=>{exports++;return data;}});const result=await a.read(w.runtime);
 assert.equal(exports,1);assert.deepEqual(JSON.parse(result.parts.join('')),data);assert.deepEqual(JSON.parse(JSON.stringify(result.summary)),data.summary);assert.equal(w.closed,true);assert.ok(w.messages.filter(m=>m.kind==='chunk').every(m=>m.data.length<=a.SIZE));assert.equal(w.messages.at(-1).sequence,result.parts.length);
});
test('foreign pages, tabs and other extension documents cannot export local history',async()=>{
 for(const sender of [{id:'foreign',url:'chrome-extension://test/sidebar.html'},{id:'test',url:'https://kalshi.com'},{id:'test',url:'chrome-extension://test/monitor.html'},{id:'test',url:'chrome-extension://test/sidebar.html',tab:{id:1}}]){
  const a=api(),w=wire(sender);let exports=0;a.listen({runtime:w.runtime,exportData:async()=>{exports++;return {};}});w.runtime.connect({name:'matchday:paper-export'});await new Promise(setImmediate);assert.equal(w.closed,true);assert.equal(exports,0);assert.equal(w.messages.length,0);
 }
});
test('cancelled exports stop sending; protocol and source errors fail visibly without exposing diagnostics',async()=>{
 const a=api(),w=wire();let release;a.listen({runtime:w.runtime,exportData:()=>new Promise(r=>release=r)});const pending=a.read(w.runtime);await new Promise(setImmediate);w.disconnect();await assert.rejects(pending,/Existing data kept/);release({schema:1,kind:'matchday-fifteen-paper',summary:{},records:[]});await new Promise(setImmediate);assert.equal(w.messages.length,0);
 const bad=wire();a.listen({runtime:bad.runtime,exportData:async()=>{throw Error('secret must not escape');}});await assert.rejects(a.read(bad.runtime),/Existing data kept/);assert.doesNotMatch(JSON.stringify(bad.messages),/secret/);
 const malformed=wire();malformed.runtime.onConnect.addListener(p=>p.onMessage.addListener(()=>p.postMessage({kind:'chunk',sequence:99,data:'bad'})));await assert.rejects(a.read(malformed.runtime),/Existing data kept/);
});
test('compact checks preserve original forecast and blue-price evidence without chart journals or private fields',async()=>{
 const a=api(),w=wire(),first={at:100,seconds:30,yes:.97,sourceAt:100,quoteAt:100,horizon:30,yesBid:.9,yesAsk:.93,research:{rawIndex:{secret:'not exported'}}},blue={at:100,sourceAt:100,quoteAt:100,seconds:30,ask:.93,bid:.9,yes:.97,probability:.97,side:'yes',mode:'ready',origin:'sidebar-watchlist'},row={id:'KXBTC15M-TEST-00',asset:'BTC',open:0,close:900000,modelVersion:'asset-distance-3',first,anchors:{30:first},models:{older:{first,anchors:{30:first}}},blueObservations:[{version:'blue-observation-1',modelVersion:'asset-distance-3',first:blue}],motion:{ticks:'x'.repeat(100000)},paperExits:[{private:'not exported'}],privateKey:'not exported'};
 const before=JSON.stringify(row),compact=a.checks([row],1000);assert.equal(compact.detail,'forecast-checks');assert.equal(compact.records[0].first.at,first.at);assert.deepEqual(JSON.parse(JSON.stringify(compact.records[0].blueObservations[0].first)),blue);assert.equal(compact.records[0].motion,undefined);assert.equal(compact.records[0].privateKey,undefined);assert.equal(compact.records[0].paperExits,undefined);assert.equal(compact.records[0].anchors[30].research,undefined);assert.equal(JSON.stringify(row),before);
 let mode;a.listen({runtime:w.runtime,exportData:async m=>{mode=m;return compact;}});const result=await a.read(w.runtime,'checks');assert.equal(mode,'checks');assert.deepEqual(JSON.parse(result.parts.join('')),JSON.parse(JSON.stringify(compact)));
 const bad=wire();let reads=0;a.listen({runtime:bad.runtime,exportData:async()=>{reads++;return compact;}});await assert.rejects(a.read(bad.runtime,'unknown'));assert.equal(reads,0);
});
test('compact exports retain bounded original blue indicators and discard private or mismatched additions',()=>{
 const a=api(),blue={at:100,sourceAt:100,quoteAt:100,seconds:30,ask:.93,bid:.9,yes:.97,probability:.97,side:'yes',mode:'ready',method:'close',comparison:'greater_or_equal',strike:100,digits:2,value:110,indicators:{version:'blue-indicators-1',at:100,sourceAt:100,quoteAt:100,id:'KXBTC15M-TEST-00',modelVersion:'asset-distance-3',method:'close',comparison:'greater_or_equal',strike:100,digits:2,value:110,receivedAt:100,chartMatched:true,ema:null,stochRsi:null,liquidity:{source:'Kalshi contract',quoteAt:100,volume:123,volumeAt:100,privateKey:'never-export'},privateKey:'never-export',ticks:[1,2,3]}},r={id:'KXBTC15M-TEST-00',asset:'BTC',modelVersion:'asset-distance-3',blueObservations:[{version:'blue-observation-1',modelVersion:'asset-distance-3',first:blue}]},before=JSON.stringify(r),out=a.checks([r],1000).records[0].blueObservations[0].first;
 assert.equal(out.indicators.at,blue.at);assert.equal(out.indicators.liquidity.volume,123);assert.equal(out.indicators.ticks,undefined);assert.doesNotMatch(JSON.stringify(out),/never-export/);assert.equal(JSON.stringify(r),before);
 blue.indicators.at=101;assert.equal(a.checks([r],1000).records[0].blueObservations[0].first.indicators,null);
});
