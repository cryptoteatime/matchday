import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=name=>fs.readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
function harness(){
 let clock=Date.parse('2026-12-08T23:30:00Z'),home=1,fail=false,hold=false,release,listener,created=false,blueReads=0,batches=0;
 const store={matchdayPreferences:{marketMode:'all',liveBackup:false},matchdayForecastSettings:{schema:1},matchdayDataKeys:{kept:true},matchdayPortfolioCooldown:clock-1},sent=[],requests=[];
 const m={id:'headless-hockey',type:'hockey_match',title:'Winnipeg at Boston',start_date:new Date(clock-3600000).toISOString(),details:{league:'NHL',main_game_event_ticker:'KXNHLGAME-HEADLESS'}};
 function start(){
  const c=vm.createContext({URL,URLSearchParams,AbortSignal,console,setTimeout,clearTimeout,Date:class extends Date{static now(){return clock;}},fetch:async url=>{
   const u=new URL(url);requests.push(u);assert.equal(u.origin,'https://api.elections.kalshi.com');let data;
   if(u.pathname.endsWith('/milestones'))data={milestones:u.searchParams.get('type')===m.type?[m]:[],cursor:''};
   else if(u.pathname.endsWith('/events'))data={events:[{event_ticker:'KXNHLGAME-HEADLESS',markets:[{status:'active'}]}],cursor:''};
   else if(u.pathname.endsWith('/multivariate_event_collections'))data={multivariate_contracts:[],cursor:''};
   else if(u.pathname.endsWith('/live_data/batch')){batches++;if(hold)await new Promise(r=>release=r);if(fail)return {ok:false,status:503};data={live_datas:[{milestone_id:m.id,details:{status:'live',period:2,period_remaining_time:'5:00',home_points:home,away_points:1}}]};}
   else assert.fail('unexpected provider or order endpoint: '+u.pathname);
   return {ok:true,json:async()=>data};
  },chrome:{storage:{local:{get:async()=>structuredClone(store),set:async value=>Object.assign(store,structuredClone(value))},onChanged:{addListener(){}}},action:{setBadgeBackgroundColor:async()=>{},setBadgeText:async()=>{},setTitle:async()=>{}},offscreen:{createDocument:async()=>{created=true;}},alarms:{create(){},onAlarm:{addListener(){}}},sidePanel:{setPanelBehavior:async()=>{}},runtime:{id:'test',getURL:n=>'chrome-extension://test/'+n,getContexts:async()=>created?[{contextType:'OFFSCREEN_DOCUMENT'}]:[],sendMessage:async message=>sent.push(structuredClone(message)),onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener:fn=>listener=fn}}}});
  const noops={'forecast.js':'MatchdayForecast','streams.js':'MatchdayStreams','polymarket-streams.js':'MatchdayPolymarketStreams','tim-streams.js':'MatchdayTimStreams','livetv.js':'MatchdayLiveTV','atp-streams.js':'MatchdayATPStreams','watch-catalog.js':'MatchdayWatchCatalog'};
  c.importScripts=(...names)=>names.forEach(n=>{vm.runInContext(source(n),c);
   if(noops[n]){const api=c[noops[n]];c[noops[n]]={...api,create:options=>({...api.create(options),enrich:async()=>{}})};}
   if(n==='fifteen.js')c.MatchdayFifteen={...c.MatchdayFifteen,create:()=>({read:async()=>{blueReads++;return {rows:[]};},researchBoard:b=>b,result:async()=>null})};
   if(n==='fifteen-stream.js')c.MatchdayFifteenStream={create:()=>({watch:async()=>{}})};
   if(n==='portfolio.js')c.MatchdayPortfolio={create:()=>({ready:Promise.resolve(),sync:async()=>({ok:false}),status:()=>({configured:false})})};
   if(n==='hockey-feed.js')c.MatchdayHockeyFeed={create:()=>({get:async()=>({ok:true,at:clock,homeScore:home,awayScore:1,shots:{home:18,away:12}})})};
  });
  vm.runInContext(source('background.js'),c);return c;
 }
 const sender={id:'test',url:'chrome-extension://test/monitor.html'},tick=()=>new Promise(r=>listener({type:'matchday:monitor-tick'},sender,r));
 const drain=async c=>{await new Promise(setImmediate);await vm.runInContext('sportsFlight',c);await new Promise(setImmediate);};
 return {start,tick,drain,store,sent,requests,raw:()=>listener,get clock(){return clock;},set clock(v){clock=v;},set home(v){home=v;},set fail(v){fail=v;},set hold(v){hold=v;},get release(){return release;},get blueReads(){return blueReads;},get batches(){return batches;}};
}

test('offscreen startup populates and updates hockey without any sidebar, shares visible reads and resumes after reload',async()=>{
 const h=harness();let c=h.start();
 assert.equal(h.raw()({type:'matchday:monitor-tick'},{id:'test',url:'https://kalshi.com'},()=>assert.fail()),undefined);
 await new Promise(setImmediate);assert.equal(h.batches,0);
 await h.tick();await h.drain(c);assert.equal(h.batches,1);
 const boards=()=>h.sent.filter(m=>m.type==='matchday:scores-updated');
 assert.equal(boards().at(-1).games[0].score,'1 – 1');assert.equal(boards().at(-1).fetchedAt,h.clock);
 assert.ok(h.sent.some(m=>m.type==='matchday:enrichment'&&m.patches.some(p=>p.values.hockeyLive?.shots.home===18)));
 const count=h.requests.length,result=await new Promise(r=>h.raw()({type:'matchday:scores'},{id:'test',url:'chrome-extension://test/sidebar.html'},r));
 assert.equal(result.games[0].score,'1 – 1');assert.equal(h.requests.length,count,'opening consumes the already-warm board');
 h.clock+=5000;await h.tick();h.clock+=5000;await h.tick();assert.equal(h.batches,1);
 h.clock+=5000;h.home=2;await h.tick();await h.drain(c);assert.equal(h.batches,2);assert.equal(boards().at(-1).games[0].score,'1 – 2');
 const original=h.store.matchdayScoreRecovery.fetchedAt;h.clock+=15000;c=h.start();await h.tick();await h.drain(c);
 assert.equal(boards().at(-1).games[0].score,'1 – 2');assert.ok(h.store.matchdayScoreRecovery.fetchedAt>original);
 assert.deepEqual(h.store.matchdayForecastSettings,{schema:1});assert.deepEqual(h.store.matchdayDataKeys,{kept:true});
 assert.ok(h.requests.every(u=>!u.pathname.includes('/orders')));
});

test('slow or failed sports loads never block five-second blue checks or repeatedly retry and re-age a saved score',async()=>{
 const h=harness(),c=h.start();h.hold=true;
 await h.tick();await new Promise(setImmediate);assert.equal(h.batches,1);assert.equal(h.blueReads,1);assert.equal(typeof h.release,'function');
 h.clock+=5000;await h.tick();assert.equal(h.blueReads,2);assert.equal(h.batches,1);
 h.hold=false;h.release();await h.drain(c);const original=h.store.matchdayScoreRecovery.fetchedAt;
 h.clock+=15000;h.fail=true;await h.tick();await h.drain(c);assert.equal(h.batches,2);assert.equal(h.store.matchdayScoreRecovery.fetchedAt,original);
 h.clock+=5000;await h.tick();assert.equal(h.batches,2,'failed sports attempts remain throttled');assert.equal(h.blueReads,4);
 h.clock+=10000;h.fail=false;h.home=3;await h.tick();await h.drain(c);assert.equal(h.batches,3);
 assert.equal(h.sent.filter(m=>m.type==='matchday:scores-updated').at(-1).games[0].score,'1 – 3');
});
