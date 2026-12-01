import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=n=>readFileSync(new URL('../extension/'+n,import.meta.url),'utf8');
function worker({discoveryFailure,comboGate,configured=false,startOffset=-3600000,status='live'}={}){
 let now=Date.parse('2026-11-25T22:00Z'),listener,points=7;const calls=[],messages=[],store={matchdayPreferences:{marketMode:'expanded',liveBackup:false},matchdayTracking:{entered:configured?[]:['audit-game']}},m={id:'audit-game',type:'football_game',title:'GB Packers at LA Rams',start_date:new Date(now+startOffset).toISOString(),details:{league:'NFL',main_game_event_ticker:'KXNFLGAME-AUDIT'},related_event_tickers:['KXNFLTOTAL-AUDIT']};
 const Clock=class extends Date{static now(){return now;}};
 const c=vm.createContext({Date:Clock,URL,URLSearchParams,AbortSignal,setTimeout,console,fetch:async url=>{
  const u=new URL(url);calls.push(u);if(u.hostname!=='api.elections.kalshi.com')return {ok:false,status:503,headers:{get:()=>null}};
  let data;if(u.pathname.endsWith('/milestones')){if(discoveryFailure?.(u.searchParams.get('type')))return {ok:false,status:503};data={milestones:u.searchParams.get('type')===m.type?[m]:[],cursor:''};}
  else if(u.pathname.endsWith('/live_data/batch'))data={live_datas:[{milestone_id:m.id,details:{status,quarter:1,clock:'14:00',home_points:points,away_points:0}}]};
  else if(u.pathname.endsWith('/events'))data={events:u.searchParams.get('tickers').split(',').map(event_ticker=>({event_ticker,series_ticker:event_ticker.split('-')[0],markets:[{status:'active'}]})),cursor:''};
  else if(u.pathname.endsWith('/multivariate_event_collections')){if(comboGate)await comboGate;data={multivariate_contracts:[{open_date:'2026-11-01T00:00Z',close_date:'2026-12-01T00:00Z',associated_event_tickers:['KXNFLGAME-AUDIT']}],cursor:''};}
  else throw Error('Unexpected public path');return {ok:true,json:async()=>data};
 },chrome:{storage:{local:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,sendMessage:async m=>messages.push(m),onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:fn=>listener=fn}}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(read(n),c);if(n==='portfolio.js')c.MatchdayPortfolio={create:()=>({ready:Promise.resolve(),configured:()=>configured,status:()=>({configured,ok:configured}),sync:async()=>({configured,ok:configured,at:now,eventTickers:configured?['KXNFLTOTAL-AUDIT']:[]})})};});vm.runInContext(read('background.js'),c);
 return {calls,messages,store,advance(ms){now+=ms;},score(n){points=n;},read:()=>new Promise(resolve=>listener({type:'matchday:scores',force:true},{id:'test',url:'chrome-extension://test/sidebar.html'},resolve))};
}
test('one failed discovery category cannot block healthy sports or refetch their fresh lists',async()=>{
 const w=worker({discoveryFailure:type=>type==='hockey_match'});const first=await w.read();assert.equal(first.ok,true);assert.equal(first.games.length,1);
 const count=type=>w.calls.filter(u=>u.pathname.endsWith('/milestones')&&u.searchParams.get('type')===type).length;
 assert.equal(count('football_game'),1);assert.equal(count('hockey_match'),1);w.advance(31000);await w.read();assert.equal(count('football_game'),1);assert.equal(count('hockey_match'),2);
});
test('slow Combo Builder discovery cannot hold scores; completion patches eligibility on the latest board',async()=>{
 let release;const gate=new Promise(resolve=>release=resolve),w=worker({comboGate:gate});
 try{
  const first=await Promise.race([w.read(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Scores blocked on combo catalog')),300))]);assert.equal(first.ok,true);assert.equal(first.games[0].marketKinds[0],'total');
  w.advance(31000);w.score(14);const second=await w.read();assert.equal(second.games[0].score,'0 – 14');release();await new Promise(setImmediate);
  const update=w.messages.find(m=>m.type==='matchday:enrichment'&&m.patches.some(p=>p.values.comboEligible===true));assert.ok(update);assert.equal(update.fetchedAt,second.fetchedAt);assert.equal(second.games[0].comboEligible,true);assert.equal(second.games[0].score,'0 – 14');assert.equal(Object.hasOwn(update.patches[0].values,'score'),false);
 }finally{release();}
});
test('a newly held game after listed kickoff stays entered and upcoming while its scoreboard still says scheduled',async()=>{
 const w=worker({configured:true,startOffset:-60000,status:'scheduled'});w.score(0);const r=await w.read();assert.equal(r.ok,true);assert.equal(r.games.length,1);assert.equal(r.games[0].live,false);assert.equal(r.games[0].paused,false);assert.equal(r.games[0].future,true);assert.equal(r.games[0].awaitingStart,true);assert.equal(r.games[0].score,'0 – 0');assert.equal(r.games[0].remaining,null);assert.ok(w.store.matchdayTracking.entered.includes('audit-game'));
});
