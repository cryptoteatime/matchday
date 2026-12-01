import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {IDBFactory} from 'fake-indexeddb';
const start=Date.parse('2026-11-26T01:00Z');
function setup(){const c=vm.createContext({});for(const n of ['sports','soccer-model','prediction-log','prediction-archive'])vm.runInContext(readFileSync(new URL(`../extension/${n}.js`,import.meta.url),'utf8'),c);return c;}
const snapshot=(minute,at=start+minute*60000)=>({at,origin:'background',modelVersion:'soccer-1',forecast:{kind:'total',scope:'regulation',total:2.5},inputs:{elapsedMinutes:minute,total:1}});
const row=(id='one')=>({game:{id,sport:'soccer',start:new Date(start).toISOString()},snapshots:[snapshot(5)]});
test('archive retains a short power-play scenario even when it is neither a clock anchor nor the latest observation',()=>{
 const c=setup(),r=row('hockey');r.game.sport='hockey';r.snapshots=[5,20,22,23,30,45].map(n=>({...snapshot(n),modelVersion:'hockey-1'}));
 r.snapshots[2].inputs.used=['observed power play'];r.snapshots[2].inputs.hockeyAppliedState={homeGoalie:true,homeSkaters:5,awayGoalie:true,awaySkaters:4};
 assert.ok(c.MatchdayPredictionArchive.compact(r).snapshots.some(s=>s.inputs.elapsedMinutes===22));
});
test('IndexedDB archive survives restart, merges overlapping writes and preserves originals plus fixed-stage anchors',async()=>{
 const c=setup(),factory=new IDBFactory(),a=c.MatchdayPredictionArchive.create({indexedDB:factory,now:()=>start+2*3600000});
 const r=row();r.snapshots=[snapshot(5),snapshot(6),snapshot(15),snapshot(16),snapshot(30),snapshot(31),snapshot(60)];await a.put([r]);
 const reordered=structuredClone(r);for(const s of reordered.snapshots){s.forecast=Object.fromEntries(Object.entries(s.forecast).reverse());s.inputs=Object.fromEntries(Object.entries(s.inputs).reverse());}await a.put([reordered]);
 const smaller={...r,snapshots:[snapshot(75)],outcome:{state:'verified',scope:'regulation',total:3,at:start+6000000}};await a.put([smaller]);await a.close();
 const b=c.MatchdayPredictionArchive.create({indexedDB:factory,now:()=>start+2*3600000});const saved=(await b.records())[0];
 assert.equal(saved.snapshots[0].at,snapshot(5).at);assert.ok(saved.snapshots.some(s=>s.inputs.elapsedMinutes===15));assert.ok(saved.snapshots.some(s=>s.inputs.elapsedMinutes===30));assert.ok(saved.snapshots.some(s=>s.inputs.elapsedMinutes===60));assert.equal(saved.outcome.total,3);assert.equal((await b.pending()).length,0);assert.equal(b.status().games,1);await b.close();
});
test('archive conflicts abort atomically and independent instances maintain accurate byte/count metadata',async()=>{
 const c=setup(),factory=new IDBFactory(),opts={indexedDB:factory,now:()=>start+3600000},a=c.MatchdayPredictionArchive.create(opts),b=c.MatchdayPredictionArchive.create(opts);
 await Promise.all([a.put([row('a')]),b.put([row('b')])]);assert.equal((await a.records()).length,2);
 const conflict=row('a');conflict.snapshots[0].forecast.total=999;await assert.rejects(a.put([row('c'),conflict]),/forecast conflict/);assert.equal((await b.records()).length,2);
 await b.put([row('d')]);assert.equal(b.status().games,3);assert.equal(b.status().bytes,(await b.records()).reduce((sum,r)=>sum+JSON.stringify(r).length*2,0));await a.close();await b.close();
});
test('archive retains a bounded rolling history and reports retention removals',async()=>{
 const c=setup(),a=c.MatchdayPredictionArchive.create({indexedDB:new IDBFactory(),now:()=>start+3600000,limits:{days:90,games:2,bytes:100000}});
 await a.put([row('a'),row('b'),row('c')]);assert.equal((await a.records()).length,2);assert.equal(a.status().removed,1);assert.ok(a.status().bytes<=100000);await a.close();
 const old=c.MatchdayPredictionArchive.create({indexedDB:new IDBFactory(),now:()=>start+91*86400000});await old.put([row()]);assert.equal((await old.records()).length,0);assert.equal(old.status().removed,1);await old.close();
});
test('journal exports archived matches after hot-cache eviction and verifies archived pending games after restart',async()=>{
 const c=setup(),factory=new IDBFactory(),store={};let now=start+3600000;const storage={get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))};
 const a=c.MatchdayPredictionArchive.create({indexedDB:factory,now:()=>now});const archived=row('outside');archived.nextCheckAt=0;await a.put([archived]);
 store.matchdayPredictionLog={schema:1,records:[],startedAt:start,trimmedGames:1,trimmedSnapshots:0};
 const e=c.MatchdayPredictionLog.create({storage,now:()=>now,archive:a});await e.report();assert.deepEqual(Array.from(await e.dueIds()),['outside']);
 await e.settle(new Map([['outside',{milestone_id:'outside',details:{status:'closed',home_regulation_score:2,away_regulation_score:1}}]]));
 const exported=await e.exportData();assert.equal(exported.records.length,1);assert.equal(exported.summary.verified,1);assert.equal(exported.records[0].snapshots[0].at,snapshot(5).at);assert.equal((await e.dueIds()).length,0);await a.close();
});
test('slow archive startup cannot block the scoreboard due list; failed archival does not replace saved journal data',async()=>{
 const c=setup(),stored={matchdayPredictionLog:{schema:1,records:[row()],startedAt:start}},before=JSON.stringify(stored);let release,fail=false;
 const archive={put:async()=>{if(fail)throw Error('disk full');await new Promise(r=>release=r);},pending:async()=>[],status:()=>({games:1})};
 const e=c.MatchdayPredictionLog.create({archive,now:()=>start+3600000,storage:{get:async()=>structuredClone(stored),set:async v=>Object.assign(stored,structuredClone(v))}});
 await new Promise(r=>setImmediate(r));assert.equal(typeof release,'function');assert.equal((await e.dueIds()).length,1);release();await e.report();fail=true;
 await assert.rejects(e.record([{id:'new',sport:'soccer',title:'Home vs Away',start:new Date(start).toISOString(),live:true,receivedAt:start+3600000,total:1,homeScore:1,awayScore:0,elapsedMinutes:60,remaining:1800}]),/archive/);
 assert.equal(JSON.stringify(stored),before);assert.match((await e.report()).error,/Existing saved history was retained/);
});
test('actual hot-cache eviction retains all original forecasts in the archive and resumes pending checks across restart',async()=>{
 const c=setup(),factory=new IDBFactory(),store={};let now=start+3600000;const storage={get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))};
 let archive=c.MatchdayPredictionArchive.create({indexedDB:factory,now:()=>now}),journal=c.MatchdayPredictionLog.create({storage,now:()=>now,archive});
 const g=i=>({id:'game-'+i,sport:'soccer',title:'Home vs Away',start:new Date(start).toISOString(),live:true,receivedAt:now,total:1,homeScore:1,awayScore:0,elapsedMinutes:60,remaining:1800});
 await journal.record(Array.from({length:170},(_,i)=>g(i)));assert.equal(store.matchdayPredictionLog.records.length,160);const original=(await journal.exportData()).records.find(r=>r.game.id==='game-0').snapshots[0];assert.equal((await journal.exportData()).records.length,170);
 await archive.close();archive=c.MatchdayPredictionArchive.create({indexedDB:factory,now:()=>now});journal=c.MatchdayPredictionLog.create({storage,now:()=>now,archive});await journal.report();now+=16*60000;
 // Reappearance reuses the original row rather than restarting its forecast history.
 await journal.record([g(0)]);assert.equal((await journal.exportData()).records.find(r=>r.game.id==='game-0').snapshots[0].at,original.at);
 const missing=(await archive.pending()).find(r=>!store.matchdayPredictionLog.records.some(x=>x.game.id===r.game.id));assert.ok(missing);
 await journal.settle(new Map([[missing.game.id,{milestone_id:missing.game.id,details:{status:'closed',home_regulation_score:2,away_regulation_score:0}}]]));
 assert.equal((await journal.exportData()).records.find(r=>r.game.id===missing.game.id).outcome.total,2);await archive.close();
});

test('archive reads requested research IDs only and keeps original evidence across restart',async()=>{
 const c=setup(),indexedDB=new IDBFactory(),options={indexedDB,now:()=>start+86400000,name:'research-ids'},archive=c.MatchdayPredictionArchive.create(options);await archive.put([row('a'),row('b')]);
 assert.deepEqual(JSON.parse(JSON.stringify(await archive.records(['b','b','missing']))).map(r=>r.game.id),['b']);assert.equal((await archive.records([])).length,0);await archive.close();
 const restarted=c.MatchdayPredictionArchive.create(options);const saved=await restarted.records(['a']);assert.equal(saved.length,1);assert.equal(saved[0].snapshots[0].at,row('a').snapshots[0].at);await restarted.close();
});
