import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewBlue} from '../scripts/review-blue.js';
const close=Date.parse('2026-12-04T20:00:00Z'),at=close-300000;
function record(id,ask,side,result,seconds=300){
 const time=close-seconds*1000,p=side==='yes'?.97:.03;
 return {id:`KXBTC15M-${id}`,asset:'BTC',open:close-900000,close,blueObservations:[{version:'blue-observation-1',modelVersion:'asset-distance-2',first:{at:time,seconds,sourceAt:time,quoteAt:time,ask,bid:ask-.01,side,mode:'ready',yes:p,probability:.97}}],...(result?{outcome:{at:close+1000,source:'Kalshi confirmed settlement',nativeStatus:'settled',result}}:{})};
}
const exported=records=>({schema:1,kind:'matchday-fifteen-paper',exportedAt:close+2000,records});
test('quote returns use the original held-side ask and settled-only denominators without changing inputs',()=>{
 const data=exported([record('A',.8,'yes','yes'),record('B',.9,'no','yes'),record('C',.1,'yes',null)]),before=JSON.stringify(data),r=reviewBlue(data).quoteReturns,g=r.groups[0];
 assert.equal(g.recorded,3);assert.equal(g.settled,2);assert.equal(g.pending,1);assert.equal(g.wins,1);assert.equal(g.losses,1);assert.equal(g.windows,1);assert.equal(g.winRate,.5);assert.ok(Math.abs(g.quotedCost-1.7)<1e-12);assert.equal(g.settlementPayout,1);assert.ok(Math.abs(g.grossQuoteReturn+.7)<1e-12);assert.ok(Math.abs(g.meanSettledAsk-.85)<1e-12);assert.ok(Math.abs(g.grossQuoteReturnOnCost-(-.7/1.7))<1e-12);assert.equal(JSON.stringify(data),before);assert.equal(r.actualFills,false);assert.equal(r.feesIncluded,false);
});
test('timing, models, Tracking and overlapping late observations remain separate and 100-cent quotes stay excluded',()=>{
 const early=record('A',.86,'yes','yes'),late=record('B',.94,'yes','yes',120),track=record('C',.93,'yes','yes');
 const b=early.blueObservations[0];b.final2m={...b.first,at:close-60000,sourceAt:close-60000,quoteAt:close-60000,seconds:60,ask:.99,mode:'tracking'};
 track.blueObservations[0].final2m={...b.final2m,ask:1};
 late.blueObservations.push({...structuredClone(late.blueObservations[0]),modelVersion:'asset-distance-2-custom-1_1.25'});
 const r=reviewBlue(exported([early,late,track])).quoteReturns;
 assert.equal(r.excluded100CentObservations,1);assert.equal(r.groups.length,4);assert.equal(r.groups.filter(g=>g.timing==='late-first').length,2);const tracking=r.groups.find(g=>g.mode==='tracking');assert.equal(tracking.isEntrySignal,false);assert.equal(tracking.settled,1);assert.ok(Math.abs(tracking.grossQuoteReturn-.01)<1e-12);assert.equal(r.groups.find(g=>g.timing==='early-first').settled,2);
});
test('unconfirmed, future and stale observations never manufacture settlement profits; empty results have no ROI',()=>{
 const unconfirmed=record('A',.8,'yes','yes'),future=record('B',.8,'yes','yes'),stale=record('C',.8,'yes','yes');unconfirmed.outcome.nativeStatus='closed';future.outcome.at=close+3000;stale.blueObservations[0].first.quoteAt=at-12001;
 const r=reviewBlue(exported([unconfirmed,future,stale])).quoteReturns;assert.equal(r.groups.length,1);const g=r.groups[0];assert.equal(g.recorded,2);assert.equal(g.settled,0);assert.equal(g.quotedCost,0);assert.equal(g.grossQuoteReturn,0);assert.equal(g.grossQuoteReturnOnCost,null);assert.equal(g.meanSettledAsk,null);assert.equal(reviewBlue(exported([])).quoteReturns.groups.length,0);
});
