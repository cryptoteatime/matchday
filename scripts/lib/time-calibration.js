// Offline calibration only. This module has no extension, storage or order API.
import {createHash} from 'node:crypto';
import {extract,temperature} from './research-math.js';

const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const mean=a=>a.length?a.reduce((sum,x)=>sum+x,0)/a.length:null;
const brier=(p,y)=>(p-y)**2,loss=(p,y)=>-Math.log(y?p:1-p);
const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});

export function validatePlan(plan){
 if(plan?.schema!==1||plan.mode!=='offline-only'||plan.modelVersion!=='asset-distance-2'||plan.automaticPromotion!==false||plan.fadeAtSeconds!==60||plan.fullAtSeconds!==600||plan.primaryStage!==600||JSON.stringify(plan.stages)!=='[600,300,120,60,30]'||JSON.stringify(plan.fitStages)!=='[600,300,120]'||JSON.stringify(plan.temperatureGrid)!=='[1,1.15,1.35,1.6,2]')throw Error('Invalid frozen time-calibration plan');
 if(!/^[a-f0-9]{64}$/.test(plan.sourceSha256||'')||!Number.isFinite(plan.createdAt)||!Number.isFinite(plan.sourceExportedAt)||plan.sourceExportedAt>plan.createdAt||!Number.isFinite(plan.developmentCloseAtOrBefore)||plan.validationOpenAtOrAfter!==plan.developmentCloseAtOrBefore||plan.validationOpenAtOrAfter>=plan.sourceExportedAt||!Number.isFinite(plan.futureOpenAtOrAfter)||plan.futureOpenAtOrAfter%900000||plan.futureOpenAtOrAfter<=plan.createdAt)throw Error('Invalid frozen temporal boundary');
 for(const group of ['minimumDevelopment','minimumDiagnostic','futureRequirements']){
  const keys=group==='futureRequirements'?['windows','hourBlocks','newYorkCalendarDays','original85Markets','original85Windows']:['marketsPerStage','windowsPerStage'];
  if(keys.some(key=>!Number.isInteger(plan[group]?.[key])||plan[group][key]<=0))throw Error('Invalid coverage requirements');
 }
 return plan;
}

export function timeTemperature(seconds,strength){
 if(!Number.isFinite(seconds)||seconds<0||seconds>900||!Number.isFinite(strength)||strength<1||strength>2)throw Error('Invalid taper input');
 return 1+(strength-1)*Math.max(0,Math.min(1,(seconds-60)/540));
}
export function adjusted(p,seconds,strength){
 if(!Number.isFinite(p)||p<=0||p>=1)throw Error('Invalid recorded probability');
 const t=timeTemperature(seconds,strength);return t===1?p:temperature(p,t);
}
const probability=(r,strength)=>adjusted(r.p,(r.window-r.at)/1000,strength);

function interval(rows,delta,cluster){
 const grouped=new Map();for(const row of rows){const key=cluster(row);if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(delta(row));}
 const blocks=[...grouped.values()].map(a=>({sum:a.reduce((sum,x)=>sum+x,0),n:a.length}));if(blocks.length<2)return null;
 let seed=30112026;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},samples=[];
 for(let i=0;i<2000;i++){let sum=0,n=0;for(let j=0;j<blocks.length;j++){const b=blocks[Math.floor(random()*blocks.length)];sum+=b.sum;n+=b.n;}samples.push(sum/n);}samples.sort((a,b)=>a-b);
 return {clusters:blocks.length,interval95:[samples[49],samples[1949]]};
}
function metrics(rows,strength){
 const probabilities=rows.map(r=>probability(r,strength)),high=rows.map((r,i)=>({r,p:probabilities[i]})).filter(({r})=>Math.max(r.p,1-r.p)>=.85);
 return {markets:rows.length,windows:new Set(rows.map(r=>r.window)).size,hourBlocks:new Set(rows.map(r=>Math.floor((r.window-1)/3600000))).size,newYorkCalendarDays:new Set(rows.map(r=>day.format(r.at))).size,
  brier:mean(rows.map((r,i)=>brier(probabilities[i],r.y))),logLoss:mean(rows.map((r,i)=>loss(probabilities[i],r.y))),
  original85:{markets:high.length,windows:new Set(high.map(({r})=>r.window)).size,meanEstimate:mean(high.map(({r,p})=>r.p>=.5?p:1-p)),observed:mean(high.map(({r})=>Number((r.p>=.5?1:0)===r.y)))}};
}
function evaluate(rows,strength,plan){
 return plan.stages.map(stage=>{const selected=rows.filter(r=>r.stage===stage),paired={};
  for(const [name,fn] of [['brier',brier],['logLoss',loss]]){const delta=r=>fn(probability(r,strength),r.y)-fn(r.p,r.y);paired[name]={difference:mean(selected.map(delta)),closeWindowBootstrap:interval(selected,delta,r=>r.window),hourBlockBootstrap:interval(selected,delta,r=>Math.floor((r.window-1)/3600000))};}
  return {stage,baseline:metrics(selected,1),candidate:metrics(selected,strength),paired};
 });
}
function enough(rows,minimum,stages){return stages.every(stage=>{const a=rows.filter(r=>r.stage===stage);return a.length>=minimum.marketsPerStage&&new Set(a.map(r=>r.window)).size>=minimum.windowsPerStage;});}
function scoreChecks(stages){
 const primary=stages.find(s=>s.stage===600),secondary=stages.filter(s=>[300,120].includes(s.stage)),late=stages.filter(s=>s.stage<=60);
 return {primaryBrier:['closeWindowBootstrap','hourBlockBootstrap'].every(k=>primary.paired.brier[k]?.interval95[1]<0),primaryLogLoss:['closeWindowBootstrap','hourBlockBootstrap'].every(k=>primary.paired.logLoss[k]?.interval95[1]<0),secondaryBrier:secondary.every(s=>s.baseline.markets>0&&s.candidate.brier<=s.baseline.brier),lateExactlyUnchanged:late.every(s=>s.baseline.markets>0&&s.paired.brier.difference===0&&s.paired.logLoss.difference===0)};
}
function extracted(data,plan){
 const result=extract(data,plan.modelVersion,plan.stages);
 result.rows.sort((a,b)=>a.window-b.window||a.id.localeCompare(b.id)||b.stage-a.stage);
 return result;
}

export function develop(data,plan,{sourceSha256,frozenAt}={}){
 validatePlan(plan);
 if(sourceSha256!==plan.sourceSha256||data.exportedAt!==plan.sourceExportedAt)throw Error('Development source changed');
 if(!Number.isFinite(frozenAt)||frozenAt<plan.createdAt||frozenAt>=plan.futureOpenAtOrAfter)throw Error('Candidate must be frozen before future rounds open');
 const {rows,audit}=extracted(data,plan),training=rows.filter(r=>r.window<=plan.developmentCloseAtOrBefore),later=rows.filter(r=>r.open>=plan.validationOpenAtOrAfter);
 if(!enough(training,plan.minimumDevelopment,plan.fitStages))throw Error('Insufficient development coverage');
 const grid=plan.temperatureGrid.map(strength=>({strength,stageLogLoss:plan.fitStages.map(stage=>{const a=training.filter(r=>r.stage===stage);return {stage,markets:a.length,windows:new Set(a.map(r=>r.window)).size,logLoss:mean(a.map(r=>loss(probability(r,strength),r.y)))};})}));
 for(const row of grid)row.objective=mean(row.stageLogLoss.map(s=>s.logLoss));
 const strength=[...grid].sort((a,b)=>a.objective-b.objective||a.strength-b.strength)[0].strength;
 const body={schema:1,experiment:plan.experiment,mode:'offline-only',modelVersion:plan.modelVersion,plan:structuredClone(plan),planSha256:digest(plan),strength,frozenAt,futureOpenAtOrAfter:plan.futureOpenAtOrAfter,sourceSha256,automaticPromotion:false,productionChanged:false};
 const candidate={...body,fingerprint:digest(body)},trainingScores=evaluate(training,strength,plan),laterScores=evaluate(later,strength,plan),diagnosticCoverage=enough(later,plan.minimumDiagnostic,plan.fitStages);
 return {candidate,report:{schema:1,experiment:plan.experiment,sourceSha256,exportedAt:data.exportedAt,candidateFingerprint:candidate.fingerprint,selection:grid,selectedStrength:strength,identitySelected:strength===1,audit,development:trainingScores,retrospectiveDiagnostic:{reusedHistory:true,prospective:false,coverageEnough:diagnosticCoverage,checks:scoreChecks(laterScores),stages:laterScores},excludedBetweenSplits:rows.length-training.length-later.length,automaticPromotion:false,productionChanged:false,
  limits:['Later historical outcomes were previously inspected: this is a reused retrospective diagnostic, never prospective approval.','Selection sees older games only. Entire games/window groups stay on one side of the temporal boundary; stages overlap.','Forecast scores are not entry fills, profit or a guarantee; a frozen calibration replay was never displayed as a live probability.','Fresh original asset-source forecasts remain eligible when contract quotes are stale. This adjustment does not use prices.','Time taper is a probability adjustment, not a new underlying path or volatility model. No live interface exists.']}};
}

export function validateCandidate(candidate){
 if(!candidate||candidate.schema!==1||candidate.mode!=='offline-only'||candidate.modelVersion!=='asset-distance-2'||candidate.automaticPromotion!==false||candidate.productionChanged!==false)throw Error('Invalid offline candidate');
 const {fingerprint,...body}=candidate,plan=validatePlan(candidate.plan);
 if(digest(body)!==fingerprint||candidate.planSha256!==digest(plan)||candidate.sourceSha256!==plan.sourceSha256||candidate.experiment!==plan.experiment||candidate.futureOpenAtOrAfter!==plan.futureOpenAtOrAfter||!plan.temperatureGrid.includes(candidate.strength)||!Number.isFinite(candidate.frozenAt)||candidate.frozenAt<plan.createdAt||candidate.frozenAt>=plan.futureOpenAtOrAfter)throw Error('Frozen candidate changed');
 return plan;
}
export function reviewFuture(data,candidate){
 const plan=validateCandidate(candidate),{rows,audit}=extracted(data,plan),future=rows.filter(r=>r.open>=candidate.futureOpenAtOrAfter&&r.at>=candidate.frozenAt),stages=evaluate(future,candidate.strength,plan),primary=stages.find(s=>s.stage===plan.primaryStage).baseline,req=plan.futureRequirements;
 const coverage={windows:primary.windows,hourBlocks:primary.hourBlocks,newYorkCalendarDays:primary.newYorkCalendarDays,original85Markets:primary.original85.markets,original85Windows:primary.original85.windows};
 const enough=Object.entries(req).every(([key,n])=>coverage[key]>=n),checks=scoreChecks(stages);
 return {schema:1,experiment:candidate.experiment,candidateFingerprint:candidate.fingerprint,exportedAt:data.exportedAt,audit,coverage,requirements:req,status:enough?'ready':'collecting',readyForReview:enough,scoreChecks:checks,scoreChecksPassed:enough&&Object.values(checks).every(Boolean),stages,familySelectionAllowed:false,familyExploratory:plan.temperatureGrid.filter(s=>s!==candidate.strength).map(strength=>({strength,stages:evaluate(future,strength,plan)})),automaticPromotion:false,productionChanged:false,limits:['Only wholly future-opening confirmed rounds count. Identity/cutoff/freshness checks do not change the live model.','Coverage readiness is independent of favorable results. Even passing scores require human review; no promotion interface exists.','Source anchors are original recorded forecasts. Candidate probabilities are offline replays from the frozen transformation, not previously displayed forecasts.','The predeclared family is exploratory: comparing multiple alternatives cannot select a new winner on this same cohort. A newly selected alternative needs a new prospective cohort.']};
}

export function reviewHistoricalFamily(data,candidate,{sourceSha256}={}){
 const plan=validateCandidate(candidate);
 if(sourceSha256!==plan.sourceSha256||data.exportedAt!==plan.sourceExportedAt)throw Error('Historical diagnostic source changed');
 const {rows,audit}=extracted(data,plan),later=rows.filter(r=>r.open>=plan.validationOpenAtOrAfter);
 return {schema:1,experiment:candidate.experiment,candidateFingerprint:candidate.fingerprint,sourceSha256,exportedAt:data.exportedAt,reusedHistory:true,prospective:false,selectionAllowed:false,selectedStrength:candidate.strength,audit,coverageEnough:enough(later,plan.minimumDiagnostic,plan.fitStages),family:plan.temperatureGrid.map(strength=>({strength,stages:evaluate(later,strength,plan)})),automaticPromotion:false,productionChanged:false,limits:['This previously inspected later history is diagnostic only; it does not refit or replace the frozen selection.','All grid alternatives are shown without selecting a holdout winner. Future exploratory comparisons likewise cannot become a tuning set and independent validation at once.']};
}
