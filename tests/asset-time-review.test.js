import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewAssetTime} from '../scripts/review-asset-time.js';
const close=Date.parse('2026-12-08T15:00:00Z');
function row(id,asset='BTC',won=true,ask=.9,seconds=120){
 const at=close-seconds*1000,s={at,seconds,yes:.97,sourceAt:at,quoteAt:at,horizon:seconds,yesAsk:ask,yesBid:ask-.01};
 return {id:`KX${asset}15M-${id}`,asset,open:close-900000,close,modelVersion:'asset-distance-3',anchors:{120:s},blueObservations:[{version:'blue-observation-1',modelVersion:'asset-distance-3',first:{...s,ask,bid:ask-.01,side:'yes',mode:'ready',probability:.97}}],outcome:{at:close+1000,source:'Kalshi confirmed settlement',nativeStatus:'finalized',settledAt:close+500,result:won?'yes':'no'}};
}
const data=records=>({schema:1,kind:'matchday-fifteen-paper',exportedAt:close+2000,records});
test('asset/time diagnostics separate models and stages, preserve original prices and use settled-only returns',()=>{
 const a=row('A'),b=row('B','ETH',false,.95,121),pending=row('C');delete pending.outcome;const input=data([a,b,pending]),before=JSON.stringify(input),r=reviewAssetTime(input),g=r.signals.first[0];
 assert.equal(g.samples,2);assert.equal(g.wins,1);assert.ok(Math.abs(g.quotedCost-1.85)<1e-12);assert.ok(Math.abs(g.grossQuotedProfit+.85)<1e-12);assert.ok(Math.abs(g.grossReturnOnCost-(-.85/1.85))<1e-12);assert.ok(Math.abs(g.modelImpliedGrossProfit-.09)<1e-12);assert.ok(Math.abs(g.modelImpliedReturnOnCost-(.09/1.85))<1e-12);assert.equal(r.signals.exclusions.pendingSignals,1);
 assert.equal(r.signals.byTime.find(x=>x.timing==='1–2m').samples,1);assert.equal(r.signals.byTime.find(x=>x.timing==='2–5m').samples,1);assert.equal(r.calibration.byStage[0].samples,1,'121 seconds is not a 120-second checkpoint');assert.equal(JSON.stringify(input),before);assert.equal(r.productionChanged,false);
});
test('stale quotes do not remove valid asset forecasts; unconfirmed outcomes and 100-cent Tracking cannot make entry returns',()=>{
 const a=row('A'),b=row('B'),track=row('C');a.anchors[120].quoteAt-=12001;b.outcome.nativeStatus='closed';track.blueObservations[0].final2m={...track.blueObservations[0].first,ask:1,mode:'tracking'};
 const r=reviewAssetTime(data([a,b,track]));assert.equal(r.calibration.byStage[0].samples,2);assert.equal(r.signals.first[0].samples,2);assert.equal(r.signals.exclusions.unconfirmedSignals,1);assert.equal(r.signals.exclusions.at100Cents,1);assert.equal(r.signals.tracking.length,0);assert.equal(r.calibration.byStage[0].gapHourBootstrap95,null);
});
test('original versions and overlapping follow-up observations remain distinct; duplicate market IDs fail',()=>{
 const a=row('A');a.models={'asset-distance-2':{anchors:structuredClone(a.anchors)}};a.blueObservations[0].final2m={...a.blueObservations[0].first,ask:.96};const r=reviewAssetTime(data([a]));assert.equal(r.calibration.byStage.length,2);assert.equal(r.signals.first[0].samples,1);assert.equal(r.signals.first[0].boundaryOutcomes,true);assert.equal(r.signals.first[0].gapHourBootstrap95,null);assert.equal(r.signals.first[0].roiHourBootstrap95,null);assert.equal(r.signals.byTime.length,2);assert.equal(r.signals.byTime.find(g=>g.stage==='final2m').meanAsk,.96);assert.throws(()=>reviewAssetTime(data([a,a])),/Duplicate/);
});
