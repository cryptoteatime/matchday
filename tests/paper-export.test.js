import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../extension/paper-export.js',import.meta.url),'utf8');
function api(){const c=vm.createContext({});vm.runInContext(source,c);return c.MatchdayPaperExport;}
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
