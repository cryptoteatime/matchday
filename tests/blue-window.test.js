import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
const source=n=>fs.readFileSync(new URL('../src/'+n,import.meta.url),'utf8');
function setup(side='yes'){
 const ctx=vm.createContext({fetch:()=>assert.fail('the timing gate must not request data')});
 for(const n of ['fifteen.js','fifteen-indicators.js','fifteen-view.js'])vm.runInContext(source(n),ctx);
 const close=Date.parse('2026-12-16T19:15:00Z'),row=(at,ask=.94)=>{
  const market={id:'KXBTC15M-WINDOW-00',event:'KXBTC15M-WINDOW',asset:'BTC',title:'BTC',open:close-900000,close,strike:100,method:'close',comparison:'greater_or_equal',digits:2,quoteAt:at,yesAsk:side==='yes'?ask:.01,noAsk:side==='no'?ask:.01};
  return {market,chart:{event:market.event,method:market.method,receivedAt:at,points:Array.from({length:1801},(_,i)=>[at-(1800-i)*1000,(side==='yes'?110:90)+.1*Math.sin(i/25)])}};
 };
 return {f:ctx.MatchdayFifteen,v:ctx.MatchdayFifteenView,close,row};
}
test('both directions share the exact final-two-minute boundary for colors, badge and new observations',()=>{
 for(const side of ['yes','no'])for(const remaining of [300000,121000,120001,120000,119999,1000,1]){
  const {f,v,close,row}=setup(side),at=close-remaining,state=v.createState();
  state.prepare({rows:[row(at-1000)]},at-1000);const current=row(at),before=f.estimate(current.market,current.chart,at),board=state.prepare({rows:[current]},at),dom=new JSDOM(v.markup(board,at)),card=dom.window.document.querySelector('article');
  assert.ok(card);const blue=remaining<=120000;
  assert.equal(board.rows[0].blueReady,blue,`${side}: ${remaining}ms`);
  assert.equal(card.classList.contains('supported')&&!card.classList.contains('model-gap'),blue);
  assert.equal(card.classList.contains('model-gap'),false);
  if(!blue){assert.equal(card.classList.contains('supported'),false);assert.doesNotMatch(card.textContent,/Ready|Confirming|Model gap/);}
  assert.equal(v.readyCount(board,at),blue?1:0);assert.equal(!!v.blueObservation(board.rows[0],at),blue);
  assert.equal(f.estimate(current.market,current.chart,at),before,'screen timing cannot change model output');dom.window.close();
  assert.equal(state.prepare(null,close).rows.length,0);assert.equal(v.readyCount(board,close),0);assert.equal(v.blueObservation(board.rows[0],close),null);
 }
});
test('legacy early-blue flags and restart proof cannot bypass the new window',()=>{
 const {f,v,close,row}=setup(),early=close-180000,original=row(early),state=v.createState();
 const modelVersion=f.VERSION,market=original.market,blueTrack={version:'blue-tracking-1',modelVersion,side:'yes',sourceAt:early,quoteAt:early,contractKey:JSON.stringify([market.id,market.event,market.open,market.close,market.method,market.comparison,market.strike,market.digits])};
 const saved={schema:1,at:early,rows:[{...original,trackedSide:'yes',tracked:true,ready:true,blueReady:true,blueTrack,signal:{count:2,blueCount:2,version:modelVersion,at:early,sourceAt:early,quoteAt:early}}]};
 state.restore(saved,early);let board=state.prepare({rows:[original]},early);board=state.prepare({rows:[row(early+1000)]},early+1000);
 assert.equal(board.rows[0].blueReady,false);assert.equal(board.rows[0].blueTrack,null);assert.equal(v.readyCount(board,early+1000),0);assert.equal(v.blueObservation(board.rows[0],early+1000),null);assert.doesNotMatch(v.markup(board,early+1000),/class="fifteen-card[^"]*(?:supported|model-gap)/);assert.doesNotMatch(v.markup(board,early+1000),/blue-tracking/);
 const boundary=close-120000;state.prepare({rows:[row(boundary-1000)]},boundary-1000);board=state.prepare({rows:[row(boundary)]},boundary);assert.equal(v.readyCount(board,boundary),1);assert.ok(v.blueObservation(board.rows[0],boundary));
});

test('both color paths reject legacy ready flags before 120 seconds without changing estimates',()=>{
 for(const highlight of ['ready','model'])for(const remaining of [120001,120000,119999]){
  const {v,close,row}=setup(),at=close-remaining,r={...row(at),ready:true,blueReady:true},model={ok:true,yes:.97,at,version:'asset-distance-3'};
  // Independently exercise each renderer class, including restored/foreign old highlight shapes.
  const ctx=vm.createContext({MatchdayFifteen:{VERSION:'asset-distance-3',WATCH_VERSION:'price-watch-2',isCoinRace:()=>false,favoriteKey:()=> 'KXBTC15M',displayHistory:()=>({historyPoints:[],historyGaps:[]}),estimate:()=>model,assess:()=>[{side:'yes',ask:.9,probability:.97,model,fresh:true,supported:true,highlight}]},MatchdayFifteenIndicators:{ema:()=>[],series:()=>({lines:[]}),stochSeries:()=>[]}});
  vm.runInContext(source('fifteen-view.js'),ctx);r.chart=null;
  const dom=new JSDOM(ctx.MatchdayFifteenView.markup({rows:[r]},at)),card=dom.window.document.querySelector('article');
  assert.equal(card.classList.contains('supported'),remaining<=120000);
  assert.equal(card.classList.contains('model-gap'),remaining<=120000&&highlight==='model');
  assert.equal(model.yes,.97);dom.window.close();
 }
});
