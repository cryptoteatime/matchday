import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';import {JSDOM} from 'jsdom';
const c=vm.createContext({URL});vm.runInContext(readFileSync(new URL('../src/tracking.js',import.meta.url),'utf8'),c);const {readPositions,confirmedFinished}=c.MatchdayTracking;
test('only explicit nonzero holdings on the selected Positions view are observed',()=>{
  const dom=new JSDOM('<main><button role="tab" aria-selected="true">Positions</button><table><thead><tr><th>Market↑</th><th>↑Contracts</th><th>Cost</th></tr></thead><tbody><tr><td><a href="/markets/kxnfltotal/kxnfltotal-TEST">No · Total</a></td><td>100</td><td>$88</td></tr><tr><td><a href="/markets/kxnhltotal/kxnhltotal-EMPTY">No</a></td><td>0</td><td>$0</td></tr></tbody></table></main>');
  assert.deepEqual(Array.from(readPositions(dom.window.document,'https://kalshi.com/portfolio')),['KXNFLTOTAL-TEST']);
  dom.window.document.querySelector('[role="tab"]').textContent='History';assert.equal(readPositions(dom.window.document,'https://kalshi.com/portfolio').length,0);dom.window.close();
});
test('visiting a market never proves entry, even when a generic positions badge is rendered',()=>{
 const dom=new JSDOM('<main><button>2 positions</button><button>Buy 100 contracts</button><input value="100"></main>');
 for(const path of ['kxnhltotal/name/kxnhltotal-FIRST','kxnflgame/name/kxnflgame-SECOND'])assert.deepEqual(Array.from(readPositions(dom.window.document,'https://kalshi.com/markets/'+path)),[]);
 dom.window.close();
});
test('cleanup needs an unambiguous finished live feed; missing, cancelled or contradictory feeds do not count',()=>{
  assert.equal(confirmedFinished({details:{status:'closed',widget_status:'finished',match_status:'ended'}}),true);
  assert.equal(confirmedFinished({details:{status:'live',widget_status:'finished'}}),false);
  assert.equal(confirmedFinished({details:{status:'cancelled',widget_status:'closed'}}),false);
  assert.equal(confirmedFinished(undefined),false);assert.equal(confirmedFinished({details:{status:'halftime'}}),false);
});
test('leftover owned-quantity and Sell controls on a market page cannot mark a different game',()=>{
 const dom=new JSDOM('<main><h1>First vs Second</h1><div><span>100 No</span><span>(88¢)</span><button data-testid="price-pill">Sell 89¢</button></div></main>');
 for(const path of ['kxslgreecetotal/point-total/kxslgreecetotal-FIRST','kxegyplgame/third-vs-fourth/kxegyplgame-SECOND'])assert.equal(readPositions(dom.window.document,'https://kalshi.com/markets/'+path).length,0);
 dom.window.close();
});
test('the observer ignores market visits and stale SPA holdings, then accepts confirmed portfolio rows',async t=>{
 const dom=new JSDOM('<main><button>1 position</button><span>100 No</span><button data-testid="price-pill">Sell 89¢</button></main>',{url:'https://kalshi.com/markets/kxnflgame/kxnflgame-FIRST',runScripts:'outside-only'});t.after(()=>dom.window.close());
 const w=dom.window,messages=[];let heartbeat;const schedule=w.setTimeout.bind(w);w.setTimeout=fn=>schedule(fn,0);w.setInterval=fn=>{heartbeat=fn;return 1;};
 w.chrome={runtime:{sendMessage:async message=>{messages.push(message);return {ok:true};}}};
 for(const file of ['tracking.js','position-watch.js'])w.eval(readFileSync(new URL('../src/'+file,import.meta.url),'utf8'));
 const tick=()=>new Promise(resolve=>setTimeout(resolve,20));await tick();assert.equal(messages.length,0);
 w.history.pushState({},'','/markets/kxslgreecetotal/kxslgreecetotal-SECOND');heartbeat();await tick();assert.equal(messages.length,0);
 w.document.querySelector('main').innerHTML='<h1>New game</h1><button>1 position</button><span>100 No</span><button data-testid="price-pill">Sell 89¢</button>';await tick();assert.equal(messages.length,0);
 w.history.pushState({},'','/portfolio');w.document.querySelector('main').outerHTML=portfolio([[['KXEGYPLTOTAL-THIRD',25]]]);await tick();assert.deepEqual(Array.from(messages.at(-1).eventTickers),['KXEGYPLTOTAL-THIRD']);assert.equal(messages.at(-1).evidence,'portfolio-contracts');
});
function portfolio(groups,{search='',account='0',top='0px',bottom='0px',indexStart=0}={}) {
  const body=groups.map((events,i)=>`<tbody data-index="${i+indexStart}"><tr><td colspan="100"><a href="/markets/kxtotal/${events[0]?.[0]||'KXTOTAL-EMPTY'}">Group</a></td></tr>${events.map(([ticker,qty])=>`<tr><td><a href="/markets/kxtotal/${ticker}">No · Total</a></td><td>${qty}</td></tr>`).join('')}</tbody>`).join('');
  return `<main><a href="/account/sub-accounts" aria-label="Sub-account ${account}">${account}</a><button role="tab" aria-selected="true">Positions</button><input aria-label="Search positions" value="${search}"><table><thead><tr><th>Market↑</th><th>↑Contracts</th></tr></thead><tbody aria-hidden="true"><tr><td colspan="2" style="height:${top}"></td></tr></tbody>${body}<tbody aria-hidden="true"><tr><td colspan="2" style="height:${bottom}"></td></tr></tbody></table>${groups.length?'':'<p>No positions</p>'}</main>`;
}
test('portfolio reconciliation requires primary account, an unfiltered Positions view and the entire virtualized range',()=>{
 const read=c.MatchdayTracking.readPositionSnapshot,url='https://kalshi.com/portfolio';
 const rows=[[['KXTOTAL-ONE',100]],[['KXTOTAL-TWO',25]]];
 for(const [options,complete] of [[{},true],[{search:'one'},false],[{account:'1'},false],[{top:'120px'},false],[{bottom:'900px'},false],[{indexStart:3},false]]){
   const d=new JSDOM(portfolio(rows,options));const r=read(d.window.document,url);assert.equal(r.complete,complete,JSON.stringify(options));d.window.close();
 }
 const d=new JSDOM(portfolio(rows));assert.deepEqual(Array.from(read(d.window.document,url).eventTickers),['KXTOTAL-ONE','KXTOTAL-TWO']);assert.equal(read(d.window.document,url+'?category=sports').complete,false);
 d.window.document.querySelector('main').setAttribute('aria-busy','true');assert.equal(read(d.window.document,url).complete,false);d.window.close();
});
test('empty portfolios can clear entries, but collapsed groups, malformed quantities and missing virtualizer boundaries cannot',()=>{
 const read=c.MatchdayTracking.readPositionSnapshot,url='https://kalshi.com/portfolio';
 const empty=new JSDOM(portfolio([]));assert.equal(read(empty.window.document,url).complete,true);assert.equal(read(empty.window.document,url).eventTickers.length,0);empty.window.close();
 for(const html of [portfolio([[['KXTOTAL-ONE','—']]]),portfolio([[]]),portfolio([[['KXTOTAL-ONE',1]]]).replaceAll('aria-hidden="true"','')]){
   const d=new JSDOM(html);assert.equal(read(d.window.document,url).complete,false);d.window.close();
 }
});
test('the observer waits for a stable complete portfolio, sends empty snapshots and does not clear from a search',async t=>{
 const dom=new JSDOM(portfolio([[['KXTOTAL-ONE',100]]]),{url:'https://kalshi.com/portfolio',runScripts:'outside-only'});t.after(()=>dom.window.close());const w=dom.window,messages=[];let heartbeat,now=Date.now();
 const nativeTimeout=w.setTimeout.bind(w);w.setTimeout=fn=>nativeTimeout(fn,0);w.setInterval=fn=>{heartbeat=fn;return 1;};w.Date.now=()=>now;
 w.chrome={runtime:{sendMessage:async m=>{messages.push(m);return {ok:true};}}};
 for(const file of ['tracking.js','position-watch.js'])w.eval(readFileSync(new URL('../src/'+file,import.meta.url),'utf8'));
 const tick=()=>new Promise(resolve=>setTimeout(resolve,20));await tick();assert.equal(messages.at(-1).complete,false);now+=4000;heartbeat();await tick();assert.equal(messages.at(-1).complete,true);
 w.document.querySelector('main').outerHTML=portfolio([]);await tick();const prior=messages.length;now+=4000;heartbeat();await tick();assert.equal(messages.length,prior+1);assert.equal(messages.at(-1).complete,true);assert.equal(messages.at(-1).eventTickers.length,0);
 const last=messages.length;w.document.querySelector('input').value='filtered';w.document.querySelector('input').dispatchEvent(new w.Event('input',{bubbles:true}));now+=4000;heartbeat();await tick();assert.equal(messages.length,last);
});

test('portfolio evidence is scoped to its selected tab and one exact event per contract row',()=>{
 const d=new JSDOM(portfolio([[['KXTOTAL-ONE',100]]]));const doc=d.window.document,url='https://kalshi.com/portfolio';
 doc.querySelector('[role="tab"]').textContent='History';doc.body.insertAdjacentHTML('afterbegin','<button aria-pressed="true">Positions</button>');assert.equal(readPositions(doc,url).length,0);
 doc.querySelector('[role="tab"]').textContent='Positions';assert.equal(readPositions(doc,url).length,1);assert.equal(readPositions(doc,url+'/history').length,0);
 doc.querySelector('tbody[data-index] tr:last-child td').insertAdjacentHTML('beforeend','<a href="/markets/kxtotal/KXTOTAL-OTHER">Other game</a>');assert.equal(readPositions(doc,url).length,0);assert.equal(c.MatchdayTracking.readPositionSnapshot(doc,url).complete,false);d.window.close();
});
test('a verified non-primary portfolio reports its account and positive contract rows without claiming authority to clear primary holdings',async t=>{
 const dom=new JSDOM(portfolio([[['KXSOCCERTOTAL-MATCH',25]]],{account:'1'}),{url:'https://kalshi.com/portfolio',runScripts:'outside-only'});t.after(()=>dom.window.close());const w=dom.window,r=c.MatchdayTracking.readPositionSnapshot(w.document,w.location.href);assert.equal(r.account,'1');assert.equal(r.complete,false);assert.deepEqual(Array.from(r.eventTickers),['KXSOCCERTOTAL-MATCH']);let sent;w.setInterval=()=>1;const timeout=w.setTimeout.bind(w);w.setTimeout=fn=>timeout(fn,0);w.chrome={runtime:{sendMessage:async m=>{sent=m;return {ok:true};}}};for(const file of ['tracking.js','position-watch.js'])w.eval(readFileSync(new URL('../src/'+file,import.meta.url),'utf8'));await new Promise(r=>setTimeout(r,20));assert.equal(sent.account,'1');assert.equal(sent.complete,false);assert.deepEqual(Array.from(sent.eventTickers),['KXSOCCERTOTAL-MATCH']);
});
