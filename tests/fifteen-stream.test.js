import {test} from 'node:test';
import {withSettlementRaw} from './helpers/settlement-raw.js';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
function context(){const c=vm.createContext({URL,URLSearchParams,AbortSignal,Date,setTimeout,clearTimeout});for(const f of ['fifteen.js','fifteen-stream.js','fifteen-indicators.js','fifteen-view.js'])vm.runInContext(source(f),c);return c;}
const at=Date.parse('2026-11-28T04:14:00Z');
function native(){return {ticker:'KXBTC15M-26NOV272315-15',event_ticker:'KXBTC15M-26NOV272315',market_type:'binary',status:'active',open_time:new Date(at-840000).toISOString(),close_time:new Date(at+60000).toISOString(),floor_strike:100,strike_type:'greater_or_equal',custom_strike:{round_digits:'2'},rules_primary:'CF Benchmarks simple average of sixty seconds of 60 RTI prices',yes_ask_dollars:'.94',no_ask_dollars:'.07',title:'BTC'};}
const cf=t=>({type:'cfbenchmarks_value',msg:{index_id:'BRTI',data:JSON.stringify({type:'value',id:'BRTI',time:t,value:'104'}),avg_60s_data:{value:'102.1',window_size:60,window_start_ts_ms:t-60000,window_end_ts_exclusive:t}}});
const quote=t=>({type:'ticker',msg:{market_ticker:native().ticker,ts_ms:t,yes_bid_dollars:'.92',yes_ask_dollars:'.93',yes_bid_size_fp:'100',yes_ask_size_fp:'50'}});
test('one scoped read-only socket, filtered subscriptions, rollover updates, cleanup and durable reconnect backoff',async()=>{
 const c=context(),sockets=[],rules=[],timers=new Map(),store={},messages=[];let clock=at,serial=0;
 class Socket{constructor(url){this.url=url;this.readyState=0;this.sent=[];sockets.push(this);}send(v){this.sent.push(JSON.parse(v));}close(){this.readyState=3;}open(){this.readyState=1;this.onopen();}message(v){this.onmessage({data:JSON.stringify(v)});}}
 const options={auth:async()=>({'KALSHI-ACCESS-KEY':'test-id','KALSHI-ACCESS-TIMESTAMP':String(clock),'KALSHI-ACCESS-SIGNATURE':'test-signature'}),rules:{updateSessionRules:async r=>rules.push(r)},extensionId:'test',Socket,now:()=>clock,schedule:(fn,ms)=>{timers.set(++serial,{fn,at:clock+ms});return serial;},cancel:id=>timers.delete(id),storage:{get:async()=>store,set:async d=>Object.assign(store,structuredClone(d))},onData:m=>messages.push(m)};
 const stream=c.MatchdayFifteenStream.create(options),m=c.MatchdayFifteen.market(native(),clock);await stream.watch([{market:m}]);assert.equal(sockets.length,1);const rule=rules.find(r=>r.addRules)?.addRules[0];assert.deepEqual([...rule.condition.initiatorDomains],['test']);assert.deepEqual([...rule.condition.resourceTypes],['websocket']);assert.ok(new RegExp(rule.condition.regexFilter).test(sockets[0].url));for(const url of ['wss://example.com/trade-api/ws/v2','wss://external-api-ws.kalshi.com/trade-api/ws/v2?x=1','https://external-api-ws.kalshi.com/trade-api/ws/v2'])assert.equal(new RegExp(rule.condition.regexFilter).test(url),false);
 const ws=sockets[0];ws.open();assert.equal(ws.sent.length,2);assert.deepEqual(ws.sent.map(r=>r.params.channels[0]),['ticker','cfbenchmarks_value']);assert.deepEqual([...ws.sent[0].params.market_tickers],[m.id]);assert.ok(ws.sent.every(r=>!JSON.stringify(r).includes('pyth_value')));
 ws.message({type:'subscribed',msg:{channel:'ticker',sid:1}});ws.message({type:'subscribed',msg:{channel:'cfbenchmarks_value',sid:2}});assert.equal(ws.sent.length,2);assert.equal(stream.status().quotes,true);ws.message(quote(clock));assert.equal(messages.length,1);
 await stream.watch([{market:m}]);assert.equal(sockets.length,1);assert.equal(ws.sent.length,2);
 await stream.watch([{market:{...m,id:'KXBTC15M-NEXT-00'}}]);assert.equal(ws.sent.length,4);assert.equal(ws.sent[2].cmd,'update_subscription');assert.deepEqual(ws.sent.slice(2).map(r=>r.params.action),['add_markets','delete_markets']);
 ws.onclose();await new Promise(setImmediate);assert.equal(stream.status().connected,false);assert.equal(store.matchdayFifteenStreamLimits.retryAt,clock+5000);await stream.watch([{market:m}]);assert.equal(sockets.length,1);
 const restarted=c.MatchdayFifteenStream.create(options);await restarted.watch([{market:m}]);assert.equal(sockets.length,1);clock+=5000;await restarted.watch([{market:m}]);assert.equal(sockets.length,2);stream.stop();restarted.stop();assert.equal(timers.size,0);assert.ok(rules.at(-1).removeRuleIds.includes(15001));
});
test('streamed quotes and exact 60-second crypto averages update the board, save REST work, and never re-age bad data',async()=>{
 const c=context(),f=c.MatchdayFifteen,store={},calls=[];let clock=at;
 const m=f.market(native(),at),points=Array.from({length:1801},(_,i)=>({t:at-(1800-i)*1000,v:102+.1*Math.sin(i/25)}));
 const feed=f.create({now:()=>clock,storage:{get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},fetch:async url=>{calls.push(url);return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/live_data/')?{live_data:{type:'crypto',details:{event_ticker:m.event,coin:'BTC',maturity_ts_ms:m.close,timeseries:points}}}:{markets:[native()],cursor:''}};}});
 await feed.read();assert.equal(calls.length,2);feed.setStreaming(true);clock+=1000;assert.equal(feed.ingest(quote(clock)),true);assert.equal(feed.ingest(cf(clock)),true);let board=feed.snapshot();assert.equal(board.rows[0].market.yesAsk,.93);assert.ok(Math.abs(board.rows[0].market.noAsk-.08)<1e-9);assert.equal(board.rows[0].chart.source,'Kalshi live CF average');assert.equal(board.rows[0].chart.points.at(-1)[0],clock);assert.equal(board.rows[0].chart.points.at(-1)[1],102.1);const received=board.rows[0].chart.receivedAt;
 assert.equal(feed.ingest(cf(clock-1)),false);assert.equal(feed.ingest({...cf(clock+1),msg:{...cf(clock+1).msg,index_id:'OTHER'}}),false);const short=cf(clock+1);short.msg.avg_60s_data.window_size=1;assert.equal(feed.ingest(short),false);const future=quote(clock+1001);assert.equal(feed.ingest(future),false);const other=quote(clock+1);other.msg.market_ticker='KXOTHER15M-ROUND-00';assert.equal(feed.ingest(other),false);assert.equal(feed.snapshot().rows[0].chart.receivedAt,received);
 clock+=5000;assert.equal(feed.ingest(quote(clock)),true);assert.equal(feed.ingest(cf(clock)),true);await feed.read();assert.equal(calls.length,2,'fresh stream avoids redundant market and chart REST reads');
 clock+=13000;await feed.read();assert.ok(calls.some(u=>u.includes('?tickers=')),'quiet/stale quotes get REST repair');assert.equal(f.estimate(feed.snapshot().rows[0].market,feed.snapshot().rows[0].chart,clock).ok,false,'old chart cannot claim fresh readiness');
});
test('badge counts only confirmed fresh blue cards, excluding purple, wrong direction, expiry and stale data',()=>{
 const c=context(),f=c.MatchdayFifteen,v=c.MatchdayFifteenView,m=f.market(native(),at),chart=t=>withSettlementRaw({event:m.event,method:'average60',receivedAt:t,points:Array.from({length:1801},(_,i)=>[t-(1800-i)*1000,102+.1*Math.sin(i/25)])}),state=v.createState();
 let b=state.prepare({rows:[{market:m,chart:chart(at)}]},at);assert.equal(v.readyCount(b,at),0);b=state.prepare({rows:[{market:{...m,quoteAt:at+5000},chart:chart(at+5000)}]},at+5000);assert.equal(v.readyCount(b,at+5000),1);assert.match(v.markup(b,at+5000),/tracking supported\"/);
 assert.equal(v.readyCount(b,at+20000),0);assert.equal(v.readyCount(b,m.close),0);assert.equal(v.readyCount({...b,rows:b.rows.map(r=>({...r,trackedSide:'no'}))},at+5000),0);
 const purple={...b,rows:b.rows.map(r=>({...r,market:{...r.market,close:at+300000,strike:101.5,yesAsk:.7},blueReady:false}))};assert.equal(v.readyCount(purple,at+5000),0);
});

test('manifest explicitly grants the secure socket host so browser handshake headers can be applied',()=>{
 const m=JSON.parse(source('manifest.json'));assert.ok(m.permissions.includes('declarativeNetRequestWithHostAccess'));assert.ok(m.host_permissions.includes('wss://external-api-ws.kalshi.com/*'));assert.ok(!m.host_permissions.includes('<all_urls>'));assert.ok(!m.permissions.includes('webRequestBlocking'));
});

test('stopping during credential signing cannot open a socket after disconnect or create a lingering header rule',async()=>{
 const c=context();let release,opened=0;const timers=new Map();let id=0;const rules=[];class Socket{constructor(){opened++;}}
 const stream=c.MatchdayFifteenStream.create({auth:()=>new Promise(r=>release=r),rules:{updateSessionRules:async r=>rules.push(r)},extensionId:'test',storage:{get:async()=>({}),set:async()=>{}},Socket,now:()=>at,schedule:f=>{timers.set(++id,f);return id;},cancel:id=>timers.delete(id),onData(){}});
 const flight=stream.watch([{market:c.MatchdayFifteen.market(native(),at)}]);await new Promise(setImmediate);stream.stop();release({'KALSHI-ACCESS-KEY':'test'});await flight;assert.equal(opened,0);assert.ok(rules.every(r=>!r.addRules));assert.equal(timers.size,0);
});

test('batched two-second quotes update independently of charts and reuse shared caches, source ages and rate-limit cooldowns',async()=>{
 const c=context(),f=c.MatchdayFifteen,store={},calls=[];let clock=at,limited=false;const m=f.market(native(),at);
 const feed=f.create({now:()=>clock,storage:{get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},fetch:async url=>{calls.push(url);if(limited)return {ok:false,status:429,headers:{get:k=>k==='Retry-After'?'60':null}};return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/live_data/')?{live_data:{type:'crypto',details:{event_ticker:m.event,coin:'BTC',maturity_ts_ms:m.close,timeseries:Array.from({length:1801},(_,i)=>({t:clock-(1800-i)*1000,v:102+.1*Math.sin(i/25)}))}}}:{markets:[{...native(),yes_ask_dollars:'.91'}],cursor:''}};}});
 assert.equal(await feed.refreshQuotes(),null);await feed.read();const chart=feed.snapshot().rows[0].chart;clock+=2000;let board=await feed.refreshQuotes();assert.equal(board.rows[0].market.yesAsk,.91);assert.equal(board.rows[0].market.quoteAt,clock);assert.equal(board.rows[0].chart,chart);assert.equal(board.rows[0].chart.receivedAt,at);const count=calls.length;await feed.refreshQuotes();assert.equal(calls.length,count);
 clock+=2000;await feed.refreshQuotes();assert.equal(calls.filter(u=>u.includes('/live_data/')).length,1);clock+=2000;await feed.read();assert.equal(calls.filter(u=>u.includes('min_close_ts')).length,1,'fresh batched quotes avoid duplicate discovery requests');
 clock+=2000;limited=true;await assert.rejects(feed.refreshQuotes(),/rate-limited/);const failedCount=calls.length;clock+=2000;await assert.rejects(feed.refreshQuotes(),/rate-limited/);assert.equal(calls.length,failedCount);assert.ok(store.matchdayFifteenLimits.cooldown>clock);
});

test('background-document socket bridge accepts only its owner, relays public feeds and refuses order commands',async()=>{
 const c=context();vm.runInContext(source('fifteen-bridge.js'),c);const event=()=>({listeners:[],addListener(f){this.listeners.push(f);},fire(m){for(const f of this.listeners)f(m);}});let accept,opened=0;const wire=[],sockets=[];
 const runtime={id:'test',getURL:n=>'chrome-extension://test/'+n,onConnect:{addListener:f=>accept=f}};
 const Proxy=c.MatchdayFifteenBridge.background({chrome:{runtime},ensure:async()=>{}});
 const foreign={name:'matchday:price-socket',sender:{id:'test',url:'https://kalshi.com'},onMessage:event(),onDisconnect:event()};accept(foreign);assert.equal(foreign.onMessage.listeners.length,0);
 const bg={name:'matchday:price-socket',sender:{id:'test',url:runtime.getURL('monitor.html')},onMessage:event(),onDisconnect:event()},doc={onMessage:event(),onDisconnect:event()};bg.postMessage=m=>{wire.push(m);doc.onMessage.fire(m);};doc.postMessage=m=>{wire.push(m);bg.onMessage.fire(m);};bg.disconnect=()=>bg.onDisconnect.fire();
 class WS{constructor(url){assert.equal(url,'wss://external-api-ws.kalshi.com/trade-api/ws/v2');this.readyState=0;this.sent=[];sockets.push(this);}send(m){this.sent.push(m);}close(){this.readyState=3;}}
 c.MatchdayFifteenBridge.document({chrome:{runtime:{connect:()=>{accept(bg);return doc;}}},Socket:WS,schedule(){}});
 const socket=new Proxy('wss://external-api-ws.kalshi.com/trade-api/ws/v2');socket.onopen=()=>opened++;let received;socket.onmessage=e=>received=e.data;await new Promise(setImmediate);assert.equal(sockets.length,1);const ws=sockets[0];ws.readyState=1;ws.onopen();assert.equal(opened,1);assert.equal(socket.readyState,1);
 socket.send(JSON.stringify({id:1,cmd:'subscribe',params:{channels:['ticker'],market_tickers:['KXBTC15M-ROUND-00']}}));assert.equal(ws.sent.length,1);socket.send(JSON.stringify({cmd:'create_order',params:{}}));socket.send(JSON.stringify({cmd:'subscribe',params:{channels:['fill']}}));assert.equal(ws.sent.length,1);
 ws.onmessage({data:'{"type":"ticker"}'});assert.equal(received,'{"type":"ticker"}');assert.doesNotMatch(JSON.stringify(wire),/KALSHI-ACCESS|PRIVATE KEY/);socket.close();assert.equal(ws.readyState,3);assert.equal(Proxy.status().active,false);
});

test('slightly future ticks wait for their original timestamp; incomplete averaging windows never enter the model',async()=>{
 const c=context(),f=c.MatchdayFifteen,store={};let clock=at;const m=f.market(native(),at);
 const feed=f.create({now:()=>clock,storage:{get:async()=>store,set:async d=>Object.assign(store,d)},fetch:async url=>({ok:true,headers:{get:()=>null},json:async()=>url.includes('/live_data/')?{live_data:{type:'crypto',details:{event_ticker:m.event,coin:'BTC',maturity_ts_ms:m.close,timeseries:Array.from({length:1801},(_,i)=>({t:at-(1800-i)*1000,v:102+.1*Math.sin(i/25)}))}}}:{markets:[native()],cursor:''}})});
 await feed.read();for(const size of [0,1,50,59,61,300]){const frame=cf(clock+500);frame.msg.avg_60s_data.window_size=size;assert.equal(feed.ingest(frame),false);}
 assert.equal(feed.ingest(cf(clock+1001)),false);assert.equal(feed.ingest(cf(clock+500)),true);assert.equal(feed.ingest(quote(clock+500)),true);
 let board=feed.snapshot();assert.equal(board.rows[0].chart.points.at(-1)[0],at);assert.equal(board.rows[0].market.quoteAt,at);assert.equal(board.rows[0].chart.source,'Kalshi asset chart');
 clock+=500;board=feed.snapshot();assert.equal(board.rows[0].chart.points.at(-1)[0],at+500);assert.equal(board.rows[0].market.quoteAt,at+500);assert.equal(board.rows[0].chart.receivedAt,at);assert.equal(board.rows[0].chart.source,'Kalshi live CF average');assert.equal(f.estimate(board.rows[0].market,board.rows[0].chart,clock).ok,true);
 const next=quote(clock+500);next.msg.yes_ask_dollars='.92';assert.equal(feed.ingest(next),true);assert.equal(feed.snapshot().rows[0].market.yesAsk,.93);clock+=500;assert.equal(feed.snapshot().rows[0].market.yesAsk,.92);
});

test('recorder-only raw diagnostics preserve source times, isolate future ticks and never change the visible forecast or add requests',async()=>{
 const c=context(),f=c.MatchdayFifteen,store={};let clock=at,calls=0;const rawNative={...native(),open_time:new Date(at).toISOString(),close_time:new Date(at+900000).toISOString()},m=f.market(rawNative,at);
 const feed=f.create({now:()=>clock,storage:{get:async()=>store,set:async d=>Object.assign(store,d)},fetch:async url=>{calls++;return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/live_data/')?{live_data:{type:'crypto',details:{event_ticker:m.event,coin:'BTC',maturity_ts_ms:m.close,timeseries:Array.from({length:1801},(_,i)=>({t:at-(1800-i)*1000,v:102+.1*Math.sin(i/25)}))}}}:{markets:[rawNative],cursor:''}};}});
 await feed.read();for(let i=0;i<=61;i++){clock=at+i*1000;assert.equal(feed.ingest(cf(clock)),true);}const board=feed.snapshot(),forecast=JSON.stringify(f.estimate(board.rows[0].market,board.rows[0].chart,clock)),requestCount=calls;
 const research=feed.researchBoard(board),raw=research.rows[0].rawIndex;assert.equal(raw.tail.length,61);assert.equal(raw.at,clock);assert.equal(raw.value,104);assert.equal(raw.volatility[0].count,60);assert.equal(raw.volatility[0].rms,0);assert.equal(board.rows[0].rawIndex,undefined);assert.equal(JSON.stringify(f.estimate(research.rows[0].market,research.rows[0].chart,clock)),forecast);assert.equal(calls,requestCount);
 const future=cf(clock+100);future.msg.data=JSON.stringify({type:'value',id:'BRTI',time:clock+100,value:'103'});assert.equal(feed.ingest(future),true);assert.equal(feed.researchBoard(feed.snapshot()).rows[0].rawIndex.at,clock);clock+=100;assert.equal(feed.researchBoard(feed.snapshot()).rows[0].rawIndex.at,clock);
 const wrong=cf(clock+1000);wrong.msg.index_id='ETHUSD_RTI';assert.equal(feed.ingest(wrong),false);clock+=13000;assert.equal(feed.researchBoard(feed.snapshot()).rows[0].rawIndex,undefined);
});

test('stream warmup gaps refill once from cached REST history so live estimates and research resume without relaxed validation',async()=>{
 const c=context(),f=c.MatchdayFifteen,store={};let clock=at,chartReads=0;const rawNative={...native(),open_time:new Date(at).toISOString(),close_time:new Date(at+900000).toISOString()},m=f.market(rawNative,at);
 const feed=f.create({now:()=>clock,storage:{get:async()=>store,set:async d=>Object.assign(store,d)},fetch:async url=>({ok:true,headers:{get:()=>null},json:async()=>{if(url.includes('/live_data/')){chartReads++;return {live_data:{type:'crypto',details:{event_ticker:m.event,coin:'BTC',maturity_ts_ms:m.close,timeseries:Array.from({length:1801},(_,i)=>({t:clock-(1800-i)*1000,v:102+.1*Math.sin(i/25)}))}}};}return {markets:[rawNative],cursor:''};}})});
 await feed.read();assert.equal(chartReads,1);feed.setStreaming(true);clock+=65000;feed.ingest(cf(clock));const incomplete=feed.snapshot().rows[0];assert.match(f.estimate(incomplete.market,incomplete.chart,clock).reason,/history has gaps/);
 const repaired=await feed.read();assert.equal(chartReads,2);assert.equal(f.estimate(repaired.rows[0].market,repaired.rows[0].chart,clock).ok,true);assert.equal(feed.researchBoard(repaired).rows[0].rawIndex.value,104);
 clock+=1000;feed.ingest(cf(clock));const continuous=await feed.read();assert.equal(chartReads,2,'healthy stream history avoids another REST refill');assert.equal(f.estimate(continuous.rows[0].market,continuous.rows[0].chart,clock).ok,true);
});

test('contract activity arrives on the existing ticker stream and missing fields retain their original observation age',async()=>{
 const c=context(),f=c.MatchdayFifteen;let clock=at,calls=0;const raw={...native(),volume_fp:'100',volume_24h_fp:'90'},m=f.market(raw,at),storage={get:async()=>({}),set:async()=>{}};
 const feed=f.create({storage,now:()=>clock,fetch:async url=>{calls++;return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/live_data/')?{live_data:{type:'crypto',details:{event_ticker:m.event,coin:'BTC',maturity_ts_ms:m.close,timeseries:Array.from({length:1801},(_,i)=>({t:at-(1800-i)*1000,v:102+.1*Math.sin(i/25)}))}}}:{markets:[raw],cursor:''}};}});await feed.read();const count=calls;
 clock+=1000;const frame=quote(clock);frame.msg.volume_fp='200';frame.msg.open_interest_fp='50';assert.equal(feed.ingest(frame),true);let q=feed.snapshot().rows[0].market;assert.equal(q.volume,200);assert.equal(q.volumeAt,clock);assert.equal(q.volume24hAt,at);
 clock+=1000;assert.equal(feed.ingest(quote(clock)),true);q=feed.snapshot().rows[0].market;assert.equal(q.volume,200);assert.equal(q.volumeAt,clock-1000);assert.equal(q.openInterest,50);assert.equal(q.openInterestAt,clock-1000);assert.equal(calls,count);
});

test('visible keep-alives retain one socket and stalled subscriptions/crypto transport recover through durable backoff',async()=>{
 const c=context(),sockets=[],store={};let clock=at;const timers=new Map();let serial=0;
 class Socket{constructor(){this.readyState=0;this.sent=[];sockets.push(this);}send(v){this.sent.push(JSON.parse(v));}close(){this.readyState=3;}open(){this.readyState=1;this.onopen();}message(v){this.onmessage({data:JSON.stringify(v)});}}
 const stream=c.MatchdayFifteenStream.create({auth:async()=>({'KALSHI-ACCESS-KEY':'test'}),rules:{updateSessionRules:async()=>{}},extensionId:'test',Socket,now:()=>clock,storage:{get:async()=>store,set:async d=>Object.assign(store,structuredClone(d))},schedule:(fn,ms)=>{timers.set(++serial,{fn,at:clock+ms});return serial;},cancel:id=>timers.delete(id),onData:()=>true}),m={...c.MatchdayFifteen.market(native(),at),close:at+900000};
 await stream.watch([{market:m}]);const ws=sockets[0];ws.open();ws.message({type:'subscribed',msg:{channel:'ticker',sid:1}});ws.message({type:'subscribed',msg:{channel:'cfbenchmarks_value',sid:2}});
 for(let i=1;i<=7;i++){clock=at+i*10000;ws.message(cf(clock));await stream.watch([{market:m}]);assert.equal(stream.status().connected,true);assert.equal(sockets.length,1);}
 clock+=21000;await stream.watch([{market:m}]);assert.equal(ws.readyState,3);assert.equal(stream.status().connected,false);assert.match(stream.status().lastError,/stream stalled/);assert.equal(store.matchdayFifteenStreamLimits.retryAt,clock+5000);
 clock+=1000;await stream.watch([{market:m}]);assert.equal(sockets.length,1);clock+=4000;await stream.watch([{market:m}]);assert.equal(sockets.length,2);
 const next=sockets[1];next.open();clock+=21000;await stream.watch([{market:m}]);assert.match(stream.status().lastError,/subscription stalled/);assert.equal(store.matchdayFifteenStreamLimits.failures,2);
 stream.stop();assert.equal(timers.size,0);
});

test('quiet ticker-only feeds and partial crypto averaging windows do not cause reconnect churn',async()=>{
 const c=context(),sockets=[];let clock=at;class Socket{constructor(){this.readyState=0;sockets.push(this);}send(){}close(){this.readyState=3;}open(){this.readyState=1;this.onopen();}message(v){this.onmessage({data:JSON.stringify(v)});}}
 const make=()=>c.MatchdayFifteenStream.create({auth:async()=>({'KALSHI-ACCESS-KEY':'test'}),rules:{updateSessionRules:async()=>{}},extensionId:'test',Socket,now:()=>clock,storage:{get:async()=>({}),set:async()=>{}},schedule:()=>1,cancel(){},onData:()=>false}),m={...c.MatchdayFifteen.market(native(),at),close:at+900000};
 const stream=make();await stream.watch([{market:{...m,method:'close'}}]);const ws=sockets[0];ws.open();ws.message({type:'subscribed',msg:{channel:'ticker',sid:1}});clock+=120000;await stream.watch([{market:{...m,method:'close'}}]);assert.equal(sockets.length,1);assert.equal(stream.status().connected,true);stream.stop();
 const crypto=make();await crypto.watch([{market:m}]);const live=sockets[1];live.open();live.message({type:'subscribed',msg:{channel:'ticker',sid:1}});live.message({type:'subscribed',msg:{channel:'cfbenchmarks_value',sid:2}});
 for(let i=0;i<7;i++){clock+=10000;const partial=cf(clock);partial.msg.avg_60s_data.window_size=10;live.message(partial);await crypto.watch([{market:m}]);}
 assert.equal(sockets.length,2);assert.equal(crypto.status().cryptoUpdates,0);assert.equal(crypto.status().connected,true);crypto.stop();
});

test('one-hour native charts and live overlays preserve lead-in while model inputs and cache timestamps remain unchanged',async()=>{
 const c=context(),f=c.MatchdayFifteen,store={},calls=[];let clock=at;const raw={...native(),open_time:new Date(at).toISOString(),close_time:new Date(at+900000).toISOString()},m=f.market(raw,at),history=Array.from({length:3601},(_,i)=>[at-(3600-i)*1000,102+.1*Math.sin(i/25)]);
 const payload=p=>({live_data:{type:'crypto',details:{event_ticker:m.event,coin:'BTC',maturity_ts_ms:m.close,timeseries:p.map(([t,v])=>({t,v}))}}}),hour=f.chart(m,payload(history),at),short=f.chart(m,payload(history.slice(-1801)),at);
 assert.deepEqual(JSON.parse(JSON.stringify(hour.points)),JSON.parse(JSON.stringify(short.points)));assert.deepEqual(JSON.parse(JSON.stringify(f.estimate(m,hour,at))),JSON.parse(JSON.stringify(f.estimate(m,short,at))));assert.equal(hour.historyPoints[0][0],at-3600000);assert.ok(hour.historyPoints.length<=240);
 const feed=f.create({storage:{get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},now:()=>clock,fetch:async url=>{calls.push(url);return {ok:true,headers:{get:()=>null},json:async()=>url.includes('/live_data/')?payload(history):{markets:[raw],cursor:''}};}});await feed.read();assert.ok(calls.find(u=>u.includes('/live_data/')).endsWith('?range=1h'));feed.setStreaming(true);
 clock+=1000;feed.ingest(cf(clock));feed.ingest(quote(clock));const next=feed.snapshot().rows[0];assert.equal(next.chart.points.at(-1)[0],clock);assert.equal(next.chart.historyPoints.at(-1)[0],clock);assert.ok(next.chart.historyPoints[0][0]<m.open);assert.ok(next.chart.historyPoints.length<=240);const count=calls.length;await feed.read();assert.equal(calls.length,count);
 assert.equal(store.matchdayFifteenCache.entries['chart:'+m.event].at,at);assert.equal(store.matchdayFifteenCache.entries['chart:'+m.event].data.receivedAt,at);
});

test('a fresh stream cannot prevent a legacy cached chart from filling its missing hour history',async()=>{
 const c=context(),f=c.MatchdayFifteen;let clock=at,chartReads=0;const raw={...native(),open_time:new Date(at).toISOString(),close_time:new Date(at+900000).toISOString()},m=f.market(raw,at),payload=()=>({live_data:{type:'crypto',details:{event_ticker:m.event,coin:'BTC',maturity_ts_ms:m.close,timeseries:Array.from({length:3601},(_,i)=>({t:clock-(3600-i)*1000,v:102+.1*Math.sin(i/25)}))}}});
 const legacy=f.chart(m,payload(),at);delete legacy.historyWindow;delete legacy.historyPoints;delete legacy.historyGaps;const store={matchdayFifteenCache:{schema:1,entries:{['window:'+Math.floor(at/900000)+':']:{at,data:{markets:[m],cursor:''}},['chart:'+m.event]:{at,data:legacy}}}};
 const feed=f.create({now:()=>clock,storage:{get:async()=>structuredClone(store),set:async d=>Object.assign(store,structuredClone(d))},fetch:async url=>{assert.ok(url.includes('/live_data/'));chartReads++;return {ok:true,headers:{get:()=>null},json:async()=>payload()};}});
 await feed.read();assert.equal(chartReads,0);feed.setStreaming(true);clock+=1000;feed.ingest(cf(clock));feed.ingest(quote(clock));await feed.read();assert.equal(chartReads,0,'fresh existing resource retains its TTL');
 clock+=5000;feed.ingest(cf(clock));feed.ingest(quote(clock));const repaired=await feed.read();assert.equal(chartReads,1);assert.equal(repaired.rows[0].chart.historyWindow,3600000);assert.equal(repaired.rows[0].chart.historyPoints[0][0],clock-3600000);
});
