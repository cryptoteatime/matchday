import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=f=>fs.readFileSync(new URL('../src/'+f,import.meta.url),'utf8');
const fixtures=JSON.parse(fs.readFileSync(new URL('fixtures/prediction-finals.json',import.meta.url),'utf8'));
const initial=Date.parse('2026-11-25T08:00:00Z');
function setup(){const c=vm.createContext({});for(const f of ['soccer-events.js','sports.js','soccer-model.js','prediction-log.js'])vm.runInContext(read(f),c);return c.MatchdayPredictionLog;}
const game=(at=initial,patch={})=>({id:'soccer',start:'2026-11-25T07:00:00Z',sport:'soccer',title:'Home vs Away',homeIndex:0,live:true,receivedAt:at,total:2,homeScore:1,awayScore:1,elapsedMinutes:60,remaining:1800,stage:"2nd - 60'",score:'1 – 1',feedTimeUnknown:true,...patch});
function harness(){const a=setup(),store={};let now=initial,writes=0;const options={version:'1.30.0',now:()=>now,storage:{get:async()=>structuredClone(store),set:async v=>{writes++;Object.assign(store,structuredClone(v));}}};return {a,store,options,get now(){return now;},set now(v){now=v;},get writes(){return writes;},engine:()=>a.create(options)};}
test('records original forecasts and inputs across restarts, samples every two minutes, and exports no account/key/stream data',async()=>{
 const h=harness();let e=h.engine();const g=game(initial,{apiKey:'SECRET',entered:true,position:{contracts:100},broadcast:{url:'https://elsewhere/secret'}});
 await e.record([g]);const first=structuredClone(h.store.matchdayPredictionLog.records[0].snapshots[0]);
 assert.equal(first.modelVersion,'soccer-1');assert.equal(first.inputs.homeScore,1);assert.equal(first.inputs.providerTimeUnknown,true);assert.ok(first.forecast.probabilities.draw>0);assert.ok(first.forecast.total>2);
 h.now+=30000;await e.record([game(h.now,{total:3,homeScore:2})]);assert.equal((await e.report()).snapshots,1);
 h.now+=90000;e=h.engine();await e.record([game(h.now,{total:3,homeScore:2})]);assert.equal((await e.report()).snapshots,2);assert.deepEqual(h.store.matchdayPredictionLog.records[0].snapshots[0],first);
 const exported=await e.exportData();assert.doesNotMatch(JSON.stringify(exported),/SECRET|contracts|broadcast|apiKey|entered/);assert.equal(exported.records[0].snapshots[1].extensionVersion,'1.30.0');
 exported.records[0].snapshots[0].forecast.total=999;assert.deepEqual(h.store.matchdayPredictionLog.records[0].snapshots[0],first);
});
test('sidebar observations retain the model with additional stats, distinguish origin, and deduplicate unchanged output',async()=>{
 const h=harness(),e=h.engine(),g=game();await e.record([g]);await e.record([g],{origin:'sidebar'});assert.equal((await e.report()).snapshots,1);
 const stats={ok:true,at:initial,source:'Public',stats:{home:{onTarget:8,shots:20,possession:60},away:{onTarget:1,shots:4,possession:40}}};
 await e.record([{...g,soccerLiveData:[stats]}],{origin:'sidebar'});const r=await e.exportData();assert.equal(r.records[0].snapshots.length,2);assert.equal(r.records[0].snapshots[1].origin,'sidebar');assert.ok(r.records[0].snapshots[1].inputs.used.includes('possession'));
 assert.notEqual(r.records[0].snapshots[0].forecast.total,r.records[0].snapshots[1].forecast.total);
});
test('paused, delayed, conflicting, stale, unsupported and transition estimates do not become fresh predictions',()=>{
 const a=setup();for(const patch of [{live:false},{paused:true},{delayed:true},{extended:true},{scoreConflict:true},{receivedAt:initial-66000},{receivedAt:initial+1},{sport:'golf'},{total:null},{id:'../bad'}])assert.equal(a.capture(game(initial,patch),initial),null);
 const tennis=game(initial,{sport:'tennis',winEstimate:{at:initial,probability:.91,format:'three',serve:[.6,.65],sample:100}});
 assert.equal(a.capture(tennis,initial).snapshot.forecast.displayedFirst,90);
 for(const patch of [{paused:true},{transition:true},{staleScore:true},{at:initial-66000},{probability:NaN}])assert.equal(a.capture({...tennis,winEstimate:{...tennis.winEstimate,...patch}},initial),null);
});
test('recorded real final payloads resolve score scopes and reversed tennis competitors correctly',()=>{
 const a=setup();for(const {milestone:m,live} of fixtures){
   const sport=m.type.startsWith('tennis')?'tennis':m.type.startsWith('soccer')?'soccer':m.type.startsWith('hockey')?'hockey':'ncaaf';
   const r={game:{id:m.id,sport},snapshots:[{forecast:{format:'three'}}],competitors:[m.details.first_competitor_id,m.details.second_competitor_id]};
   const final=a.result(r,live,initial);assert.equal(final.state,'verified',sport);assert.equal(final.source,'Kalshi');
   if(sport==='tennis'){assert.equal(final.scope,'completed-match');const reversed=a.result({...r,competitors:[...r.competitors].reverse()},live,initial);assert.equal(reversed.winner,1-final.winner);}else{assert.equal(final.scope,'regulation');assert.ok(Number.isInteger(final.total));}
 }
});
test('soccer uses regulation scores, never aggregate or extra-time totals, and final verification rejects mixed live/pending states',()=>{
 const a=setup(),r={game:{id:'soccer',sport:'soccer'},snapshots:[]},live={milestone_id:'soccer',details:{status:'closed',widget_status:'finished',home_regulation_score:1,away_regulation_score:1,home_aggregate_score:7,away_aggregate_score:5,home_same_game_score:3,away_same_game_score:2}};
 assert.equal(a.result(r,live,initial).total,2);assert.equal(a.result(r,live,initial).winner,'draw');
 const {home_regulation_score,away_regulation_score,...missing}=live.details;assert.equal(a.result(r,{...live,details:missing},initial),null);
 const periods={...missing,period_scores:[{number:1,type:'regular_period',home_score:1,away_score:0},{number:2,type:'regular_period',home_score:0,away_score:1},{number:3,type:'overtime',home_score:2,away_score:1}]};assert.equal(a.result(r,{...live,details:periods},initial).total,2);
 for(const patch of [{result_pending:true},{is_under_review:true},{pending_try:true},{widget_status:'live'},{status:'postponed'},{status:'in progress'},{home_regulation_score:true}])assert.equal(a.result(r,{...live,details:{...live.details,...patch}},initial),null);
 assert.equal(a.result(r,{...live,milestone_id:'different'},initial),null);
});
test('overtime totals and tennis retirements are excluded rather than reported as successful predictions',()=>{
 const a=setup(),r={game:{id:'hockey',sport:'hockey'},snapshots:[]};assert.equal(a.result(r,{milestone_id:'hockey',details:{status:'closed',period:4,home_points:3,away_points:2}},initial).state,'excluded');
 const f=fixtures.find(r=>r.type.startsWith('tennis')),m=f.milestone,record={game:{id:m.id,sport:'tennis'},snapshots:[{forecast:{format:'three'}}],competitors:[m.details.first_competitor_id,m.details.second_competitor_id]};
 assert.equal(a.result(record,{...f.live,details:{...f.live.details,status:'retired'}},initial).state,'excluded');
 assert.equal(a.result(record,{...f.live,details:{...f.live.details,completed_rounds:1}},initial),null);
 const d=structuredClone(f.live.details);d.competitor2_round_scores[1].score=4;assert.equal(a.result(record,{...f.live,details:d},initial),null);
 assert.equal(a.result(record,{...f.live,details:{...f.live.details,winner:'other'}},initial),null);
});
test('result checks retain missing matches after discovery, retry on a budget, preserve pending records and never fabricate history',async()=>{
 const h=harness();let e=h.engine();await e.record([game()]);assert.equal((await e.dueIds()).length,0);
 h.now+=900000;e=h.engine();assert.deepEqual(Array.from(await e.dueIds()),['soccer']);await e.settle(new Map(),{checkedIds:['soccer']});assert.equal((await e.report()).pending,1);assert.equal((await e.dueIds()).length,0);
 await e.retryResults();assert.deepEqual(Array.from(await e.dueIds()),['soccer']);await e.settle(new Map([['soccer',{milestone_id:'soccer',details:{status:'closed',home_regulation_score:2,away_regulation_score:1}}]]));
 assert.equal((await e.report()).verified,1);assert.equal((await e.dueIds()).length,0);const first=JSON.stringify((await e.exportData()).records[0].snapshots);
 await e.record([game(h.now)]);assert.equal(JSON.stringify((await e.exportData()).records[0].snapshots),first);
 h.now+=8*86400000;await e.record([game(h.now,{id:'old'})]);h.now+=8*86400000;assert.equal((await e.dueIds()).length,0);assert.equal((await e.report()).pending,1);
});
test('summary uses one original forecast per game and separates model versions, rather than weighting games with more polls',()=>{
 const a=setup(),row=(id,total,final,version='soccer-1')=>({game:{id,sport:'soccer'},snapshots:[{modelVersion:version,forecast:{total}}],outcome:{state:'verified',total:final}});
 const first=row('a',2,3);first.snapshots.push({modelVersion:'soccer-1',forecast:{total:3}});const s=a.summary({records:[first,row('b',4,1),row('c',9,1,'soccer-2')]});
 assert.equal(s.metrics[0].totalMatches,2);assert.equal(s.metrics[0].totalMAE,2);assert.equal(s.metrics[1].modelVersion,'soccer-2');assert.equal(s.metrics[1].totalMAE,8);
});
test('serialized storage survives concurrent writes and caps history while preserving first snapshots',async()=>{
 const h=harness(),e=h.engine();await Promise.all([e.record([game()]),e.record([game(initial,{id:'other'})])]);assert.equal((await e.report()).games,2);
 const original=(await e.exportData()).records.find(r=>r.game.id==='soccer').snapshots[0];
 for(let i=0;i<80;i++){h.now+=120000;await e.record([game(h.now,{total:3,homeScore:2})]);}
 let data=await e.exportData(),r=data.records.find(r=>r.game.id==='soccer');assert.equal(r.snapshots.length,72);assert.deepEqual(r.snapshots[0],original);assert.ok(data.summary.trimmedSnapshots>0);
 await e.record(Array.from({length:180},(_,i)=>game(h.now,{id:'new-'+i})));data=await e.exportData();assert.equal(data.records.length,160);assert.ok(data.summary.trimmedGames>0);assert.ok(JSON.stringify(h.store.matchdayPredictionLog).length*2<=h.a.LIMITS.bytes);
});
test('storage failures are visible and unsupported data is never overwritten',async()=>{
 const h=harness();h.options.storage.set=async()=>{throw Error('quota');};const e=h.engine();await assert.rejects(e.record([game()]),/Couldn’t save predictions/);assert.match((await e.report()).error,/Couldn’t save/);
 let writes=0;const bad=h.a.create({storage:{get:async()=>({matchdayPredictionLog:{schema:999,records:[]}}),set:async()=>writes++}});await assert.rejects(bad.report(),/unsupported/);assert.equal(writes,0);
});
test('pending journal storage cannot block the scoreboard result-check shortlist',async()=>{
 const h=harness();let release;h.options.storage.set=()=>new Promise(resolve=>release=resolve);const e=h.engine(),pending=e.record([game()]);
 await new Promise(r=>setImmediate(r));assert.equal(typeof release,'function');const due=await Promise.race([e.dueIds(),new Promise((_,reject)=>setTimeout(()=>reject(Error('blocked by storage')),200))]);assert.equal(due.length,0);release();await pending;
});
test('result retry batches stay bounded, rescheduled starts do not count one game twice, and byte pruning is reported',async()=>{
 const h=harness(),e=h.engine();await e.record(Array.from({length:30},(_,i)=>game(initial,{id:'pending-'+i})));h.now+=900000;assert.equal((await e.dueIds()).length,20);
 await e.record([game(h.now,{id:'pending-0',start:'2026-11-25T08:00Z'})]);assert.equal((await e.report()).games,30);const row=(await e.exportData()).records.find(r=>r.game.id==='pending-0');assert.equal(row.snapshots[1].inputs.scheduledStart,'2026-11-25T08:00Z');assert.equal(row.game.start,'2026-11-25T07:00:00Z');
 const template=structuredClone(row);h.store.matchdayPredictionLog.records=Array.from({length:50},(_,i)=>({...structuredClone(template),game:{...template.game,id:'large-'+i},snapshots:Array.from({length:72},()=>({...structuredClone(template.snapshots[0]),inputs:{note:'x'.repeat(1000)}}))}));
 const loaded=h.engine();await loaded.record([game(h.now,{id:'new'})]);assert.ok((await loaded.report()).trimmedGames>0);assert.ok(JSON.stringify(h.store.matchdayPredictionLog).length*2<=h.a.LIMITS.bytes);
});

test('committed sports outcomes notify research without waiting for it; failed writes never notify',async()=>{
 const h=harness();let calls=0,release;const events=[],e=h.a.create({...h.options,onResultsUpdated:()=>{calls++;events.push('notified');return new Promise(r=>release=r);}});
 await e.record([game()]);await e.settle(new Map());await new Promise(r=>setImmediate(r));assert.equal(calls,0);
 const live={milestone_id:'soccer',details:{status:'closed',home_regulation_score:2,away_regulation_score:1}};
 await e.settle(new Map([['soccer',live]]));assert.equal((await e.exportData()).summary.verified,1);assert.equal(calls,1);assert.equal(h.store.matchdayPredictionLog.records[0].outcome.state,'verified');release();
 const f=harness(),bad=f.a.create({...f.options,storage:{get:f.options.storage.get,set:async v=>{if(v.matchdayPredictionLog.records.some(r=>r.outcome))throw Error('quota');return f.options.storage.set(v);}},onResultsUpdated:()=>assert.fail('uncommitted result notified')});await bad.record([game()]);await assert.rejects(bad.settle(new Map([['soccer',live]])),/save predictions/);
});

test('composite soccer research keeps original per-source times and rejects stats from a different score',()=>{
 const a=setup(),wrong={ok:true,at:initial,source:'wrong score',observation:{home:2,away:1},stats:{home:{shots:20,onTarget:10,possession:60},away:{shots:2,onTarget:1,possession:40}}},old={ok:true,at:initial-500000,source:'old',stats:{home:{shots:1},away:{shots:1}}};
 const g=game(initial,{soccerStats:{ok:true,at:initial,parts:[wrong,old],stats:wrong.stats}}),s=a.capture(g,initial).snapshot;assert.equal(s.inputs.stats.onTarget,undefined);assert.equal(s.inputs.stats.shots.at,old.at);assert.equal(s.inputs.stats.shots.stale,true);assert.ok(!s.inputs.used.includes('shots and on-target shots'));
});
