import {webcrypto} from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const source = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8');
test('7 PM hockey games remain in outgoing scores at 7:03 pregame, advance on real live status and retire only on final',async()=>{
 let listener,status='scheduled',clock=Date.parse('2026-12-01T00:03:00Z');const m={id:'pregame-nhl',type:'hockey_match',title:'Columbus at Pittsburgh',start_date:'2026-12-01T00:00:00Z',details:{league:'NHL',status:'scheduled',main_game_event_ticker:'KXNHLGAME-PREGAME'},related_event_tickers:['KXNHLTOTAL-PREGAME']},store={matchdayPreferences:{marketMode:'all',showUpcoming:true,liveBackup:false}};
 const c=vm.createContext({URL,URLSearchParams,AbortSignal,Date:class extends Date{static now(){return clock;}},console,setTimeout,fetch:async url=>{
  const u=new URL(url);let d;if(u.pathname.endsWith('/milestones'))d={milestones:u.searchParams.get('type')===m.type?[m]:[],cursor:''};else if(u.pathname.endsWith('/live_data/batch'))d={live_datas:[{milestone_id:m.id,details:{status,period:1,period_remaining_time:status==='scheduled'?'20:00':'18:10',home_points:0,away_points:0}}]};else if(u.pathname.endsWith('/events'))d={events:(u.searchParams.get('tickers')||'').split(',').filter(Boolean).map(event_ticker=>({event_ticker,markets:[{status:'active'}]})),cursor:''};else if(u.pathname.endsWith('/multivariate_event_collections'))d={multivariate_contracts:[],cursor:''};else return {ok:false,status:503,headers:{get:()=>null}};return {ok:true,json:async()=>d};
 },chrome:{storage:{local:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,sendMessage:async()=>{},onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 c.importScripts=(...names)=>names.forEach(n=>vm.runInContext(source(n),c));vm.runInContext(source('background.js'),c);const read=()=>new Promise(r=>listener({type:'matchday:scores',force:true},{id:'test',url:'chrome-extension://test/sidebar.html'},r));
 let result=await read();assert.equal(result.ok,true);assert.equal(result.games.length,1);assert.equal(result.games[0].future,true);assert.equal(result.games[0].awaitingStart,true);assert.equal(result.games[0].live,false);
 clock+=60000;status='inprogress';result=await read();assert.equal(result.games.length,1);assert.equal(result.games[0].live,true);assert.equal(result.games[0].future,false);assert.equal(result.games[0].awaitingStart,false);
 clock+=60000;status='closed';result=await read();assert.equal(result.games.length,0);
});
test('stream pushes encode full then delta frames and exact-sidebar recovery uses only the cached published board',async()=>{
 let listener,onData,reads=0;const timers=[],sent=[],at=Date.now();let board={rows:[{market:{id:'KXBTC15M-R-00',event:'KXBTC15M-R',quoteAt:at,yesAsk:.7},chart:{event:'KXBTC15M-R',points:[[at,100]],historyPoints:[[at,100]],historyGaps:[]}}],checkedAt:at};
 const c=vm.createContext({URL,URLSearchParams,AbortSignal,Date,console,setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},fetch:async()=>assert.fail('recovery must not fetch'),chrome:{storage:{local:{get:async()=>({}),set:async()=>{}},onChanged:{addListener(){}}},action:{},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f},sendMessage:async m=>sent.push(m)}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='fifteen.js')c.MatchdayFifteen={...c.MatchdayFifteen,create:()=>({ingest:()=>true,snapshot:()=>board,read:async()=>{reads++;return board;}})};if(n==='fifteen-stream.js')c.MatchdayFifteenStream={create:o=>{onData=o.onData;return {watch:async()=>{}};}};if(n==='portfolio.js')c.MatchdayPortfolio={create:()=>({ready:Promise.resolve(),sync:async()=>({ok:false})})};});vm.runInContext(source('background.js'),c);await new Promise(setImmediate);const owner={id:'test',url:'chrome-extension://test/sidebar.html'},message={type:'matchday:fifteen-snapshot'};
 assert.equal(listener(message,{id:'test',url:'https://kalshi.com'},()=>assert.fail('foreign caller accepted')),undefined);onData({});timers.find(t=>t.ms===1000).fn();board={...board,rows:[{...board.rows[0],market:{...board.rows[0].market,yesAsk:.8,quoteAt:at+1000}}]};onData({});timers.filter(t=>t.ms===1000).at(-1).fn();const frames=sent.filter(m=>m.type==='matchday:fifteen-wire').map(m=>m.frame);assert.deepEqual(frames.map(f=>f.kind),['full','delta']);assert.equal(frames[1].rows[0].chart,undefined);const recovered=await new Promise(r=>listener(message,owner,r));assert.equal(recovered.frame.sequence,2);assert.equal(recovered.frame.data.rows[0].market.yesAsk,.8);assert.equal(reads,0);const negotiated=await new Promise(r=>listener({type:'matchday:fifteen',wire:1},owner,r));assert.equal(negotiated.ok,true);assert.equal(negotiated.rows,undefined);assert.equal(negotiated.frame.kind,'delta');assert.equal(negotiated.frame.sequence,3);assert.equal(reads,1);
});
test('hockey enrichment runs independently of score refresh and patches only its own fields into the latest board',async()=>{
 const at=Date.now(),store={matchdayPreferences:{marketMode:'all',liveBackup:false}},m={id:'hockey-job',type:'hockey_match',title:'Winnipeg at Boston',start_date:new Date(at-1800000).toISOString(),details:{league:'NHL',main_game_event_ticker:'KXNHLGAME-JOB'}};let listener,release,alarm,clock=at,home=1,batches=0;const patches=[];const Clock=class extends Date{static now(){return clock;}};
 const c=vm.createContext({URL,URLSearchParams,AbortSignal,Date:Clock,console,setTimeout,fetch:async url=>{
   const u=new URL(url);let payload;
   if(u.pathname.endsWith('/milestones'))payload={milestones:u.searchParams.get('type')==='hockey_match'?[m]:[],cursor:''};
   else if(u.pathname.endsWith('/events'))payload={events:[{event_ticker:'KXNHLGAME-JOB',markets:[]}],cursor:''};
   else if(u.pathname.endsWith('/multivariate_event_collections'))payload={multivariate_contracts:[],cursor:''};
   else if(u.pathname.endsWith('/live_data/batch')){batches++;payload={live_datas:[{milestone_id:m.id,details:{status:'live',period:2,period_remaining_time:'10:00',home_points:home,away_points:1}}]};}
   else return {ok:false,status:503,headers:{get:()=>null}};return {ok:true,json:async()=>payload};
 },chrome:{storage:{local:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener:f=>alarm=f}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:fn=>listener=fn},sendMessage:async m=>patches.push(m)}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='hockey-feed.js')c.MatchdayHockeyFeed={create:()=>({get:()=>new Promise(r=>release=r)})};});vm.runInContext(source('background.js'),c);
 const response=await Promise.race([new Promise(r=>listener({type:'matchday:scores',force:true},{id:'test',url:'chrome-extension://test/sidebar.html'},r)),new Promise((_,reject)=>setTimeout(()=>reject(Error('hockey blocked scores')),500))]);
 assert.equal(response.ok,true);assert.equal(response.games[0].score,'1 – 1');assert.equal(typeof release,'function');
 release({ok:true,source:'NHL',at,homeScore:1,awayScore:1,remaining:1800,live:true,shots:{home:18,away:12}});await new Promise(setImmediate);assert.ok(patches.some(m=>m.type==='matchday:enrichment'&&m.patches.some(p=>p.values.hockeyLive?.shots.home===18)));
 assert.equal(patches.filter(m=>m.type==='matchday:scores-updated').length,1);clock+=16000;home=2;alarm({name:'matchday:live-count'});await new Promise(r=>setTimeout(r,25));const pushed=patches.filter(m=>m.type==='matchday:scores-updated');assert.equal(pushed.length,2);assert.equal(pushed.at(-1).games[0].score,'1 – 2');assert.equal(pushed.at(-1).fetchedAt,clock);assert.equal(batches,2);alarm({name:'matchday:live-count'});await new Promise(r=>setTimeout(r,25));assert.equal(batches,2);assert.equal(patches.filter(m=>m.type==='matchday:scores-updated').length,2);
});

test('fresh supplements survive worker reload without another history job, expire naturally, and never replace fresh live scores',async()=>{
 let clock=Date.now(),historyJobs=0,home=1;const store={matchdayPreferences:{marketMode:'all',liveBackup:false}};
 const Clock=class extends Date{static now(){return clock;}};
 const m={id:'restart-cache',type:'football_game',title:'Away at Home',start_date:new Date(clock-3600000).toISOString(),details:{league:'NFL',main_game_event_ticker:'KXNFLGAME-RESTART'}};
 function worker(){let listener;const c=vm.createContext({URL,URLSearchParams,AbortSignal,setTimeout,console,Date:Clock,fetch:async url=>{
   const u=new URL(url);if(u.hostname!=='api.elections.kalshi.com')return {ok:false,status:503,headers:{get:()=>null}};
   let data;if(u.pathname.endsWith('/milestones'))data={milestones:u.searchParams.get('type')===m.type?[m]:[],cursor:''};else if(u.pathname.endsWith('/live_data/batch'))data={live_datas:[{milestone_id:m.id,details:{status:'live',quarter:4,clock:'5:00',home_points:home,away_points:0}}]};else if(u.pathname.endsWith('/events'))data={events:u.searchParams.get('tickers').split(',').map(event_ticker=>({event_ticker,markets:[]})),cursor:''};else if(u.pathname.endsWith('/multivariate_event_collections'))data={multivariate_contracts:[],cursor:''};else throw Error('Unexpected URL');return {ok:true,json:async()=>data};
 },chrome:{storage:{local:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:fn=>listener=fn}}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='forecast.js')c.MatchdayForecast={...c.MatchdayForecast,create:()=>({retryMissing:async()=>{},enrich:async entries=>{historyJobs++;for(const {game} of entries)game.scoringPrior={home:21,away:24,sources:['Cached test history']};}})};});vm.runInContext(source('background.js'),c);
 return ()=>new Promise(resolve=>listener({type:'matchday:scores',force:true},{id:'test',url:'chrome-extension://test/sidebar.html'},resolve));}
 let read=worker();await read();await new Promise(r=>setImmediate(r));assert.ok(store.matchdaySupplements.entries.some(([id,r])=>id===m.id&&r.fields.scoringPrior?.value?.home===21));assert.equal(historyJobs,1);
 clock+=5000;home=2;read=worker();let scores=await read();assert.equal(scores.games[0].scoringPrior.home,21);assert.equal(scores.games[0].score,'0 – 2');assert.equal(scores.games[0].receivedAt,clock);assert.equal(historyJobs,1);
 clock+=6*3600000+1;read=worker();await read();await new Promise(r=>setImmediate(r));assert.equal(historyJobs,2);
 m.start_date=new Date(clock-1800000).toISOString();home=3;read=worker();scores=await read();await new Promise(r=>setImmediate(r));assert.equal(historyJobs,3);assert.equal(scores.games[0].score,'0 – 3');
});

test('prediction journal records without the sidebar, exports only to its owner, and verifies a game after it leaves discovery',async()=>{
 let now=Date.parse('2026-11-25T10:00Z'),listener,alarm,live=true,discovered=true;const stored={matchdayPreferences:{marketMode:'all',liveBackup:false}},batches=[];
 const Clock=class extends Date{static now(){return now;}};
 const m={id:'journal-game',title:'Away at Home',type:'football_game',start_date:'2026-11-25T09:00Z',details:{league:'NFL',main_game_event_ticker:'KXNFLGAME-JOURNAL'}};
 const c=vm.createContext({crypto:webcrypto,TextEncoder,URL,Date:Clock,setTimeout,URLSearchParams,AbortSignal,console,fetch:async url=>{
   const u=new URL(url);if(u.origin!=='https://api.elections.kalshi.com')return {ok:false,status:503,headers:{get:()=>null}};
   let payload;if(u.pathname.endsWith('/milestones'))payload={milestones:discovered&&u.searchParams.get('type')==='football_game'?[m]:[],cursor:''};
   else if(u.pathname.endsWith('/events'))payload={events:u.searchParams.get('tickers').split(',').map(event_ticker=>({event_ticker,markets:[]})),cursor:''};
   else if(u.pathname.endsWith('/multivariate_event_collections'))payload={multivariate_contracts:[],cursor:''};
   else{batches.push(u.searchParams.getAll('milestone_ids'));payload={live_datas:[{milestone_id:m.id,details:{status:live?'live':'closed',widget_status:live?'live':'finished',quarter:4,clock:live?'10:00':'00:00',home_points:live?14:21,away_points:10}}]};}
   return {ok:true,json:async()=>payload};
 },chrome:{storage:{local:{get:async()=>structuredClone(stored),set:async v=>Object.assign(stored,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeTextColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener:fn=>alarm=fn}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getManifest:()=>({version:'1.30.0'}),getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:fn=>listener=fn}}}});
 c.importScripts=(...names)=>names.forEach(n=>vm.runInContext(source(n),c));vm.runInContext(source('background.js'),c);
 const owner={id:'test',url:'chrome-extension://test/sidebar.html'},send=message=>new Promise(resolve=>listener(message,owner,resolve));
 for(const sender of [{id:'test',url:'https://kalshi.com/'},{id:'other',url:owner.url},{id:'test',url:'chrome-extension://test/sidebar.html?bad'}]){
   let responded=false;assert.equal(listener({type:'matchday:prediction-report',export:true},sender,()=>responded=true),undefined);assert.equal(responded,false);
 }
 alarm({name:'matchday:live-count'});await new Promise(r=>setTimeout(r,30));
 let report=await send({type:'matchday:prediction-report',export:true});assert.equal(report.ok,true);assert.equal(report.data.records.length,1);assert.equal(report.data.records[0].snapshots[0].origin,'background');assert.equal(report.data.records[0].snapshots[0].extensionVersion,'1.30.0');
 assert.equal(report.data.records[0].snapshots[0].forecast.scope,'regulation');assert.equal(report.data.summary.verified,0);await new Promise(r=>setTimeout(r,30));assert.equal(Object.keys((await send({type:'matchday:prediction-report'})).data.sportsComparisons.protocols).length,5);
 live=false;discovered=false;now+=16*60000;const scores=await send({type:'matchday:scores',force:true});assert.equal(scores.games.length,0);assert.ok(batches.at(-1).includes('journal-game'));
 report=await send({type:'matchday:prediction-report',export:true});assert.equal(report.data.summary.verified,1);assert.equal(report.data.records[0].outcome.total,31);assert.equal(report.data.summary.metrics[0].totalMatches,1);await new Promise(r=>setTimeout(r,30));const local=await send({type:'matchday:prediction-report'});assert.equal(local.data.sportsComparisons.protocols.nfl.checkedAt,now);assert.equal(local.data.sportsComparisons.productionChanged,false);assert.ok(stored.matchdaySportsReviews);const batchesBefore=batches.length;await send({type:'matchday:prediction-report',export:true});assert.equal(batches.length,batchesBefore,'export only reads local history');
});

test('public-score worker paginates, batches and omits credentials without accepting arbitrary URLs', async () => {
  let listener;
  const calls = [];
  const badges = [];
  let alarmListener;
  let preferenceListener;
  let preferences;
  const stored={matchdayFavorites:['b','outside'],matchdayTracking:{entered:['b'],muted:['b']}};
  const fixture = id => ({ id, type: 'football_game', title: id, start_date: new Date().toISOString(), details: { league: 'NFL', main_game_event_ticker: 'KXNFLGAME-' + id.toUpperCase() },related_event_tickers:['KXNFLGAME-'+id.toUpperCase(),'KXNFLTOTAL-'+id.toUpperCase()] });
  const context = vm.createContext({ URL,setTimeout,URLSearchParams, AbortSignal, console, fetch: async (url, options) => {
    calls.push({ url, options });
    const parsed = new URL(url);
    let payload;
    if (parsed.pathname.endsWith('/milestones')) {
      if (parsed.searchParams.get('type') !== 'football_game') payload = { milestones: [], cursor: '' };
      else if (!parsed.searchParams.get('cursor')) payload = { milestones: [fixture('a')], cursor: 'next' };
      else payload = { milestones: [fixture('b')], cursor: '' };
    } else if(parsed.pathname.endsWith('/events')) payload={events:parsed.searchParams.get('tickers').split(',').map(t=>({event_ticker:t,series_ticker:'KXNFLTOTAL',markets:[{status:'active'}]})),cursor:''};
    else if(parsed.pathname.endsWith('/multivariate_event_collections')) payload={multivariate_contracts:[],cursor:''};
    else payload = { live_datas: [{ milestone_id: 'a', details: { status: 'inprogress', quarter: 4, clock: '2:00' } }, { milestone_id: 'b', details: { status: 'closed' } }] };
    return { ok: true, json: async () => payload };
  }, chrome: {storage:{local:{get:async()=>({...stored,matchdayPreferences:preferences}),set:async v=>Object.assign(stored,v)},onChanged:{addListener:fn=>{preferenceListener=fn;}}}, action: {setBadgeBackgroundColor:async()=>{},setBadgeTextColor:async()=>{},setBadgeText:async value=>badges.push(value.text),setTitle:async()=>{}}, alarms:{create(name,options){assert.equal(options.periodInMinutes,name==='matchday:updates'?720:.5);},onAlarm:{addListener:fn=>{alarmListener=fn;}}}, sidePanel: { setPanelBehavior: async () => {} }, runtime: { id: 'test', getURL: name => 'chrome-extension://test/' + name, onInstalled:{addListener(){}},onStartup:{addListener(){}}, onMessage: { addListener: fn => { listener = fn; } } } } });
  context.importScripts = (...names) => names.forEach(name=>vm.runInContext(source(name), context));
  vm.runInContext(source('background.js'), context);
  let rejectedResponded = false;
  listener({ type: 'matchday:scores' }, { tab: { url: 'https://other.example/' } }, () => { rejectedResponded = true; });
  assert.equal(rejectedResponded, false); assert.equal(calls.length, 0);
  listener({type:'matchday:compare',gameId:'a',url:'https://other.example/'},{id:'test',url:'https://kalshi.com/'},()=>{rejectedResponded=true;});assert.equal(rejectedResponded,false);assert.equal(calls.length,0);
  listener({type:'matchday:soccer-events',gameId:'a'},{id:'test',url:'https://kalshi.com/'},()=>{rejectedResponded=true;});assert.equal(rejectedResponded,false);assert.equal(calls.length,0);
  // The browser alarm populates the badge without an open sidebar.
  alarmListener({name:'matchday:live-count'});
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(badges.at(-1),'1');
  assert.deepEqual(Array.from(stored.matchdayFavorites),['outside']);assert.equal(stored.matchdayTracking.entered.length,0);
  assert.ok(calls.some(c=>new URL(c.url).searchParams.getAll('milestone_ids').includes('outside')));
  const result = await new Promise(resolve => listener({ type: 'matchday:scores' }, { id: 'test', url: 'chrome-extension://test/sidebar.html' }, resolve));
  assert.equal(result.ok, true); assert.equal(result.games.length, 1); assert.equal(result.games[0].id, 'a');
  assert.equal(badges.at(-1),'1');
  assert.equal(typeof alarmListener,'function');
  assert.ok(calls.some(c => c.url.includes('cursor=next')));
  for(const type of ['tennis_tournament_singles','tennis_tournament_doubles']) assert.ok(calls.some(c=>new URL(c.url).searchParams.get('type')===type));
  assert.ok(calls.every(c => c.options.credentials === 'omit' && (c.url.startsWith('https://api.elections.kalshi.com/trade-api/v2/') || (new URL(c.url).origin==='https://gateway.polymarket.us' && new URL(c.url).pathname==='/v1/events') || (['https://thedaddy.li/','https://streamic.st/api/getEvents.php'].includes(c.url)) || (new URL(c.url).origin==='https://tim-streams.com'&&new URL(c.url).pathname==='/api/live-upcoming'))));
  preferences={hiddenSports:['basketball','nfl']};
  preferenceListener({matchdayPreferences:{newValue:preferences}},'local');
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(badges.at(-1),'0');
  const owner={id:'test',url:'chrome-extension://test/sidebar.html'};
  const unknown=await new Promise(resolve=>listener({type:'matchday:compare',gameId:'unknown',url:'https://other.example/'},owner,resolve));assert.equal(unknown.ok,false);assert.match(unknown.message,/no longer available/);assert.ok(calls.every(c=>c.url.startsWith('https://api.elections.kalshi.com/')||(new URL(c.url).origin==='https://gateway.polymarket.us'&&new URL(c.url).pathname==='/v1/events') || (['https://thedaddy.li/','https://streamic.st/api/getEvents.php'].includes(c.url)) || (new URL(c.url).origin==='https://tim-streams.com'&&new URL(c.url).pathname==='/api/live-upcoming')));
  const content={id:'test',url:'https://kalshi.com/portfolio',frameId:0,tab:{url:'https://kalshi.com/portfolio'}};
  const before=JSON.stringify(stored.matchdayTracking);let marketResponded=false;const callCount=calls.length;
  assert.equal(listener({type:'matchday:positions',eventTickers:['KXNFLTOTAL-A'],account:'0',evidence:'portfolio-contracts'},{...content,url:'https://kalshi.com/markets/kxnflgame/KXNFLGAME-A',tab:{url:'https://kalshi.com/markets/kxnflgame/KXNFLGAME-A'}},()=>marketResponded=true),undefined);assert.equal(marketResponded,false);assert.equal(calls.length,callCount);assert.equal(JSON.stringify(stored.matchdayTracking),before);
  assert.equal(listener({type:'matchday:positions',eventTickers:['KXNFLTOTAL-A'],account:'0'},content,()=>marketResponded=true),undefined);assert.equal(marketResponded,false);
  await new Promise(resolve=>listener({type:'matchday:positions',eventTickers:['KXNFLTOTAL-A'],account:'0',evidence:'portfolio-contracts'},content,resolve));assert.deepEqual(Array.from(stored.matchdayTracking.entered),['a']);
  await new Promise(resolve=>listener({type:'matchday:tracking',gameId:'a',entered:false},owner,resolve));
  await new Promise(resolve=>listener({type:'matchday:positions',eventTickers:['KXNFLTOTAL-A'],account:'0',evidence:'portfolio-contracts'},content,resolve));assert.deepEqual(Array.from(stored.matchdayTracking.entered),['a']);assert.equal(stored.matchdayTracking.muted.length,0);
  await new Promise(resolve=>listener({type:'matchday:tracking',gameId:'a',entered:true},owner,resolve));assert.deepEqual(Array.from(stored.matchdayTracking.entered),['a']);
  let atpResponded=false;const atpMessage={type:'matchday:atp-listings',entries:[]};
  for(const sender of [{id:'test',frameId:0,url:'https://other.example/en/atp-challenger-tour/challenger-tv'},{id:'other',frameId:0,url:'https://www.atptour.com/en/atp-challenger-tour/challenger-tv'},{id:'test',frameId:1,url:'https://www.atptour.com/en/atp-challenger-tour/challenger-tv'},{id:'test',frameId:0,url:'https://www.atptour.com/en/players'}])assert.equal(listener(atpMessage,sender,()=>atpResponded=true),undefined);
  assert.equal(atpResponded,false);
  let watchResponded=false;const watchMessage={type:'matchday:watch-listings',entries:[{title:'First vs Second',sport:'soccer',start:Date.now(),url:'https://fantasticsoda.com/#/fizz/match/test'}]};
  for(const sender of [{id:'test',frameId:0,url:'https://elsewhere.test/'},{id:'test',frameId:1,url:'https://fantasticsoda.com/'},{id:'other',frameId:0,url:'https://fantasticsoda.com/'},{id:'test',frameId:0,url:'http://fantasticsoda.com/'}])assert.equal(listener(watchMessage,sender,()=>watchResponded=true),undefined);
  assert.equal(watchResponded,false);const learned=await new Promise(resolve=>listener(watchMessage,{id:'test',frameId:0,url:'https://fantasticsoda.com/#/fizz/all'},resolve));assert.equal(learned.ok,true);assert.equal(stored.matchdayWatchCatalog.learned[0].label,'Fantastic Soda');

  const atpResult=await new Promise(resolve=>listener(atpMessage,{id:'test',frameId:0,url:'https://www.atptour.com/en/atp-challenger-tour/challenger-tv'},resolve));assert.equal(atpResult.ok,true);assert.ok(Array.isArray(stored.matchdayATPListings));

});
test('tennis polling persists real score observations across worker restarts and detects match format automatically',async()=>{
  const stored={matchdayPreferences:{marketMode:'expanded'}};let now=Date.now(),gamesA=2,pointsA=40,details,status='live',badge;
  const FakeDate=class extends Date {static now(){return now;}};
  const m={id:'tennis',type:'tennis_tournament_singles',title:'Alpha vs Beta',start_date:new Date(now-3600000).toISOString(),details:{tour:'ATP',round:'Round of 16',first_competitor_id:'a',second_competitor_id:'b',main_game_event_ticker:'KXATPMATCH-TEST'}};
  function worker() {
    let listener,changed;
    const context=vm.createContext({setTimeout,Date:FakeDate,URLSearchParams,AbortSignal,console,fetch:async url=>{
      const u=new URL(url);let data;
      if(u.pathname.endsWith('/milestones')) data={milestones:u.searchParams.get('type')==='tennis_tournament_singles'?[m]:[],cursor:''};
      else if(u.pathname.endsWith('/events')) data={events:u.searchParams.get('tickers').split(',').map(t=>({event_ticker:t,markets:[{status:'active'}]})),cursor:''};
      else if(u.pathname.endsWith('/multivariate_event_collections')) data={multivariate_contracts:[],cursor:''};
      else data={live_datas:[{milestone_id:'tennis',details:{status,widget_status:'live',match_status:status==='live'?'1st_set':status,competitor1_id:'a',competitor2_id:'b',server:'a',completed_rounds:0,competitor1_overall_score:0,competitor2_overall_score:0,competitor1_round_scores:[{score:gamesA}],competitor2_round_scores:[{score:2}],competitor1_current_round_score:15,competitor2_current_round_score:0,competitor1_statistics:{service_points_won:24,service_points_lost:16,points_won:pointsA},competitor2_statistics:{service_points_won:24,service_points_lost:16,points_won:40}}}]};
      return {ok:true,json:async()=>data};
    },chrome:{storage:{local:{get:async()=>JSON.parse(JSON.stringify(stored)),set:async v=>Object.assign(stored,JSON.parse(JSON.stringify(v)))},onChanged:{addListener:fn=>changed=fn}},action:{setBadgeBackgroundColor:async()=>{},setBadgeTextColor:async()=>{},setBadgeText:async v=>{badge=v.text;},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:fn=>listener=fn}}}});
    context.importScripts=(...names)=>names.forEach(n=>vm.runInContext(source(n),context));vm.runInContext(source('background.js'),context);
    return {read:()=>new Promise(resolve=>listener({type:'matchday:scores'},{id:'test',url:'chrome-extension://test/sidebar.html'},resolve)),changed};
  }
  let w=worker(),data=await w.read();assert.equal(data.ok,true);assert.equal(data.games[0].marketKinds.length,0);assert.ok(Number.isFinite(data.games[0].winEstimate.probability));
  now+=31000;gamesA=3;pointsA+=4;await w.read();assert.equal(stored.matchdayTennisHistory.tennis.samples.length,2);
  now+=31000;w=worker();data=await w.read();assert.ok(data.games[0].winEstimate.trend);assert.equal(stored.matchdayTennisHistory.tennis.samples.length,3);
  m.details.tournament_name='Wimbledon';m.details.gender='men';now+=31000;w=worker();
  data=await w.read();assert.equal(data.games[0].winEstimate.format,'five');assert.equal(data.games[0].winEstimate.trend,null);
  const samples=stored.matchdayTennisHistory.tennis.samples.length;
  status='interrupted';now+=31000;data=await w.read();assert.equal(data.games.length,1);assert.equal(data.games[0].live,false);assert.equal(data.games[0].paused,true);assert.equal(data.games[0].winEstimate.paused,true);assert.equal(stored.matchdayTennisHistory.tennis.samples.length,samples);assert.equal(badge,'0');
  status='live';now+=31000;gamesA=4;data=await w.read();assert.equal(data.games[0].live,true);assert.equal(data.games[0].paused,false);
});
test('public-data requests respect Retry-After and do not retry early during a long cooldown',async()=>{
  let now=Date.now(),calls=0,long=false;const waits=[];
  const FakeDate=class extends Date {static now(){return now;}};
  const context=vm.createContext({Date:FakeDate,URLSearchParams,AbortSignal,console,setTimeout:(fn,ms)=>{waits.push(ms);now+=ms;fn();},fetch:async()=>{
    calls++;return calls===1||long?{ok:false,status:429,headers:{get:()=>long?'120':'2'}}:{ok:true,json:async()=>({ok:true})};
  },chrome:{storage:{local:{get:async()=>({})},onChanged:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},runtime:{onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener(){}}}}});
  context.importScripts=(...names)=>names.forEach(n=>vm.runInContext(source(n),context));vm.runInContext(source('background.js'),context);
  assert.equal((await context.get('/events?tickers=TEST')).ok,true);assert.deepEqual(waits,[2000]);assert.equal(calls,2);
  long=true;await assert.rejects(context.get('/events?tickers=TEST'),/rate-limiting/);assert.equal(calls,3);
  await assert.rejects(context.get('/events?tickers=TEST'),/rate-limiting/);assert.equal(calls,3);
});
test('complete portfolio snapshots clear sold positions, preserve other markets and reject stale tabs or partial lists',async()=>{
 let now=Date.now();const store={matchdayFavorites:['c'],matchdayTracking:{entered:['a','b','c'],muted:[]}};
 const FakeDate=class extends Date{static now(){return now;}};
 const fixtures=['a','b','c','d'].map(id=>({id,type:'football_game',title:id,start_date:new Date(now-3600000).toISOString(),details:{league:'NFL',main_game_event_ticker:'KXNFLGAME-'+id.toUpperCase()},related_event_tickers:['KXNFLGAME-'+id.toUpperCase(),'KXNFLTOTAL-'+id.toUpperCase(),'KXNFLSPREAD-'+id.toUpperCase()]}));
 function worker(){let listener;const context=vm.createContext({URL,Date:FakeDate,setTimeout,URLSearchParams,AbortSignal,console,fetch:async url=>{
   const u=new URL(url);let data;if(u.pathname.endsWith('/milestones'))data={milestones:u.searchParams.get('type')==='football_game'?fixtures:[],cursor:''};
   else if(u.pathname.endsWith('/events'))data={events:u.searchParams.get('tickers').split(',').map(t=>({event_ticker:t,markets:[{status:'active'}]})),cursor:''};
   else if(u.pathname.endsWith('/multivariate_event_collections'))data={multivariate_contracts:[],cursor:''};
   else data={live_datas:fixtures.map(m=>({milestone_id:m.id,details:{status:'live',quarter:4,clock:'2:00'}}))};return {ok:true,json:async()=>data};
 },chrome:{storage:{local:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeTextColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:fn=>listener=fn}}}});
   context.importScripts=(...names)=>names.forEach(n=>vm.runInContext(source(n),context));vm.runInContext(source('background.js'),context);
   return (message,path='/portfolio')=>new Promise(resolve=>{const accepted=listener(message,{id:'test',frameId:0,url:'https://kalshi.com'+path,tab:{url:'https://kalshi.com'+path}},resolve);if(accepted!==true)resolve({ok:false});});
 }
 let send=worker();const start=now;
 const report=(eventTickers,extra={})=>({type:'matchday:positions',eventTickers,observedAt:now,account:'0',evidence:'portfolio-contracts',...extra});
 await send(report(['KXNFLTOTAL-A','KXNFLTOTAL-B']));assert.deepEqual(store.matchdayTracking.entered,['a','b','c']);
 now+=1000;await send(report(['KXNFLSPREAD-A','KXNFLTOTAL-B'],{complete:true}));assert.deepEqual(store.matchdayTracking.entered,['a','b']);assert.deepEqual(store.matchdayFavorites,['c']);
 const syncAt=now;now+=1000;await send(report(['KXNFLTOTAL-C'],{observedAt:start}),'/markets/kxnfltotal/KXNFLTOTAL-C');assert.deepEqual(store.matchdayTracking.entered,['a','b']);
 // A delayed old portfolio message cannot undo a newer snapshot, including after worker restart.
 send=worker();await send(report(['KXNFLTOTAL-C'],{complete:true,observedAt:start}));assert.deepEqual(store.matchdayTracking.entered,['a','b']);
 now+=1000;const visit=await send(report(['KXNFLTOTAL-C']),'/markets/kxnfltotal/KXNFLTOTAL-C');assert.equal(visit.ok,false);assert.deepEqual(store.matchdayTracking.entered,['a','b']);
 await send(report(['KXNFLTOTAL-C']));assert.deepEqual(store.matchdayTracking.entered,['a','b','c']);
 // An unchanged older portfolio snapshot cannot clear a position entered more recently.
 await send(report(['KXNFLSPREAD-A','KXNFLTOTAL-B'],{complete:true,observedAt:syncAt}));assert.deepEqual(store.matchdayTracking.entered,['a','b','c']);
 now+=1000;await send(report([],{complete:true}),'/markets/kxnfltotal/KXNFLTOTAL-C');assert.deepEqual(store.matchdayTracking.entered,['a','b','c']);
 await send(report(['invalid'],{complete:true}));assert.deepEqual(store.matchdayTracking.entered,['a','b','c']);
 await send(report([],{complete:true,account:'1'}));assert.deepEqual(store.matchdayTracking.entered,['a','b','c']);
 await send(report([],{complete:true}));assert.deepEqual(store.matchdayTracking.entered,[]);assert.deepEqual(store.matchdayFavorites,['c']);assert.deepEqual(Array.from(store.matchdayTracking.exited).sort(),['a','b','c']);
 now+=1000;await send(report(['KXNFLTOTAL-D']),'/markets/kxnfltotal/KXNFLTOTAL-D');assert.deepEqual(store.matchdayTracking.entered,[]);await send(report(['KXNFLTOTAL-D']));assert.deepEqual(store.matchdayTracking.entered,['d']);
});
test('manual Refresh bypasses the 25-second score cache and queues a fresh fetch after an older in-flight poll', {timeout:5000},async()=>{
 let now=Date.now(),home=0,batches=0,listener,holdNext=false,release,started;
 const FakeDate=class extends Date{static now(){return now;}};
 const milestone={id:'soccer',type:'soccer_tournament_multi_leg',title:'Home vs Away',start_date:new Date(now-3600000).toISOString(),details:{league:'EPL',main_game_event_ticker:'KXEPLGAME-TEST'}};
 const stored={matchdayPreferences:{marketMode:'all',liveBackup:false}},calls=[];
 const context=vm.createContext({URL,Date:FakeDate,setTimeout,URLSearchParams,AbortSignal,console,fetch:async(url,options)=>{
   calls.push({url,options});const u=new URL(url);if(!['https://api.elections.kalshi.com','https://livetv.sx','https://tim-streams.com'].includes(u.origin))return {ok:false,status:503,headers:{get:()=>null}};if(u.origin==='https://livetv.sx')return {ok:true,text:async()=>''};if(u.origin==='https://tim-streams.com')return {ok:true,json:async()=>({events:[],genres:[]})};let payload;
   if(u.pathname.endsWith('/milestones'))payload={milestones:u.searchParams.get('type')==='soccer_tournament_multi_leg'?[milestone]:[],cursor:''};
   else if(u.pathname.endsWith('/events'))payload={events:u.searchParams.get('tickers').split(',').map(t=>({event_ticker:t,markets:[{status:'active'}]})),cursor:''};
   else if(u.pathname.endsWith('/multivariate_event_collections'))payload={multivariate_contracts:[],cursor:''};
   else {batches++;const snapshot=home;payload={live_datas:[{milestone_id:'soccer',details:{status:'live',half:'Halftime',status_text:'Halftime',time:"45'",home_same_game_score:snapshot,away_same_game_score:0,stream:{available:snapshot<2,event_id:28000}}}]};if(holdNext){holdNext=false;started();await new Promise(r=>release=r);}}
   return {ok:true,json:async()=>payload};
 },chrome:{storage:{local:{get:async()=>structuredClone(stored),set:async v=>Object.assign(stored,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeTextColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:fn=>listener=fn}}}});
 context.importScripts=(...names)=>names.forEach(n=>vm.runInContext(source(n),context));vm.runInContext(source('background.js'),context);
 const read=force=>new Promise(resolve=>listener({type:'matchday:scores',force},{id:'test',url:'chrome-extension://test/sidebar.html'},resolve));
 assert.equal((await read(false)).games[0].score,'0 – 0');home=1;now+=1000;
 assert.equal((await read(false)).games[0].score,'0 – 0');assert.equal(batches,1);
 const fresh=await read(true);assert.equal(fresh.games[0].score,'1 – 0');assert.equal(fresh.games[0].total,1);assert.equal(fresh.games[0].kalshiBroadcast.source,'Kalshi');assert.equal(fresh.games[0].remaining,2700);assert.equal(batches,2);assert.equal(context.MatchdaySports.scoringPace(fresh.games[0],null,now).perMinute,1/45);assert.ok(context.MatchdaySports.scoringPace(fresh.games[0],null,now).soccerEstimate);
 now+=30000;holdNext=true;const reached=new Promise(r=>started=r),old=read(false);await reached;const forced=read(true);home=2;release();assert.equal((await old).games[0].score,'1 – 0');const newest=await forced;assert.equal(newest.games[0].score,'2 – 0');assert.equal(newest.games[0].kalshiBroadcast,undefined);assert.equal(batches,4);
 assert.ok(calls.every(c=>c.options.credentials==='omit'&&c.options.cache==='no-store'));
});
test('worker uses a mapped live backup when Kalshi scores fail and provides keyless history comparison',async()=>{
 let now=Date.now(),fail=false,listener,goals='1';const stored={matchdayPreferences:{marketMode:'all'}},calls=[];
 const FakeDate=class extends Date{static now(){return now;}};
 const m={id:'live-match',type:'soccer_tournament_multi_leg',title:'Al Ain vs Esteghlal',start_date:new Date(now-3600000).toISOString(),details:{league:'AFC Champions League',main_game_event_ticker:'KXAFCCLGAME-TEST'}};
 const context=vm.createContext({URL,Date:FakeDate,setTimeout,URLSearchParams,AbortSignal,console,fetch:async(url,options)=>{
   calls.push(url);const u=new URL(url);let payload;
   if(u.hostname==='site.api.espn.com'){
     if(u.pathname.includes('/teams/')){const id=/teams\/(\d+)/.exec(u.pathname)[1];payload={team:{id},season:{year:new Date(m.start_date).getUTCFullYear()},events:Array.from({length:4},(_,i)=>({id:'old'+i,date:new Date(now-(7+i)*86400000).toISOString(),competitions:[{status:{type:{state:'post',completed:true}},competitors:[{team:{id:'11',displayName:'Al Ain'},score:{value:2}},{team:{id:'22',displayName:'Esteghlal'},score:{value:0}}]}]}))};return {ok:true,text:async()=>JSON.stringify(payload)};}
     payload={leagues:[{slug:'afc.champions'}],events:[{id:'123',date:m.start_date,competitions:[{status:{displayClock:"55'",period:2,type:{state:'in',completed:false}},details:[{redCard:true,team:{id:'11'},clock:{displayValue:"18'"},athletesInvolved:[{displayName:'Player One'}]}],competitors:[{homeAway:'home',team:{id:'11',location:'Al Ain',displayName:'Al Ain'},score:goals},{homeAway:'away',team:{id:'22',location:'Esteghlal FC',displayName:'Esteghlal FC'},score:'0'}]}]}]};
   }else if(u.pathname.endsWith('/milestones'))payload={milestones:u.searchParams.get('type')==='soccer_tournament_multi_leg'?[m]:[],cursor:''};
   else if(u.pathname.endsWith('/events'))payload={events:u.searchParams.get('tickers').split(',').map(t=>({event_ticker:t,markets:[{status:'active'}]})),cursor:''};
   else if(u.pathname.endsWith('/multivariate_event_collections'))payload={multivariate_contracts:[],cursor:''};
   else {if(fail)return {ok:false,status:503};payload={live_datas:[{milestone_id:m.id,details:{status:'live',half:'2nd',time:"50'",home_same_game_score:0,away_same_game_score:0}}]};}
   return {ok:true,json:async()=>payload};
 },chrome:{storage:{local:{get:async()=>structuredClone(stored),set:async v=>Object.assign(stored,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeTextColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:fn=>listener=fn}}}});
 context.importScripts=(...names)=>names.forEach(n=>vm.runInContext(source(n),context));vm.runInContext(source('background.js'),context);
 const send=message=>new Promise(resolve=>listener(message,{id:'test',url:'chrome-extension://test/sidebar.html'},resolve));
 const first=await send({type:'matchday:scores'});assert.equal(first.ok,true);assert.equal(first.games[0].scoreSource,'ESPN');assert.equal(first.games[0].score,'1 – 0');assert.equal(first.games[0].total,1);assert.equal(first.games[0].redCards.home.length,1);await new Promise(resolve=>setImmediate(resolve));assert.equal(first.games[0].redCardStrength.games,4);assert.ok(first.games[0].redCardStrength.home>first.games[0].redCardStrength.away);
 const comparison=await send({type:'matchday:compare',gameId:m.id});assert.equal(comparison.ok,true);assert.equal(comparison.teams[0].record,'4–0–0');
 fail=true;goals='2';now+=31000;const backup=await send({type:'matchday:scores',force:true});assert.equal(backup.ok,true);assert.equal(backup.games[0].score,'2 – 0');assert.equal(backup.games[0].scoreSource,'ESPN');assert.ok(calls.some(u=>u.startsWith('https://site.api.espn.com/')));
});

test('API holdings restore every entered game, clear sold games only after complete reads, and take priority over stale portfolio DOM',async()=>{
 let listener,at=Date.now(),held=['KXNFLTOTAL-A','KXNFLTOTAL-B','KXNFLTOTAL-C'],healthy=true;const finished=new Set();
 const stored={matchdayTracking:{entered:[],muted:[]}},games=['a','b','c'].map(id=>({id,title:'Game '+id,type:'football_game',start_date:new Date(at).toISOString(),details:{league:'NFL',main_game_event_ticker:'KXNFLGAME-'+id.toUpperCase()},related_event_tickers:['KXNFLTOTAL-'+id.toUpperCase(),'KXNFLSPREAD-'+id.toUpperCase()]}));
 const owner={id:'api-test',url:'chrome-extension://api-test/sidebar.html'};
 const context=vm.createContext({URL,URLSearchParams,AbortSignal,setTimeout,console,fetch:async(url,options)=>{
  const p=new URL(url);let data;
  if(p.hostname==='gateway.polymarket.us')return {ok:true,json:async()=>({events:[]})};
  if(p.pathname.endsWith('/milestones'))data={milestones:p.searchParams.get('type')==='football_game'?games:[],cursor:''};
  else if(p.pathname.endsWith('/live_data/batch'))data={live_datas:games.map(g=>({milestone_id:g.id,details:{status:finished.has(g.id)?'finished':'inprogress',quarter:4,clock:'3:00',home_points:10,away_points:7}}))};
  else if(p.pathname.endsWith('/events'))data={events:p.searchParams.get('tickers').split(',').map(t=>({event_ticker:t,series_ticker:t.split('-')[0],markets:[{ticker:t+'-YES',status:'active'}]})),cursor:''};
  else if(p.pathname.endsWith('/multivariate_event_collections'))data={multivariate_contracts:[],cursor:''};
  else throw new Error('Unexpected public request');
  return {ok:true,json:async()=>data};
 },chrome:{storage:{local:{get:async()=>stored,set:async v=>Object.assign(stored,v)},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeTextColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'api-test',getURL:n=>'chrome-extension://api-test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 context.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),context);if(n==='portfolio.js')context.MatchdayPortfolio.create=()=>({ready:Promise.resolve(),configured:()=>true,status:()=>({configured:true,ok:healthy}),sync:async()=>({configured:true,ok:healthy,at:++at,eventTickers:held})});});
 vm.runInContext(source('background.js'),context);
 const read=()=>new Promise(resolve=>listener({type:'matchday:scores',force:true},owner,resolve));
 assert.equal((await read()).ok,true);assert.deepEqual(Array.from(stored.matchdayTracking.entered),['a','b','c']);assert.deepEqual(Array.from(stored.matchdayTracking.exited),[]);
 held=['KXNFLSPREAD-A','KXNFLTOTAL-B','KXNFLTOTAL-C'];await read();assert.deepEqual(Array.from(stored.matchdayTracking.entered),['a','b','c']);assert.equal(stored.matchdayTracking.exited.length,0);
 const content={id:'api-test',frameId:0,url:'https://kalshi.com/portfolio',tab:{url:'https://kalshi.com/portfolio'}};
 await new Promise(resolve=>listener({type:'matchday:positions',account:'0',evidence:'portfolio-contracts',eventTickers:[],complete:true,observedAt:Date.now()},content,resolve));assert.deepEqual(Array.from(stored.matchdayTracking.entered),['a','b','c']);
 held=['KXNFLTOTAL-C'];healthy=false;await read();assert.deepEqual(Array.from(stored.matchdayTracking.entered),['a','b','c']);assert.equal(stored.matchdayTracking.exited.length,0);
 healthy=true;await read();assert.deepEqual(Array.from(stored.matchdayTracking.entered),['c']);assert.deepEqual(Array.from(stored.matchdayTracking.exited),['a','b']);
 held=['KXNFLTOTAL-A','KXNFLTOTAL-C'];await read();assert.deepEqual(Array.from(stored.matchdayTracking.exited),['b']);
 finished.add('b');await read();assert.equal(stored.matchdayTracking.exited.length,0);
 held=[];await read();assert.equal(stored.matchdayTracking.entered.length,0);assert.deepEqual(Array.from(stored.matchdayTracking.exited).sort(),['a','c']);
});
test('combo leg event holdings include future games outside the normal shortlist and preserve other positions when a combo closes',async()=>{
 let listener,at=Date.now(),held=['KXMVESPORTS-COMBO','KXNFLTOTAL-FUTURE','KXNFLTOTAL-TODAY'];const store={matchdayPreferences:{marketMode:'all',liveBackup:false}};
 const make=(id,days)=>({id,type:'football_game',title:id+' Away at '+id+' Home',start_date:new Date(Date.now()+days*86400000).toISOString(),details:{league:'NFL',main_game_event_ticker:'KXNFLGAME-'+id.toUpperCase()},related_event_tickers:['KXNFLTOTAL-'+id.toUpperCase()]});const fixtures=[make('future',3),make('unheld',3),make('today',-.02)];
 const c=vm.createContext({URL,URLSearchParams,AbortSignal,setTimeout,console,fetch:async(url,opt)=>{
  const u=new URL(url);if(u.origin!=='https://api.elections.kalshi.com')return {ok:false,status:503,headers:{get:()=>null}};
  let data;if(u.pathname.endsWith('/milestones'))data={milestones:u.searchParams.get('type')==='football_game'?fixtures:[],cursor:''};
  else if(u.pathname.endsWith('/live_data/batch'))data={live_datas:fixtures.filter(m=>u.searchParams.getAll('milestone_ids').includes(m.id)).map(m=>({milestone_id:m.id,details:{status:m.id==='today'?'live':'not_started',quarter:3,clock:'5:00',home_points:10,away_points:7}}))};
  else if(u.pathname.endsWith('/events'))data={events:u.searchParams.get('tickers').split(',').map(event_ticker=>({event_ticker,markets:[{status:'active'}]})),cursor:''};
  else if(u.pathname.endsWith('/multivariate_event_collections'))data={multivariate_contracts:[],cursor:''};else throw Error('Unexpected request');return {ok:true,json:async()=>data};
 },chrome:{storage:{local:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'combo-test',getURL:n=>'chrome-extension://combo-test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='portfolio.js')c.MatchdayPortfolio.create=()=>({ready:Promise.resolve(),status:()=>({configured:true}),sync:async()=>({ok:true,at:++at,eventTickers:held})});});vm.runInContext(source('background.js'),c);
 const read=()=>new Promise(resolve=>listener({type:'matchday:scores',force:true},{id:'combo-test',url:'chrome-extension://combo-test/sidebar.html'},resolve));
 const first=await read();assert.equal(first.ok,true);assert.ok(first.games.some(g=>g.id==='future'&&g.future&&!g.live));assert.ok(!first.games.some(g=>g.id==='unheld'));assert.deepEqual([...store.matchdayTracking.entered].sort(),['future','today']);
 held=['KXNFLTOTAL-TODAY'];await read();assert.deepEqual([...store.matchdayTracking.entered],['today']);assert.deepEqual([...store.matchdayTracking.exited],['future']);
});
test('soccer events fall back to Kalshi game_stats with verified team IDs, while basic yellow cards are already available in scores',async()=>{
 let listener;const stored={matchdayPreferences:{marketMode:'all',liveBackup:false}},calls=[];
 const m={id:'kalshi-game',title:'Home vs Away',type:'soccer_tournament_multi_leg',start_date:new Date(Date.now()-3600000).toISOString(),details:{league:'Egyptian Premier League',home_team_id:'home-id',away_team_id:'away-id',main_game_event_ticker:'KXEGYPTGAME-TEST'}};
 const stats={pbp:{periods:[{home_team_id:'home-id',away_team_id:'away-id',period_number:2,events:[{id:'yellow',type:'soccer_event',event_type:'yellow_card',competitor:'home',match_time:55,player_name:'Booked Player'},{id:'corner',type:'soccer_event',event_type:'corner_kick',competitor:'away',match_time:61}]}]}};
 const c=vm.createContext({URL,URLSearchParams,AbortSignal,setTimeout,console,fetch:async(url,options)=>{calls.push({url,options});const u=new URL(url);let data;
  if(u.hostname!=='api.elections.kalshi.com')return {ok:false,status:503,headers:{get:()=>null}};
  if(u.pathname.endsWith('/milestones'))data={milestones:u.searchParams.get('type')===m.type?[m]:[],cursor:''};
  else if(u.pathname.endsWith('/live_data/batch'))data={live_datas:[{milestone_id:m.id,details:{status:'live',half:'2nd',time:"65'",home_same_game_score:1,away_same_game_score:0,home_significant_events:[{event_type:'yellow_card',player:'Booked Player',time:"55'"}]}}]};
  else if(u.pathname.endsWith('/game_stats'))data=stats;
  else if(u.pathname.endsWith('/events'))data={events:u.searchParams.get('tickers').split(',').map(event_ticker=>({event_ticker,markets:[{status:'active'}]})),cursor:''};
  else if(u.pathname.endsWith('/multivariate_event_collections'))data={multivariate_contracts:[],cursor:''};else throw Error('Unexpected public path');
  return {ok:true,status:200,headers:{get:()=>null},json:async()=>data,text:async()=>JSON.stringify(data)};
 },chrome:{storage:{local:{get:async()=>structuredClone(stored),set:async v=>Object.assign(stored,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='live-backup.js'){const original=c.MatchdayLiveBackup;c.MatchdayLiveBackup={...original,create:opts=>({...original.create(opts),timeline:async()=>({ok:true,source:'ESPN',coverage:false,at:Date.now(),events:[],stats:{home:{onTarget:3,shots:9,possession:60},away:{onTarget:1,shots:4,possession:40}}})})};}});vm.runInContext(source('background.js'),c);const send=message=>new Promise(resolve=>listener(message,{id:'test',url:'chrome-extension://test/sidebar.html'},resolve));
 const scores=await send({type:'matchday:scores'});assert.equal(scores.ok,true);assert.equal(scores.games[0].soccerEvents.events[0].kind,'yellow');assert.equal(scores.games[0].soccerEvents.partial,true);
 const result=await send({type:'matchday:soccer-events',gameId:m.id});assert.equal(result.source,'Kalshi');assert.equal((await send({type:'matchday:scores'})).games[0].soccerStats.stats.home.shots,9);assert.equal(result.coverage,true);assert.equal(result.totals.away.corners,1);await send({type:'matchday:soccer-events',gameId:m.id});const statsCalls=calls.filter(c=>c.url.includes('/game_stats'));assert.equal(statsCalls.length,1);assert.equal(statsCalls[0].options.credentials,'omit');assert.equal(new URL(statsCalls[0].url).pathname,'/trade-api/v2/live_data/milestone/kalshi-game/game_stats');
});
test('optional history runs independently of score responses, shares one job across refreshes and publishes only supplemental fields to the latest board',async()=>{
 let listener,home=1,historyCalls=0,releaseHistory,clock=Date.now();const messages=[],store={matchdayPreferences:{marketMode:'all',liveBackup:false}};
 const historyGate=new Promise(resolve=>releaseHistory=resolve),FakeDate=class extends Date{static now(){return clock;}};
 const m={id:'background-work',type:'football_game',title:'Away at Home',start_date:new Date(clock-3600000).toISOString(),details:{league:'NFL',main_game_event_ticker:'KXNFLGAME-TEST'}};
 const c=vm.createContext({URL,URLSearchParams,AbortSignal,setTimeout,console,Date:FakeDate,fetch:async url=>{const u=new URL(url);if(u.hostname!=='api.elections.kalshi.com')return {ok:false,status:503,headers:{get:()=>null}};let data;
  if(u.pathname.endsWith('/milestones'))data={milestones:u.searchParams.get('type')===m.type?[m]:[],cursor:''};else if(u.pathname.endsWith('/live_data/batch'))data={live_datas:[{milestone_id:m.id,details:{status:'live',quarter:4,clock:'5:00',home_points:home,away_points:0}}]};else if(u.pathname.endsWith('/events'))data={events:u.searchParams.get('tickers').split(',').map(event_ticker=>({event_ticker,markets:[{status:'active'}]})),cursor:''};else if(u.pathname.endsWith('/multivariate_event_collections'))data={multivariate_contracts:[],cursor:''};else throw Error('Unexpected path');return {ok:true,status:200,json:async()=>data};
 },chrome:{storage:{local:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,sendMessage:async message=>messages.push(structuredClone(message)),onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='forecast.js')c.MatchdayForecast={...c.MatchdayForecast,create:()=>({retryMissing:async()=>{},enrich:async entries=>{historyCalls++;await historyGate;for(const {game} of entries)game.scoringPrior={home:21,away:24,games:4,sources:['Test history']};}})};});vm.runInContext(source('background.js'),c);
 const send=force=>new Promise(resolve=>listener({type:'matchday:scores',force},{id:'test',url:'chrome-extension://test/sidebar.html'},resolve));
 const first=await Promise.race([send(false),new Promise((_,reject)=>setTimeout(()=>reject(Error('Scores blocked on optional history')),300))]);assert.equal(first.ok,true);assert.equal(first.games[0].score,'0 – 1');assert.equal(first.games[0].scoringPrior,undefined);assert.equal(historyCalls,1);
 clock+=30000;home=2;const second=await send(true);assert.equal(second.games[0].score,'0 – 2');assert.equal(historyCalls,1);const stamp=second.games[0].receivedAt;releaseHistory();await new Promise(resolve=>setImmediate(resolve));
 const update=messages.findLast(message=>message.type==='matchday:enrichment'&&message.patches.some(p=>p.values.scoringPrior));assert.ok(update);assert.equal(update.fetchedAt,second.fetchedAt);assert.equal(update.patches[0].values.scoringPrior.home,21);assert.equal(Object.hasOwn(update.patches[0].values,'score'),false);assert.equal(second.games[0].score,'0 – 2');assert.equal(second.games[0].receivedAt,stamp);
});

test('followed games survive missing discovery and score rows across restart, recover fresh data and leave only on confirmed finish',async()=>{
 let clock=Date.parse('2026-11-25T22:30:00Z'),visible=true,scorePresent=true,discoveryFails=false,scoreFails=false,status='scheduled',points=0;
 const Clock=class extends Date{static now(){return clock;}},m={id:'rams-packers',title:'GB Packers at LA Rams',type:'football_game',start_date:'2026-11-26T01:00:00Z',details:{league:'NFL',main_game_event_ticker:'KXNFLGAME-26NOV25GBLAR'}},store={matchdayTracking:{entered:[m.id],confirmed:[m.id]},matchdayPreferences:{marketMode:'expanded',liveBackup:false}},requests=[];
 function worker(){let listener;const c=vm.createContext({URL,URLSearchParams,AbortSignal,setTimeout,console,Date:Clock,fetch:async url=>{
  const u=new URL(url);requests.push(u.pathname);if(u.hostname!=='api.elections.kalshi.com')return {ok:false,status:503,headers:{get:()=>null}};
  let data;if(u.pathname.endsWith('/milestones')){if(discoveryFails)throw Error('Discovery outage');data={milestones:visible&&u.searchParams.get('type')===m.type?[m]:[],cursor:''};}
  else if(u.pathname.endsWith('/live_data/batch')){if(scoreFails)throw Error('Score outage');data={live_datas:scorePresent?[{milestone_id:m.id,details:{status,quarter:1,clock:'14:00',home_points:points,away_points:0,last_updated_ts:(clock-600000)/1000}}]:[]};}
  else if(u.pathname.endsWith('/events'))data={events:u.searchParams.get('tickers').split(',').map(event_ticker=>({event_ticker,markets:[]})),cursor:''};
  else if(u.pathname.endsWith('/multivariate_event_collections'))data={multivariate_contracts:[],cursor:''};else throw Error('Unexpected URL');return {ok:true,json:async()=>data};
 },chrome:{storage:{local:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:fn=>listener=fn}}}});
 c.importScripts=(...names)=>names.forEach(n=>vm.runInContext(source(n),c));vm.runInContext(source('background.js'),c);return ()=>new Promise(resolve=>listener({type:'matchday:scores',force:true},{id:'test',url:'chrome-extension://test/sidebar.html'},resolve));}
 let read=worker(),r=await read();assert.equal(r.ok,true);assert.equal(r.games.length,1);assert.equal(r.games[0].delayed,false);await new Promise(setImmediate);assert.equal(store.matchdayTrackedGames.entries.length,1);
 visible=false;scorePresent=false;clock+=6*60000;read=worker();r=await read();assert.equal(r.ok,true);assert.equal(r.games.length,1);assert.equal(r.games[0].future,true);assert.equal(r.games[0].retained,true);assert.equal(r.games[0].receivedAt,clock-6*60000);assert.deepEqual(store.matchdayTracking.entered,[m.id]);
 clock=Date.parse('2026-11-26T01:02:00Z');discoveryFails=true;scoreFails=true;read=worker();r=await read();assert.equal(r.ok,true);assert.equal(r.games.length,1);assert.equal(r.games[0].pauseLabel,'DATA DELAYED');assert.equal(r.games[0].delayed,true);assert.equal(r.games[0].remaining,null);assert.equal(r.games[0].receivedAt,Date.parse('2026-11-25T22:30:00Z'));
 discoveryFails=false;scoreFails=false;scorePresent=true;status='live';points=7;r=await read();assert.equal(r.ok,true);assert.equal(r.games[0].score,'0 – 7');assert.equal(r.games[0].retained,undefined);const lastAt=r.games[0].receivedAt;await new Promise(setImmediate);
 scorePresent=false;clock+=31000;read=worker();r=await read();assert.equal(r.games[0].live,true);assert.equal(r.games[0].delayed,true);assert.equal(r.games[0].score,'0 – 7');assert.equal(r.games[0].receivedAt,lastAt);
 scorePresent=true;status='finished';r=await read();assert.equal(r.ok,true);assert.equal(r.games.length,0);assert.equal(store.matchdayTracking.entered.length,0);await new Promise(setImmediate);assert.equal(store.matchdayTrackedGames.entries.length,0);
});

test('15m prices respond independently of holdings; confirmed combo and primary-account metadata arrive separately',async()=>{
 const close=Math.ceil(Date.now()/900000)*900000,at=close-60000,Clock=class extends Date{static now(){return at;}},event='KXWTI15M-TEST',market={ticker:event+'-15',event_ticker:event,market_type:'binary',status:'active',open_time:new Date(close-900000).toISOString(),close_time:new Date(close).toISOString(),floor_strike:80,strike_type:'greater_or_equal',custom_strike:{round_digits:'2'},rules_primary:'Pyth close price of the 1-minute candlestick',yes_ask_dollars:'.96',no_ask_dollars:'.05'};
 let listener,release;const patches=[],calls=[],store={};
 const c=vm.createContext({URL,URLSearchParams,AbortSignal,Date:Clock,console,setTimeout,fetch:async(url,opt)=>{calls.push({url,opt});const p=new URL(url);let data;
   if(p.pathname.endsWith('/markets'))data={markets:[market],cursor:''};
   else if(p.pathname.includes('/live_data/events/'))data={live_data:{type:'commodity',details:{asset:'WTI',cadence:'15min',event_ticker:event,timeseries:Array.from({length:1801},(_,i)=>({t:at-(1800-i)*1000,v:81+.1*Math.sin((i-1800)/25)}))}}};
   else if(p.pathname.endsWith('/multivariate_event_collections'))data={multivariate_contracts:[{associated_events:[{ticker:event}],open_date:new Date(at-3600000).toISOString(),close_date:new Date(close).toISOString()}],cursor:''};
   else return {ok:false,status:404,headers:{get:()=>null}};return {ok:true,headers:{get:()=>null},json:async()=>data};
 },chrome:{storage:{local:{get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:fn=>listener=fn},sendMessage:async m=>patches.push(m)}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='portfolio.js')c.MatchdayPortfolio={create:()=>({ready:Promise.resolve(),configured:()=>true,status:()=>({}),sync:()=>new Promise(r=>release=r)})};});vm.runInContext(source('background.js'),c);
 assert.equal(listener({type:'matchday:fifteen'},{id:'other',url:'chrome-extension://test/sidebar.html'},()=>assert.fail('Foreign caller received prices')),undefined);assert.equal(calls.length,0);
 const data=await Promise.race([new Promise(r=>listener({type:'matchday:fifteen',combos:true},{id:'test',url:'chrome-extension://test/sidebar.html'},r)),new Promise((_,reject)=>setTimeout(()=>reject(Error('Holdings blocked the price feed')),1000))]);
 assert.equal(data.ok,true);assert.equal(data.rows.length,1);assert.equal(patches.filter(p=>p.type==='matchday:fifteen-meta').length,0);
 const beforeWatch=calls.length,watch=await new Promise(r=>listener({type:'matchday:fifteen-watch',visible:true},{id:'test',url:'chrome-extension://test/sidebar.html'},r));assert.equal(watch.ok,true);assert.equal(calls.length,beforeWatch,'visible stream heartbeat does not request feeds or holdings');
 assert.equal(listener({type:'matchday:fifteen-watch',visible:true},{id:'foreign',url:'chrome-extension://test/sidebar.html'},()=>assert.fail('foreign stream heartbeat accepted')),undefined);
 release({configured:true,ok:true,eventTickers:[event],at,keyId:'must-not-escape'});await new Promise(setImmediate);
 const meta=patches.find(p=>p.type==='matchday:fifteen-meta');assert.ok(meta);assert.deepEqual([...meta.enteredEvents],[event]);assert.deepEqual([...meta.comboEvents],[event]);assert.equal(meta.portfolioReady,true);assert.doesNotMatch(JSON.stringify(meta),/must-not-escape|keyId/);assert.ok(calls.every(c=>c.opt.credentials==='omit'));
});

test('forecast history alarm operates without a sidebar, coalesces jobs and protects reports from foreign callers',async()=>{
 let listener,alarm,release,observed=0,reads=0,resolved=0;const store={},c=vm.createContext({URL,URLSearchParams,AbortSignal,Date,console,setTimeout,fetch:async()=>{throw Error('unexpected network');},chrome:{storage:{local:{get:async()=>store,set:async d=>Object.assign(store,d)},onChanged:{addListener(){}}},action:{},alarms:{create(){},onAlarm:{addListener:f=>alarm=f}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='fifteen.js')c.MatchdayFifteen={create:()=>({researchBoard:board=>({...board,researchOnly:true}),read:()=>{reads++;return new Promise(r=>release=r);},result:async()=>({})})};if(n==='fifteen-history.js')c.MatchdayFifteenHistory={create:()=>({observe:async board=>{assert.equal(board.researchOnly,true);observed++;},resolve:async()=>resolved++,report:async()=>({mode:'paper',liveOrders:false})})};if(n==='portfolio.js')c.MatchdayPortfolio={create:()=>({ready:Promise.resolve(),sync:async()=>({ok:true,at:Date.now(),positions:[]})})};});vm.runInContext(source('background.js'),c);
 assert.equal(listener({type:'matchday:paper-report'},{id:'foreign',url:'chrome-extension://test/sidebar.html'},()=>assert.fail()),undefined);alarm({name:'matchday:fifteen-history'});alarm({name:'matchday:fifteen-history'});await new Promise(setImmediate);assert.equal(reads,1);release({rows:[]});await new Promise(setImmediate);assert.equal(observed,1);assert.equal(resolved,1);
 const report=await new Promise(r=>listener({type:'matchday:paper-report'},{id:'test',url:'chrome-extension://test/sidebar.html'},r));assert.equal(report.data.liveOrders,false);store.matchdayPaperExitSettings={enabled:false};alarm({name:'matchday:fifteen-history'});await new Promise(setImmediate);assert.equal(reads,1);
});

test('a hidden sidebar cannot be reactivated by an older pending chart response',async()=>{
 let listener,release,watches=0,stops=0;const store={},c=vm.createContext({URL,URLSearchParams,AbortSignal,Date,console,setTimeout,fetch:async()=>{throw Error('unexpected network');},chrome:{storage:{local:{get:async()=>store,set:async d=>Object.assign(store,d)},onChanged:{addListener(){}}},action:{},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);
  if(n==='fifteen.js')c.MatchdayFifteen={...c.MatchdayFifteen,create:()=>({read:()=>new Promise(r=>release=r),snapshot:()=>({rows:[]}),researchBoard:b=>b})};
  if(n==='fifteen-stream.js')c.MatchdayFifteenStream={...c.MatchdayFifteenStream,create:()=>({watch:async()=>{watches++;},stop:()=>{stops++;}})};
  if(n==='portfolio.js')c.MatchdayPortfolio={create:()=>({ready:Promise.resolve(),sync:async()=>({ok:false}),status:()=>({})})};
 });vm.runInContext(source('background.js'),c);
 const owner={id:'test',url:'chrome-extension://test/sidebar.html'},pending=new Promise(r=>listener({type:'matchday:fifteen'},owner,r));await new Promise(setImmediate);assert.equal(typeof release,'function');
 listener({type:'matchday:fifteen-watch',visible:false},owner,()=>{});assert.equal(stops,1);release({rows:[],checkedAt:Date.now()});assert.equal((await pending).ok,true);assert.equal(watches,0);
});

test('offscreen monitor uses a dedicated worker reason, one context and protects tick messages by exact owner document',async()=>{
 let listener,created=0,reads=0;const c=vm.createContext({URL,URLSearchParams,AbortSignal,Date,console,setTimeout,clearTimeout,fetch:async()=>{throw Error('unexpected network');},chrome:{storage:{local:{get:async()=>({matchdayPaperExitSettings:{enabled:true}}),set:async()=>{}},onChanged:{addListener(){}}},action:{},offscreen:{createDocument:async p=>{created++;assert.equal(p.url,'monitor.html');assert.deepEqual([...p.reasons],['WORKERS']);}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,getContexts:async()=>[],onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='fifteen.js')c.MatchdayFifteen={create:()=>({researchBoard:board=>({...board,researchOnly:true}),read:async()=>{reads++;return {rows:[]};},result:async()=>({})})};if(n==='fifteen-history.js')c.MatchdayFifteenHistory={create:()=>({observe:async()=>{},resolve:async()=>{}})};if(n==='portfolio.js')c.MatchdayPortfolio={create:()=>({ready:Promise.resolve(),sync:async()=>({ok:true,at:Date.now(),positions:[]})})};});vm.runInContext(source('background.js'),c);await new Promise(setImmediate);assert.equal(created,1);assert.equal(listener({type:'matchday:monitor-tick'},{id:'test',url:'https://kalshi.com'},()=>assert.fail()),undefined);await new Promise(r=>listener({type:'matchday:monitor-tick'},{id:'test',url:'chrome-extension://test/monitor.html'},r));assert.equal(reads,1);
});

test('read-only monitor ticks coalesce thirty-second research scans without polling holdings',async()=>{
 let listener,clock=Date.now(),positions=[],holdingsReads=0;const scans=[],store={},Clock=class extends Date{static now(){return clock;}};
 const c=vm.createContext({URL,URLSearchParams,AbortSignal,Date:Clock,console,setTimeout,fetch:async()=>{throw Error('unexpected network');},chrome:{storage:{local:{get:async()=>store,set:async d=>Object.assign(store,d)},onChanged:{addListener(){}}},action:{},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='fifteen.js')c.MatchdayFifteen={create:()=>({researchBoard:board=>({...board,researchOnly:true}),read:async options=>{scans.push(options);return {rows:[]};},result:async()=>({})})};if(n==='fifteen-history.js')c.MatchdayFifteenHistory={create:()=>({observe:async()=>{},resolve:async()=>{}})};if(n==='portfolio.js')c.MatchdayPortfolio={create:()=>({ready:Promise.resolve(),sync:async()=>{holdingsReads++;return {ok:true,at:clock,positions};}})};});vm.runInContext(source('background.js'),c);
 const tick=()=>new Promise(r=>listener({type:'matchday:monitor-tick'},{id:'test',url:'chrome-extension://test/monitor.html'},r));
 await tick();assert.equal(scans.length,1);clock+=5000;await tick();assert.equal(scans.length,1);positions=[{ticker:'KXBTC15M-ROUND-00'}];clock+=5000;await tick();assert.equal(scans.length,1);positions=[];clock+=20000;await tick();assert.equal(scans.length,2);assert.equal(holdingsReads,0);assert.equal(scans[1],undefined);
});

test('background research keeps collecting with paper exits disabled without holdings or order requests',async()=>{
 let alarm,reads=0,observations=0,clock=Date.parse('2026-11-28T12:00:00Z');class Clock extends Date{static now(){return clock;}}
 const c=vm.createContext({URL,URLSearchParams,AbortSignal,Date:Clock,console,setTimeout,fetch:async()=>{throw Error('unexpected request');},chrome:{storage:{local:{get:async()=>({matchdayPaperExitSettings:{enabled:false}}),set:async()=>{}},onChanged:{addListener(){}}},action:{},alarms:{create(){},onAlarm:{addListener:f=>alarm=f}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener(){}}}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='fifteen.js')c.MatchdayFifteen={create:()=>({read:async()=>{reads++;return {rows:[]};},researchBoard:b=>b,result:async()=>({})})};if(n==='fifteen-history.js')c.MatchdayFifteenHistory={create:()=>({observe:async()=>observations++,resolve:async()=>{},researchRecords:async()=>[]})};if(n==='portfolio.js')c.MatchdayPortfolio={create:()=>({ready:Promise.resolve(),sync:async()=>assert.fail('paper-disabled research must not request holdings')})};});vm.runInContext(source('background.js'),c);
 alarm({name:'matchday:fifteen-history'});await new Promise(setImmediate);assert.equal(reads,1);assert.equal(observations,1);clock+=5000;alarm({name:'matchday:fifteen-history'});await new Promise(setImmediate);assert.equal(reads,1);clock+=26000;alarm({name:'matchday:fifteen-history'});await new Promise(setImmediate);assert.equal(reads,2);
});

test('healthy scores return before slow backup, coalesce it and select against the latest board without resurrecting finished games',async()=>{
 let clock=Date.now(),listener,home=1,finished=false,hold=false,release,backupCalls=0;const store={matchdayPreferences:{marketMode:'all'}},seen=[],pushed=[];
 const m={id:'fast-backup',type:'soccer_tournament_multi_leg',title:'Home vs Away',start_date:new Date(clock-3600000).toISOString(),details:{league:'EPL',main_game_event_ticker:'KXEPLGAME-FAST'}};
 const Clock=class extends Date{static now(){return clock;}};
 const c=vm.createContext({URL,URLSearchParams,AbortSignal,Date:Clock,console,setTimeout,fetch:async url=>{const u=new URL(url);let d;if(u.hostname!=='api.elections.kalshi.com')return {ok:false,status:503,headers:{get:()=>null}};if(u.pathname.endsWith('/milestones'))d={milestones:u.searchParams.get('type')===m.type?[m]:[],cursor:''};else if(u.pathname.endsWith('/events'))d={events:[{event_ticker:'KXEPLGAME-FAST',markets:[]}],cursor:''};else if(u.pathname.endsWith('/multivariate_event_collections'))d={multivariate_contracts:[],cursor:''};else if(u.pathname.endsWith('/live_data/batch'))d={live_datas:[{milestone_id:m.id,details:{status:finished?'finished':'live',half:'2nd',time:"60'",home_same_game_score:home,away_same_game_score:0}}]};else return {ok:false,status:503};return {ok:true,json:async()=>d};},chrome:{storage:{local:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:fn=>listener=fn},sendMessage:async m=>pushed.push(structuredClone(m))}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='live-backup.js'){const api=c.MatchdayLiveBackup;c.MatchdayLiveBackup={...api,create:opts=>{const engine=api.create(opts);return {...engine,enrich:async(matches,board)=>{backupCalls++;if(hold)await new Promise(r=>release=r);return board;},cached:async(matches,board)=>{seen.push([...board.values()].map(g=>g?.homeScore));return new Map(board);}};}};}});vm.runInContext(source('background.js'),c);
 const read=()=>new Promise(r=>listener({type:'matchday:scores'},{id:'test',url:'chrome-extension://test/sidebar.html'},r));assert.equal((await read()).games[0].score,'1 – 0');assert.equal(backupCalls,1);
 hold=true;clock+=16000;home=2;const fast=await Promise.race([read(),new Promise((_,reject)=>setTimeout(()=>reject(Error('backup blocked fresh scores')),500))]);assert.equal(fast.games[0].score,'2 – 0');assert.equal(typeof release,'function');
 clock+=16000;home=3;assert.equal((await read()).games[0].score,'3 – 0');assert.equal(backupCalls,2,'in-flight backup is shared');release();await new Promise(setImmediate);assert.deepEqual(seen.at(-1),[3]);assert.equal(pushed.filter(m=>m.type==='matchday:scores-updated').at(-1).games[0].score,'3 – 0');
 clock+=16000;await read();assert.equal(typeof release,'function');clock+=16000;finished=true;const final=await read();assert.equal(final.ok,true,final.error);assert.equal(final.games.length,0);release();await new Promise(setImmediate);assert.equal(pushed.filter(m=>m.type==='matchday:scores-updated').at(-1).games.length,0);
});

test('negative lookups reuse TTL, independent sources continue around a slow provider, and supplement writes coalesce',async()=>{
 let clock=Date.now(),listener,holdTim=false,release,writes=0;const jobs={};const stored={matchdayPreferences:{marketMode:'all',liveBackup:false}},m={id:'negative-cache',type:'football_game',title:'Away at Home',start_date:new Date(clock-3600000).toISOString(),details:{league:'NFL',main_game_event_ticker:'KXNFLGAME-NEG'}};
 const Clock=class extends Date{static now(){return clock;}},c=vm.createContext({URL,URLSearchParams,AbortSignal,Date:Clock,console,setTimeout,fetch:async url=>{const u=new URL(url);if(u.hostname!=='api.elections.kalshi.com')return {ok:false,status:503,headers:{get:()=>null}};let d;if(u.pathname.endsWith('/milestones'))d={milestones:u.searchParams.get('type')===m.type?[m]:[],cursor:''};else if(u.pathname.endsWith('/events'))d={events:[{event_ticker:'KXNFLGAME-NEG',markets:[]}],cursor:''};else if(u.pathname.endsWith('/multivariate_event_collections'))d={multivariate_contracts:[],cursor:''};else d={live_datas:[{milestone_id:m.id,details:{status:'live',quarter:3,clock:'10:00',home_points:14,away_points:7}}]};return {ok:true,json:async()=>d};},chrome:{storage:{local:{get:async()=>structuredClone(stored),set:async v=>{if(v.matchdaySupplements)writes++;Object.assign(stored,structuredClone(v));}},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 const providers={'forecast.js':'MatchdayForecast','streams.js':'MatchdayStreams','polymarket-streams.js':'MatchdayPolymarketStreams','tim-streams.js':'MatchdayTimStreams','livetv.js':'MatchdayLiveTV','atp-streams.js':'MatchdayATPStreams','watch-catalog.js':'MatchdayWatchCatalog'};
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);const key=providers[n];if(key){const api=c[key];c[key]={...api,create:opts=>({...api.create(opts),enrich:async()=>{jobs[n]=(jobs[n]||0)+1;if(n==='tim-streams.js'&&holdTim)await new Promise(r=>release=r);}})};}});vm.runInContext(source('background.js'),c);
 const read=()=>new Promise(r=>listener({type:'matchday:scores'},{id:'test',url:'chrome-extension://test/sidebar.html'},r));await read();await new Promise(setImmediate);assert.equal(jobs['streams.js'],1);assert.ok(writes<=3,'one publication burst avoids seven full-cache writes');
 clock+=16000;await read();await new Promise(setImmediate);assert.equal(jobs['streams.js'],1,'missing listings do not repeat before TTL');
 holdTim=true;clock+=121000;await read();await new Promise(setImmediate);assert.equal(jobs['streams.js'],2);assert.equal(jobs['tim-streams.js'],2);
 clock+=121000;await read();await new Promise(setImmediate);assert.equal(jobs['streams.js'],3,'unrelated source refreshes while Tim Streams is pending');assert.equal(jobs['tim-streams.js'],2,'same provider stays single-flight');release();await new Promise(setImmediate);
});

test('NBA discovery is opt-in, works immediately after unhide and reuses healthy discovery across hide/unhide',async()=>{
 let listener,changed,clock=Date.now();const calls=[],store={matchdayPreferences:{hiddenSports:['basketball'],marketMode:'all',liveBackup:false}},m={id:'optional-nba',type:'basketball_game',title:'DEN Nuggets at DET Pistons',start_date:new Date(clock-1800000).toISOString(),details:{league:'NBA',main_game_event_ticker:'KXNBAGAME-OPTIONAL'}};
 const c=vm.createContext({URL,URLSearchParams,AbortSignal,console,setTimeout,Date:class extends Date{static now(){return clock;}},fetch:async url=>{const u=new URL(url);calls.push(u);let data;
 if(u.pathname.endsWith('/milestones'))data={milestones:u.searchParams.get('type')===m.type?[m]:[],cursor:''};else if(u.pathname.endsWith('/live_data/batch'))data={live_datas:u.searchParams.getAll('milestone_ids').includes(m.id)?[{milestone_id:m.id,details:{status:'live',period:3,period_remaining_time:'6:00',home_points:70,away_points:65}}]:[]};else if(u.pathname.endsWith('/events'))data={events:(u.searchParams.get('tickers')||'').split(',').filter(Boolean).map(event_ticker=>({event_ticker,markets:[{status:'active'}]})),cursor:''};else if(u.pathname.endsWith('/multivariate_event_collections'))data={multivariate_contracts:[],cursor:''};else return {ok:false,status:503,headers:{get:()=>null}};return {ok:true,json:async()=>data};},chrome:{storage:{local:{get:async()=>structuredClone(store),set:async v=>Object.assign(store,structuredClone(v))},onChanged:{addListener:f=>changed=f}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,sendMessage:async()=>{},onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 c.importScripts=(...names)=>names.forEach(n=>vm.runInContext(source(n),c));vm.runInContext(source('background.js'),c);const read=()=>new Promise(r=>listener({type:'matchday:scores',force:true},{id:'test',url:'chrome-extension://test/sidebar.html'},r)),count=()=>calls.filter(u=>u.searchParams.get('type')===m.type).length;
 assert.equal((await read()).games.length,0);assert.equal(count(),0);
 store.matchdayPreferences.hiddenSports=[];clock+=1000;changed({matchdayPreferences:{newValue:store.matchdayPreferences}},'local');let result=await read();assert.equal(result.ok,true);assert.equal(result.games[0].sport,'basketball');assert.equal(result.games[0].remaining,1080);assert.equal(count(),1);
 store.matchdayPreferences.hiddenSports=['basketball'];clock+=1000;changed({matchdayPreferences:{newValue:store.matchdayPreferences}},'local');assert.equal((await read()).games.length,0);
 store.matchdayPreferences.hiddenSports=[];clock+=1000;changed({matchdayPreferences:{newValue:store.matchdayPreferences}},'local');assert.equal((await read()).games.length,1);assert.equal(count(),1);
});

test('blue observations accept only the actual sidebar owner and call the research recorder without feed requests',async()=>{
 let listener,calls=0;const c=vm.createContext({URL,URLSearchParams,AbortSignal,Date,console,setTimeout,fetch:()=>assert.fail('blue recording must not fetch'),chrome:{storage:{local:{get:async()=>({}),set:async()=>{}},onChanged:{addListener(){}}},action:{},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:f=>listener=f}}}});
 c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);if(n==='fifteen-history.js')c.MatchdayFifteenHistory={create:()=>({recordBlue:async rows=>{calls++;assert.equal(rows[0].stage,'first');return ['committed'];}})};});vm.runInContext(source('background.js'),c);const message={type:'matchday:blue-observations',rows:[{stage:'first'}]};
 for(const sender of [{id:'other',url:'chrome-extension://test/sidebar.html'},{id:'test',url:'https://kalshi.com/'},{id:'test',url:'chrome-extension://test/sidebar.html?fake'},{id:'test',url:'chrome-extension://test/sidebar.html',tab:{id:1}}])assert.equal(listener(message,sender,()=>assert.fail('foreign caller accepted')),undefined);
 const result=await new Promise(r=>listener(message,{id:'test',url:'chrome-extension://test/sidebar.html'},r));assert.equal(result.ok,true);assert.deepEqual([...result.recorded],['committed']);assert.equal(calls,1);
});
