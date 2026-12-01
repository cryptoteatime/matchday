import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=n=>readFileSync(new URL('../src/'+n,import.meta.url),'utf8'),copy=v=>JSON.parse(JSON.stringify(v));
function setup(){const c=vm.createContext({Date});for(const n of ['fifteen.js','fifteen-indicators.js','fifteen-view.js','fifteen-wire.js'])vm.runInContext(source(n),c);return c;}
const start=Date.parse('2026-11-30T15:05:00Z');
function board(step=0){const at=start+step*1000;return {checkedAt:at,streaming:true,markets:3,nextClose:start+300000,partial:false,rows:['BTC','WTI','ETH'].map((asset,i)=>{const market={id:`KX${asset}15M-R-00`,event:`KX${asset}15M-R`,series:`KX${asset}15M`,asset,title:asset,open:start-600000,close:start+300000,strike:100,comparison:'greater_or_equal',method:i===1?'close':'average60',digits:2,quoteAt:at,yesAsk:.7+(step%2)*.01,noAsk:.31,yesBid:.69,noBid:.3,url:'https://kalshi.com/markets/test'};return {market,chart:{event:market.event,method:market.method,kind:i===1?'commodity':'crypto',source:i===1?'Kalshi asset chart':'Kalshi live CF average',receivedAt:at,historyWindow:3600000,points:Array.from({length:1801},(_,j)=>[at-(1800-j)*1000,102+.35*Math.sin((j+step)/27)+.15*Math.sin((j+step)/7)]),historyPoints:Array.from({length:240},(_,j)=>[at-(239-j)*15000,102+.2*Math.sin(j/15)]),historyGaps:[]}};})};}
test('delta replay retains exact model inputs probabilities markup confirmation and ages through streaming REST corrections and gaps',()=>{
 const c=setup(),wire=c.MatchdayFifteenWire,pub=wire.publisher('first'),sub=wire.receiver(),left=c.MatchdayFifteenView.createState(),right=c.MatchdayFifteenView.createState();let last;
 for(let i=0;i<30;i++){
  const data=board(i);if(i>=8)data.rows[0].chart.points=data.rows[0].chart.points.filter(p=>p[0]<start-100000||p[0]>start-90000);if(i===15)data.rows[1].chart.points[700][1]+=1;if(i>=20)data.rows[1].chart=null;
  if(i>=25)data.rows=data.rows.filter(r=>r.market.asset!=='ETH');
  const frame=copy(pub.encode(data)),decoded=sub.accept(frame);assert.ok(decoded);assert.deepEqual(copy(decoded),copy(data));
  for(let j=0;j<data.rows.length;j++)assert.deepEqual(copy(c.MatchdayFifteen.estimate(decoded.rows[j].market,decoded.rows[j].chart,data.checkedAt)),copy(c.MatchdayFifteen.estimate(data.rows[j].market,data.rows[j].chart,data.checkedAt)));
  const a=left.prepare(data,data.checkedAt),b=right.prepare(decoded,data.checkedAt);assert.equal(c.MatchdayFifteenView.markup(a,data.checkedAt),c.MatchdayFifteenView.markup(b,data.checkedAt));assert.equal(c.MatchdayFifteenView.readyCount(a,data.checkedAt),c.MatchdayFifteenView.readyCount(b,data.checkedAt));last=decoded;
 }
 assert.equal(last.rows.length,2);
});
test('quote-only deltas preserve chart object identity and rolling model points travel as exact append/drop patches',()=>{
 const {MatchdayFifteenWire:w}=setup(),pub=w.publisher('stream'),sub=w.receiver(),a=board();const decoded=sub.accept(copy(pub.encode(a))),chart=decoded.rows[0].chart;
 const b={...a,checkedAt:start+1000,rows:a.rows.map(r=>({...r,market:{...r.market,quoteAt:start+1000,yesAsk:.8}}))};const quote=copy(pub.encode(b)),after=sub.accept(quote);assert.ok(quote.rows.every(r=>!r.chart));assert.equal(after.rows[0].chart,chart);assert.equal(after.rows[0].chart.receivedAt,start);
 const next=board(2),frame=copy(pub.encode(next));assert.equal(frame.rows[0].chart.points.cut,2);assert.equal(frame.rows[0].chart.points.add.length,2);assert.deepEqual(copy(sub.accept(frame)),next);
});
test('dropped reordered malformed and prior-worker frames cannot partially mutate the board; cached full snapshots recover',()=>{
 const {MatchdayFifteenWire:w}=setup(),pub=w.publisher('old'),sub=w.receiver(),full=copy(pub.encode(board())),first=sub.accept(full);pub.encode(board(1));const third=copy(pub.encode(board(2)));assert.equal(sub.accept(third),null);assert.deepEqual(copy(first),board());assert.deepEqual(copy(sub.accept(copy(pub.snapshot()))),board(2));
 const fourth=copy(pub.encode(board(3)));const bad=copy(fourth);bad.rows[0].chart.points.cut=100000;assert.equal(sub.accept(bad),null);assert.deepEqual(copy(sub.accept(fourth)),board(3));assert.equal(sub.accept(full),null);
 const next=w.publisher('new');assert.deepEqual(copy(sub.accept(copy(next.encode(board(4))))),board(4));assert.equal(sub.accept(copy(pub.snapshot())),null);assert.deepEqual(copy(sub.accept(copy(next.encode(board(5))))),board(5));
});
test('new rows removed arrays empty arrays and chart identities replay without keeping stale fields',()=>{
 const {MatchdayFifteenWire:w}=setup(),p=w.publisher('arrays'),r=w.receiver(),a=board();r.accept(copy(p.encode(a)));const b=board(1);delete b.rows[0].chart.historyPoints;b.rows[0].chart.historyGaps=[];b.rows=b.rows.slice(0,1);assert.deepEqual(copy(r.accept(copy(p.encode(b)))),b);const c=board(2);c.rows[0].chart.historyPoints=[];assert.deepEqual(copy(r.accept(copy(p.encode(c)))),c);
});

test('one corrected historical point sends only that point and malformed splice bounds leave the prior chart intact',()=>{
 const {MatchdayFifteenWire:w}=setup(),p=w.publisher('correction'),r=w.receiver(),a=board();r.accept(copy(p.encode(a)));const b=copy(a);b.checkedAt++;b.rows[0].chart.points[700][1]+=1;const frame=copy(p.encode(b)),patch=frame.rows[0].chart.points;assert.equal(patch.at,700);assert.equal(patch.remove,1);assert.equal(patch.add.length,1);const bad=copy(frame);bad.rows[0].chart.points.remove=10000;assert.equal(r.accept(bad),null);assert.deepEqual(copy(r.accept(frame)),b);
});

test('indicator minute history uses bounded deltas, preserves exact ages and cannot corrupt model arrays',()=>{
 const {MatchdayFifteenWire:w}=setup(),pub=w.publisher('indicator'),sub=w.receiver(),a=board();a.rows[0].chart.indicatorPoints=[[start-120000,100],[start-60000,101],[start,102]];a.rows[0].chart.indicatorGaps=[];const first=sub.accept(copy(pub.encode(a))),modelPoints=first.rows[0].chart.points;
 const b=copy(a);b.checkedAt+=1000;b.rows[0].chart.indicatorPoints=[[start-60000,101],[start,102],[start+1000,103]];const frame=copy(pub.encode(b));assert.equal(frame.rows[0].chart.indicatorPoints.cut,1);assert.equal(frame.rows[0].chart.indicatorPoints.add.length,1);assert.deepEqual(copy(sub.accept(frame)),b);assert.equal(sub.accept(copy(pub.snapshot())).rows[0].chart.points.length,modelPoints.length);
 const bad=copy(pub.encode({...b,checkedAt:b.checkedAt+1,rows:b.rows.map((r,n)=>n? r:{...r,chart:{...r.chart,indicatorGaps:[[start,start+1000]]}})}));bad.rows[0].chart.indicatorGaps={value:[[1,'bad']]};assert.equal(sub.accept(bad),null);assert.equal(first.rows[0].chart.receivedAt,start);
});
