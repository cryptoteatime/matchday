// Offline audit only: no browser connection, network, production storage or orders.
import {readFileSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
import {IDBFactory} from 'fake-indexeddb';

const [exportPath,outputPath]=process.argv.slice(2);
if(!exportPath||!outputPath)throw Error('Usage: node --expose-gc scripts/audit-performance.js PRIVATE_EXPORT.json AGGREGATE_REPORT.json');
const source=n=>readFileSync(new URL('../extension/'+n,import.meta.url),'utf8');
const round=n=>Math.round(n*100)/100;
const stats=a=>{const s=[...a].sort((x,y)=>x-y);return {samples:s.length,medianMs:round(s[Math.floor(s.length/2)]),p95Ms:round(s[Math.min(s.length-1,Math.ceil(s.length*.95)-1)]),maxMs:round(s.at(-1))};};
const timed=(fn,n=20)=>{const times=[];for(let i=0;i<n;i++){const start=performance.now();fn();times.push(performance.now()-start);}return stats(times);};
const settle=async()=>{for(let i=0;i<4;i++)await new Promise(setImmediate);};
const result={schema:1,at:new Date().toISOString(),version:JSON.parse(source('manifest.json')).version,runtime:process.version,method:'Offline Node/JSDOM/fake-indexeddb measurements; not browser paint, native IndexedDB or live-network latency.',productionChanged:false,networkRequests:0,sourceSha256:Object.fromEntries(['sidebar.js','background.js','fifteen-wire.js','fifteen.js','fifteen-indicators.js','fifteen-view.js','fifteen-history.js','filter.js'].map(n=>[n,createHash('sha256').update(source(n)).digest('hex')]))};

// The same production scripts used by the actual sidebar, with synthetic inputs.
{
 const dom=new JSDOM(source('sidebar.html'),{url:'chrome-extension://audit/sidebar.html',runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window;
 let clock=Date.parse('2026-11-30T15:05:00Z'),step=0,board,wirePublisher;const initial=clock,listeners=[],intervals=[],messages={},writes={},metrics={},wireBytes=[];
 const points=(end,i,n=1801)=>Array.from({length:n},(_,j)=>[end-(n-1-j)*1000,100+i+Math.sin(((end-initial)/1000-(n-1-j))/25)*.3+Math.sin(((end-initial)/1000-(n-1-j))/7)*.1]);
 const base=Array.from({length:28},(_,i)=>{const m={id:`KXASSET${i}15M-R-00`,event:`KXASSET${i}15M-R`,series:`KXASSET${i}15M`,title:'Asset '+i,asset:'ASSET'+i,open:initial-600000,close:initial+300000,strike:100+i,comparison:'greater_or_equal',method:i<9?'average60':'close',digits:2,quoteAt:clock,yesAsk:.7,noAsk:.31,url:'https://kalshi.com/markets/audit'};return {market:m,chart:{event:m.event,method:m.method,source:i<9?'Kalshi live CF average':'Kalshi asset chart',receivedAt:clock,points:points(clock,i),historyPoints:points(clock,i,240).map((p,j)=>[clock-(239-j)*15000,p[1]]),historyWindow:3600000}};});
 const historyContext=vm.createContext({});vm.runInContext(source('fifteen.js'),historyContext);
 const next=()=>({ok:true,streaming:true,checkedAt:clock,rows:base.map((r,i)=>{if(i<9||step%5===0){const recent=points(clock,i),history=[...new Map([...r.chart.historyPoints,...recent].map(p=>[p[0],p])).values()].filter(p=>p[0]>=clock-3600000).sort((a,b)=>a[0]-b[0]);r.chart={...r.chart,receivedAt:clock,points:recent,...historyContext.MatchdayFifteen.displayHistory(history,240,[])};}return {market:{...r.market,quoteAt:clock,yesAsk:.7+(step%2)*.01},chart:r.chart};})});board=next();
 w.Date.now=()=>clock;w.setInterval=(fn,ms)=>{intervals.push({fn,ms});return intervals.length;};w.clearInterval=()=>{};w.requestAnimationFrame=fn=>{queueMicrotask(fn);return 1;};
 w.chrome={storage:{local:{get:async()=>({matchdayFifteenFavorites:{schema:1,keys:[]}}),set:async value=>{for(const [k,v]of Object.entries(value)){const s=writes[k]||={count:0,jsonBytes:0};s.count++;s.jsonBytes+=Buffer.byteLength(JSON.stringify(v));}}},onChanged:{addListener(){}}},runtime:{id:'audit',onMessage:{addListener:fn=>listeners.push(fn)},sendMessage:async m=>{messages[m.type]=(messages[m.type]||0)+1;if(m.type==='matchday:fifteen'||m.type==='matchday:fifteen-quotes'){wirePublisher||=w.MatchdayFifteenWire?.publisher('benchmark');if(m.wire===1&&wirePublisher){const frame=wirePublisher.encode(board);wireBytes.push({kind:frame.kind,bytes:Buffer.byteLength(JSON.stringify(frame))});return {ok:true,frame};}return board;}return {ok:true,games:[],fetchedAt:clock};}},tabs:{create:async()=>{throw Error('No navigation allowed');}}};
 const wrap=(obj,key,label)=>{const fn=obj[key];return function(...args){const start=performance.now();try{return fn.apply(this,args);}finally{const v=metrics[label]||={calls:0,ms:0};v.calls++;v.ms+=performance.now()-start;}};};
 for(const script of w.document.querySelectorAll('script[src]')){
  if(script.getAttribute('src')==='sidebar.js'){
   const f=w.MatchdayFifteen,v=w.MatchdayFifteenView;
   w.MatchdayFifteen={...f,estimate:wrap(f,'estimate','estimate')};
   w.MatchdayFifteenView={...v,markup:wrap(v,'markup','markup'),readyCount:wrap(v,'readyCount','readyCount'),createState:()=>{const state=v.createState();return {...state,prepare:wrap(state,'prepare','prepare'),snapshot:wrap(state,'snapshot','snapshot')};}};
  }
  w.eval(source(script.getAttribute('src')));
 }
 await settle();w.document.querySelector('[data-view="fifteen"]').click();await settle();
 const pane=w.document.getElementById('games'),nodes=[...pane.querySelectorAll('article')],paths=nodes.map(n=>n.querySelector('svg path'));
 const payload=JSON.stringify(board);result.transport={rows:28,modelPointsPerChart:1801,displayPointsPerChart:240,fullBoardJsonBytes:Buffer.byteLength(payload),serialize:timed(()=>JSON.stringify(board)),parse:timed(()=>JSON.parse(payload))};
 const recordPhase=async(name,action)=>{for(const k of Object.keys(metrics))delete metrics[k];const times=[];for(let i=0;i<20;i++){const start=performance.now();await action(i);times.push(performance.now()-start);}result[name]={...stats(times),components:Object.fromEntries(Object.entries(metrics).map(([k,v])=>[k,{calls:v.calls,totalMs:round(v.ms)}]))};};
 await recordPhase('unchangedOneSecondTicks',async()=>{intervals.find(i=>i.ms===1000).fn();await settle();});
 pane.scrollTop=150;pane.dispatchEvent(new w.Event('scroll'));
 await recordPhase('streamPushAndTick',async()=>{clock+=1000;step++;board=next();const frame=wirePublisher.encode(board);wireBytes.push({kind:frame.kind,bytes:Buffer.byteLength(JSON.stringify(frame))});for(const fn of listeners)fn({type:'matchday:fifteen-wire',frame},{id:'audit'});intervals.find(i=>i.ms===1000).fn();await settle();});
 result.transport.measuredFrames=wireBytes;result.transport.meanDeltaJsonBytes=Math.round(wireBytes.filter(f=>f.kind==='delta').reduce((n,f)=>n+f.bytes,0)/Math.max(1,wireBytes.filter(f=>f.kind==='delta').length));
 result.sidebar={cards:pane.querySelectorAll('article').length,allCardNodesRetained:nodes.every(n=>n.isConnected),allChartPathsRetained:paths.every(p=>p.isConnected),scrollTop:pane.scrollTop,settingsAndProviderRequests:messages['matchday:feed-checks']||0,messages,writes};
 const c=vm.createContext({});vm.runInContext(source('fifteen.js'),c);vm.runInContext(source('fifteen-indicators.js'),c);vm.runInContext(source('fifteen-view.js'),c);const state=c.MatchdayFifteenView.createState(),prepared=state.prepare(board,clock);state.prepare(board,clock);
 const saved=JSON.stringify(state.snapshot(clock));
 result.fifteenFunctions={warmPrepare:timed(()=>state.prepare(board,clock)),warmMarkup:timed(()=>c.MatchdayFifteenView.markup(prepared,clock)),snapshot:timed(()=>state.snapshot(clock)),snapshotJsonBytes:Buffer.byteLength(saved),snapshotUtf16BudgetBytes:saved.length*2,snapshotFitsCurrent500000Budget:saved.length*2<=500000};
 result.fifteenFunctions.snapshotBudgetByCards=[8,16,20,24,28].map(count=>{const s=c.MatchdayFifteenView.createState();s.prepare({...board,rows:board.rows.slice(0,count)},clock);const bytes=JSON.stringify(s.snapshot(clock)).length*2;return {cards:count,utf16BudgetBytes:bytes,saved:bytes<=500000};});
 result.transport.chartCacheUtf16Bytes=board.rows.reduce((n,r)=>n+JSON.stringify({at:clock,data:r.chart}).length*2,0);
 // Size estimate for a future append-only wire protocol. Not deployed or correctness-tested.
 result.transport.hypotheticalNineChartTailJsonBytes=Buffer.byteLength(JSON.stringify({checkedAt:clock,quotes:board.rows.map(r=>r.market),chartTails:board.rows.slice(0,9).map(r=>({event:r.market.event,receivedAt:r.chart.receivedAt,points:r.chart.points.slice(-1)}))}));
 dom.window.close();
}
globalThis.gc?.();

// Measure the content script's full scan after one local text change.
result.filter=[];
for(const count of [100,500]){
 const html=Array.from({length:count},(_,i)=>`<article data-testid="market-tile"><a href="/markets/${i%5?'kxnflgame':'kxnbagame'}/test">${i%5?'NFL game':'NBA Celtics'}</a><span class="price">50¢</span><button>Buy</button></article>`).join('');
 const dom=new JSDOM('<main>'+html+'</main>',{url:'https://kalshi.com/category/sports/all-sports',runScripts:'outside-only'}),w=dom.window,timers=[];w.setInterval=()=>1;w.setTimeout=fn=>{timers.push(fn);return timers.length;};
 for(const n of ['settings.js','basketball-series.js','sport-series.js','rules.js','visibility.js','filter.js'])w.eval(source(n));
 await settle();while(timers.length)timers.shift()();
 const samples=[];for(let i=0;i<8;i++){w.document.querySelector('.price').textContent=i+'¢';await settle();const fn=timers.shift();if(!fn)throw Error('Filter mutation did not schedule a scan');const start=performance.now();fn();samples.push(performance.now()-start);}
 result.filter.push({cards:count,totalElements:w.document.querySelectorAll('*').length,hidden:w.document.querySelectorAll('[data-matchday-hidden]').length,...stats(samples)});dom.window.close();
}
globalThis.gc?.();

// Read the existing private export without copying its contents into the report.
{
 const start=performance.now();let text=readFileSync(exportPath,'utf8');const readMs=performance.now()-start,parseAt=performance.now(),data=JSON.parse(text),parseMs=performance.now()-parseAt;
 if(data.kind!=='matchday-fifteen-paper'||!Array.isArray(data.records))throw Error('Expected an existing 15m paper-history export');
 result.archive={exportBytes:Buffer.byteLength(text),readMs:round(readMs),parseMs:round(parseMs),records:data.records.length,settled:data.records.filter(r=>r.outcome).length,pending:data.records.filter(r=>!r.outcome).length,due:data.records.filter(r=>!r.outcome&&r.nextResultAt<=data.exportedAt).length};text=null;
 const bytesAt=performance.now();let compactBytes=0;for(const r of data.records)compactBytes+=Buffer.byteLength(JSON.stringify(r));result.archive.compactRecordsJsonBytes=compactBytes;result.archive.serializeRecordsMs=round(performance.now()-bytesAt);
 if(data.summary?.feed){const f=data.summary.feed;result.archivedFeedStatus={capturedAt:new Date(data.exportedAt).toISOString(),requestsLastMinute:f.requestsLastMinute,cooldownActive:f.cooldownUntil>data.exportedAt,retrying:f.retrying,stream:Object.fromEntries(['connected','quotes','crypto','retryAt','quoteUpdates','cryptoUpdates','lastAt','lastCryptoFrameAt'].map(k=>[k,f.stream?.[k]]))};}
 const count=300,subset=data.records.filter((_,i)=>i%Math.ceil(data.records.length/count)===0).slice(0,count),c=vm.createContext({});vm.runInContext(source('fifteen-history.js'),c);const idb=new IDBFactory(),store=c.MatchdayFifteenHistory.archive(idb);await store.update(subset.map(r=>r.id),()=>subset);
 const times=[];for(let i=0;i<3;i++){globalThis.gc?.();const t=performance.now();await store.records();times.push(performance.now()-t);}result.archive.fakeIndexedDBFullReads={records:subset.length,jsonBytes:subset.reduce((n,r)=>n+Buffer.byteLength(JSON.stringify(r)),0),...stats(times)};
 const db=await new Promise((resolve,reject)=>{const r=idb.open('matchday-fifteen-research-v1');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 const knownKeys=subset.slice(0,4).map(r=>r.id),reads=[];for(let i=0;i<5;i++){const t=performance.now(),tx=db.transaction('rounds');await Promise.all(knownKeys.map(id=>new Promise((resolve,reject)=>{const q=tx.objectStore('rounds').get(id);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);})));reads.push(performance.now()-t);}result.archive.fakeIndexedDBFourKnownKeyReads={records:knownKeys.length,selectionCostExcluded:true,...stats(reads)};const dueTimes=[];for(let i=0;i<10;i++){const at=performance.now();const due=await store.due(data.exportedAt,50);if(due.length>50)throw Error('Unbounded due read');dueTimes.push(performance.now()-at);}result.archive.indexedDueReads={limit:50,returned:(await store.due(data.exportedAt,50)).length,...stats(dueTimes)};db.close();await store.close();
}
writeFileSync(outputPath,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({report:outputPath,version:result.version,productionChanged:false,networkRequests:0}));
