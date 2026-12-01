import {test} from 'node:test';
import assert from 'node:assert/strict';
import {conditionalAverageWindow} from '../scripts/lib/average-window-shadow.js';
import {temperature,extract,assertImmutable,selectCandidate,metrics,run,paired} from '../scripts/audit-fifteen-calibration.js';
const start=Date.parse('2026-11-27T12:00:00Z');
function record(index,{p=.99,y='yes'}={}){const open=start+index*900000,close=open+900000,at=close-120000;return {id:'KXBTC15M-TEST'+index,asset:'BTC',open,close,modelVersion:'asset-distance-2',first:{at,yes:p},anchors:{120:{at,seconds:120,yes:p,sourceAt:at-1000,quoteAt:at-500,horizon:121,sigma:1,df:12,effective:13,value:101,strike:100,yesBid:.9,yesAsk:.92}},outcome:{at:close+1000,result:y,source:'Kalshi confirmed settlement',nativeStatus:'settled'}};}
const dataset=records=>({schema:1,kind:'matchday-fifteen-paper',records,exportedAt:Math.max(...records.map(r=>r.close))+10000});
test('offline temperature scaling is symmetric, direction preserving and never sharpens the frozen candidates',()=>{
 for(const p of [.005,.2,.5,.8,.995])for(const t of [1,1.15,1.35,1.6,2]){const q=temperature(p,t);assert.ok(Math.abs(q+temperature(1-p,t)-1)<1e-12);assert.ok(Math.abs(q-.5)<=Math.abs(p-.5)+1e-12);assert.equal(q>=.5,p>=.5);}
 assert.ok(Math.abs(temperature(.8,2)-2/3)<1e-12);assert.throws(()=>temperature(.8,.9));
});
test('audit validates source times and checkpoint timing but keeps asset forecasts with stale quotes',()=>{
 const r=record(0),d=dataset([r]);r.anchors[120].quoteAt=r.anchors[120].at-13000;let a=extract(d,'asset-distance-2',[120]);assert.equal(a.rows.length,1);assert.equal(a.rows[0].mid,null);assert.equal(a.audit.staleOrFutureQuotes,1);
 r.anchors[120].sourceAt=r.anchors[120].at+1;a=extract(d,'asset-distance-2',[120]);assert.equal(a.rows.length,0);assert.equal(a.audit.invalidSamples,1);
 r.anchors[120].sourceAt=r.anchors[120].at-1000;r.anchors[120].seconds=119;a=extract(d,'asset-distance-2',[120]);assert.equal(a.rows.length,0);
});
test('historical first forecasts and anchors cannot be silently replaced or outcomes revised',()=>{
 const a=dataset([record(0)]),b=structuredClone(a);assert.equal(assertImmutable(a,b,'asset-distance-2').comparedImmutableSamples,2);
 b.records[0].anchors[120].yes=.8;assert.throws(()=>assertImmutable(a,b,'asset-distance-2'),/anchor changed/);b.records[0]=structuredClone(a.records[0]);b.records[0].outcome.result='no';assert.throws(()=>assertImmutable(a,b,'asset-distance-2'),/outcome changed/);
});
test('candidate selection sees development only; later opposite results cannot change the chosen temperature',()=>{
 const old=dataset([record(0),record(1,{y:'no'})]),next=dataset([...structuredClone(old.records),record(2),record(3)]);
 const plan={productionModel:'asset-distance-2',createdUTC:new Date(next.exportedAt).toISOString(),developmentExportedAt:old.exportedAt,developmentMaxClose:old.records[1].close,validationOpenAtOrAfter:old.records[1].close,stages:[120],primaryStage:120,temperatureGrid:[1,1.35,2],minimumDevelopment:{markets:2,windows:2}};
 const a=run(old,next,plan);assert.equal(a.selected,2);assert.equal(a.validation[0].current.markets,2);assert.ok(a.validation[0].paired.logLoss.difference>0);assert.equal(a.productionChanged,false);
 next.records[2].outcome.result='no';next.records[3].outcome.result='no';assert.equal(run(old,next,plan).selected,a.selected);
 plan.validationOpenAtOrAfter=old.records[0].open;assert.throws(()=>run(old,next,plan),/temporal split/);
});
test('paired confidence cohorts keep original identities and bootstrap whole shared windows',()=>{
 const rows=[{p:.99,y:1,window:900000},{p:.99,y:0,window:900000},{p:.96,y:1,window:1800000}],m=metrics(rows,2);
 assert.equal(m.original95.markets,3);assert.equal(m.original95.wins,2);assert.equal(m.original95.windows,2);assert.equal(m.candidate95Markets,0);assert.equal(paired(rows,2).brier.closeWindowBootstrap.clusters,2);assert.equal(paired(rows,2).brier.hourBlockBootstrap,null);
 assert.throws(()=>selectCandidate(rows,{primaryStage:120,minimumDevelopment:{markets:100,windows:20},temperatureGrid:[1,2]}),/Insufficient/);
});

test('raw-window shadow respects the known portion and correct exclusive settlement endpoint',()=>{
 const history=Array.from({length:61},(_,i)=>[i-60,i<41?100.2:99.8]);const s=conditionalAverageWindow({history,horizon:30,perSecondSigma:0});
 assert.ok(s.mean<100);assert.equal(s.knownSamples,31);assert.equal(s.futureSamples,29);assert.equal(s.sigma,0);assert.ok(Math.abs(conditionalAverageWindow({history,horizon:120,perSecondSigma:1}).mean-99.8)<1e-10);
 // Tiny window: at h=3, the future average is spot + (2*e1+e2)/2.
 // Enumerating independent +/-1 increments gives variance 1.25.
 const small=conditionalAverageWindow({history:[[-2,100],[-1,100],[0,100]],window:2,horizon:3,perSecondSigma:1}),outcomes=[];
 for(const e1 of [-1,1])for(const e2 of [-1,1])outcomes.push((100+e1+100+e1+e2)/2);const variance=outcomes.reduce((s,x)=>s+(x-100)**2,0)/4;assert.ok(Math.abs(small.sigma**2-variance)<1e-12);
 assert.throws(()=>conditionalAverageWindow({history:history.slice(1),horizon:30,perSecondSigma:1}),/Invalid/);history[1][0]=5;assert.throws(()=>conditionalAverageWindow({history,horizon:30,perSecondSigma:1}),/grid/);
});

test('prospective scoring respects the frozen future boundary and cannot promote or refit live weights',async()=>{
 const {checkCandidate}=await import('../scripts/check-fifteen-candidate.js'),r=record(1),data=dataset([record(0),r]),candidate={experiment:'test',modelVersion:'asset-distance-2',temperature:1.35,futureOpenAtOrAfter:r.open,futureRequirements:{windows:100,hourBlocks:24,newYorkCalendarDays:3,original95PercentMarketsAtPrimaryStage:100},automaticPromotion:false};
 const result=checkCandidate(data,candidate);assert.equal(result.stages.find(s=>s.stage===120).current.markets,1);assert.equal(result.temperature,1.35);assert.equal(result.eligibleForFurtherReview,false);assert.equal(result.productionChanged,false);assert.equal(result.automaticPromotion,false);
});
