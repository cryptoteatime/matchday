import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
const at=Date.parse('2026-12-08T15:00:00Z');
const game={id:'soccer-cache',sport:'soccer',title:'Home vs Away',start:new Date(at-3600000).toISOString(),url:'https://kalshi.com/markets/kxeplgame/kxeplgame/kxeplgame-cache',live:true,score:'1 – 0',homeScore:1,awayScore:0,total:1,stage:'2nd · 60',remaining:1800,elapsedMinutes:60,receivedAt:at-1000,scoreUpdatedAt:at-2000,marketKinds:['total'],redCards:{home:1,away:0},winEstimate:{probability:.99},privateKey:'must not persist'};
function module(store,clock=()=>at){const c=vm.createContext({Date});vm.runInContext(source('score-cache.js'),c);return c.MatchdayScoreCache.create({now:clock,storage:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))}});}
test('last good sports board survives restart without making scores or predictions fresh',async()=>{
 const store={matchdayDataKeys:{secret:'untouched'},matchdayForecastSettings:{weight:1.2}};const a=module(store);await a.ready;a.remember({fetchedAt:at,games:[game]});await new Promise(setImmediate);
 assert.equal(store.matchdayScoreRecovery.games[0].privateKey,undefined);assert.equal(store.matchdayScoreRecovery.games[0].winEstimate,undefined);
 const b=module(store,()=>at+30000),out=await b.recover(Error('Kalshi data unavailable (503).'));
 assert.equal(out.fetchedAt,at);assert.equal(out.games[0].receivedAt,at-1000);assert.equal(out.games[0].scoreUpdatedAt,at-2000);assert.equal(out.games[0].delayed,true);assert.equal(out.games[0].remaining,null);assert.equal(out.games[0].winEstimate,undefined);assert.equal(out.stale,true);assert.match(out.error,/503/);assert.deepEqual(JSON.parse(JSON.stringify(out.games[0].redCards)),game.redCards);assert.equal(store.matchdayDataKeys.secret,'untouched');
});
test('sports recovery rejects expired, future, oversized or invalid identity snapshots; a final empty board replaces old games',async()=>{
 const store={};let clock=at;const a=module(store,()=>clock);await a.ready;a.remember({fetchedAt:at,games:[game]});await new Promise(setImmediate);
 clock=at+600001;assert.equal(await a.recover(Error()),null);clock=at-1;assert.equal(await module(store,()=>clock).recover(Error()),null);clock=at;
 a.remember({fetchedAt:at,games:[{...game,title:'x'.repeat(800000)}]});assert.equal((await a.recover(Error())).games[0].title,game.title);
 const invalid=structuredClone(store);invalid.matchdayScoreRecovery.games[0].url='https://other.example/';assert.equal(await module(invalid).recover(Error()),null);
 a.remember({fetchedAt:at,games:[]});await new Promise(setImmediate);assert.equal((await module(store).recover(Error())).games.length,0);
});
test('a storage failure cannot block a healthy score read or an in-memory recovery',async()=>{
 const c=vm.createContext({Date});vm.runInContext(source('score-cache.js'),c);const a=c.MatchdayScoreCache.create({now:()=>at,storage:{get:async()=>{throw Error('offline');},set:async()=>{throw Error('full');}}});await a.ready;a.remember({fetchedAt:at,games:[game]});await new Promise(setImmediate);assert.equal((await a.recover(Error())).games.length,1);
});
test('actual worker reuses the saved board during a cold outage, retries normally and drops it on confirmed finish',async()=>{
 let clock=at,offline=false,finished=false,badgeFails=false,calls=0,emptyBatches=0,malformed=false;const store={matchdayPreferences:{marketMode:'expanded',liveBackup:false},matchdayFavorites:Array.from({length:100},(_,i)=>'unmatched-'+i)};
 const m={id:game.id,type:'soccer_tournament_multi_leg',title:game.title,start_date:game.start,details:{league:'EPL',main_game_event_ticker:'KXEPLGAME-CACHE'},related_event_tickers:['KXEPLTOTAL-CACHE']};
 function worker(){let listener;const c=vm.createContext({URL,URLSearchParams,AbortSignal,Date:class extends Date{static now(){return clock;}},console,setTimeout,fetch:async url=>{
   calls++;if(offline)return {ok:false,status:503};const u=new URL(url);let d;
   if(u.pathname.endsWith('/milestones'))d={milestones:u.searchParams.get('type')===m.type?[m]:[],cursor:''};
   else if(u.pathname.endsWith('/live_data/batch')){
     if(malformed)d={};
     else if(!u.searchParams.getAll('milestone_ids').includes(m.id)){emptyBatches++;d={live_datas:null};}
     else d={live_datas:[{milestone_id:m.id,details:{status:finished?'finished':'live',half:'2nd',time:'60',home_same_game_score:1,away_same_game_score:0}}]};
   }
   else if(u.pathname.endsWith('/events'))d={events:(u.searchParams.get('tickers')||'').split(',').filter(Boolean).map(event_ticker=>({event_ticker,markets:[{status:'active'}]})),cursor:''};
   else if(u.pathname.endsWith('/multivariate_event_collections'))d={multivariate_contracts:[],cursor:''};else return {ok:false,status:404};
   return {ok:true,json:async()=>d};
 },chrome:{storage:{local:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{if(badgeFails)throw Error('badge unavailable');},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 c.importScripts=(...names)=>names.forEach(n=>vm.runInContext(source(n),c));vm.runInContext(source('background.js'),c);return (force=true)=>new Promise(r=>listener({type:'matchday:scores',force},{id:'test',url:'chrome-extension://test/sidebar.html'},r));}
 let read=worker(),first=await read();assert.equal(first.ok,true);assert.equal(first.games.length,1);assert.ok(emptyBatches>0,'a successful null-only batch must not discard other valid scores');await new Promise(setImmediate);const freshAt=first.fetchedAt;

 offline=true;clock+=30000;read=worker();const stale=await read();assert.equal(stale.ok,true);assert.equal(stale.stale,true);assert.equal(stale.games[0].score,'1 – 0');assert.equal(stale.games[0].delayed,true);assert.equal(stale.fetchedAt,freshAt);assert.equal(stale.games[0].receivedAt,first.games[0].receivedAt);const after=calls;
 offline=false;badgeFails=true;clock+=30000;const recovered=await read();assert.ok(calls>after);assert.equal(recovered.ok,true);assert.equal(recovered.stale,undefined);assert.equal(recovered.games[0].delayed,false);assert.ok(recovered.fetchedAt>freshAt);
 finished=true;clock+=30000;const final=await read();assert.equal(final.ok,true);assert.equal(final.games.length,0);
 await new Promise(setImmediate);delete store.matchdayScoreRecovery;malformed=true;read=worker();const bad=await read();assert.equal(bad.ok,false);assert.match(bad.error,/unreadable scoreboard/);
});
