(() => {
'use strict';
const finite=Number.isFinite,mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
function temperature(p,t){if(!finite(p)||p<=0||p>=1||!finite(t)||t<1)throw Error('Invalid calibration input');return 1/(1+Math.exp(-Math.log(p/(1-p))/t));}
const loss=(p,y)=>-Math.log(y?p:1-p),brier=(p,y)=>(p-y)**2;
function modelRecord(base,version){return base.modelVersion===version?base:base.models?.[version];}
function confirmed(base,exportedAt){const o=base.outcome;return !!o&&o.source==='Kalshi confirmed settlement'&&['yes','no'].includes(o.result)&&finite(o.at)&&o.at>=base.close&&o.at<=exportedAt&&(['settled','finalized'].includes(o.nativeStatus))&&(o.nativeStatus!=='finalized'||finite(o.settledAt)&&o.settledAt>=base.close&&o.settledAt<=o.at);}
function extract(data,version,stages){
 if(data.schema!==1||data.kind!=='matchday-fifteen-paper'||!Array.isArray(data.records)||!finite(data.exportedAt))throw Error('Expected a dated 15m paper export');
 const seen=new Set(),rows=[],audit={records:data.records.length,pending:0,invalidOutcomes:0,invalidIdentity:0,invalidSamples:0,staleOrFutureQuotes:0,eligibleMarkets:0,missingStage:{},sourceAgeMax:0,quoteAgeMax:0};
 for(const base of data.records){
  if(seen.has(base.id))throw Error('Duplicate market identity');seen.add(base.id);
  if(!/^KX[A-Z0-9]+15M-[A-Z0-9-]+$/.test(base.id||'')||base.id.startsWith('KXCRYPTOLEAD15M-')||!finite(base.open)||!finite(base.close)||base.close-base.open!==900000||base.id.split('-')[0].slice(2,-3)!==base.asset){audit.invalidIdentity++;continue;}
  if(!base.outcome){audit.pending++;continue;}if(!confirmed(base,data.exportedAt)){audit.invalidOutcomes++;continue;}
  const model=modelRecord(base,version);if(!model)continue;audit.eligibleMarkets++;
  for(const stage of stages){
   const s=model.anchors?.[stage];if(!s){audit.missingStage[stage]=(audit.missingStage[stage]||0)+1;continue;}
   const seconds=(base.close-s.at)/1000;
   if(!finite(s.yes)||s.yes<=0||s.yes>=1||!finite(s.at)||s.at<base.open||s.at>=base.close||s.at>=base.outcome.at||!finite(s.seconds)||Math.abs(s.seconds-seconds)>.001||seconds>stage||seconds<stage-35||!finite(s.sourceAt)||s.sourceAt>s.at||s.at-s.sourceAt>12000||!finite(s.horizon)||Math.abs(s.horizon-(base.close-s.sourceAt)/1000)>.001){audit.invalidSamples++;continue;}
   const quoteFresh=finite(s.quoteAt)&&s.quoteAt<=s.at&&s.at-s.quoteAt<=12000;if(!quoteFresh)audit.staleOrFutureQuotes++;
   const bid=s.yesBid,ask=s.yesAsk,mid=quoteFresh&&finite(bid)&&finite(ask)&&bid>=0&&bid<=ask&&ask<=1?(bid+ask)/2:null;
   rows.push({id:base.id,asset:base.asset,open:base.open,at:s.at,window:base.close,stage:Number(stage),p:s.yes,y:Number(base.outcome.result==='yes'),mid,sourceAge:s.at-s.sourceAt,quoteAge:finite(s.quoteAt)?s.at-s.quoteAt:null,quoteFresh,df:s.df,effective:s.effective,horizon:s.horizon,value:s.value,strike:s.strike,sigma:s.sigma});
   audit.sourceAgeMax=Math.max(audit.sourceAgeMax,s.at-s.sourceAt);if(finite(s.quoteAt))audit.quoteAgeMax=Math.max(audit.quoteAgeMax,s.at-s.quoteAt);
  }
 }
 return {rows,audit};
}
function metrics(rows,t=1){
 const predictions=rows.map(r=>temperature(r.p,t));
 const high=rows.map((r,i)=>({r,p:predictions[i]})).filter(x=>Math.max(x.r.p,1-x.r.p)>=.95);
 const result={markets:rows.length,windows:new Set(rows.map(r=>r.window)).size,hourBlocks:new Set(rows.map(r=>Math.floor((r.window-1)/3600000))).size,brier:mean(rows.map((r,i)=>brier(predictions[i],r.y))),logLoss:mean(rows.map((r,i)=>loss(predictions[i],r.y))),original95:{markets:high.length,windows:new Set(high.map(x=>x.r.window)).size,meanEstimate:mean(high.map(x=>x.r.p>=.5?x.p:1-x.p)),wins:high.filter(x=>(x.r.p>=.5?1:0)===x.r.y).length,observed:mean(high.map(x=>Number((x.r.p>=.5?1:0)===x.r.y))),gapWindowBootstrap:bootstrap(high.map(x=>x.r),r=>Math.max(temperature(r.p,t),1-temperature(r.p,t))-Number((r.p>=.5?1:0)===r.y),r=>r.window)},candidate95Markets:predictions.filter(p=>Math.max(p,1-p)>=.95).length};
 return result;
}
function bootstrap(rows,delta,cluster){
 const groups=new Map();for(const r of rows){const key=cluster(r);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(delta(r));}
 const blocks=[...groups.values()].map(a=>({sum:a.reduce((s,x)=>s+x,0),count:a.length}));if(blocks.length<2)return null;let seed=28112026;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},scores=[];
 for(let b=0;b<3000;b++){let sum=0,n=0;for(let i=0;i<blocks.length;i++){const a=blocks[Math.floor(random()*blocks.length)];sum+=a.sum;n+=a.count;}scores.push(sum/n);}scores.sort((a,b)=>a-b);return {clusters:blocks.length,interval95:[scores[74],scores[2924]]};
}
function paired(rows,t){
 const changes={};for(const [name,fn]of [['brier',brier],['logLoss',loss]]){const delta=r=>fn(temperature(r.p,t),r.y)-fn(r.p,r.y);changes[name]={difference:mean(rows.map(delta)),closeWindowBootstrap:bootstrap(rows,delta,r=>r.window),hourBlockBootstrap:bootstrap(rows,delta,r=>Math.floor((r.window-1)/3600000))};}return changes;
}
function checkCandidate(data,candidate){
 if(candidate.automaticPromotion!==false||candidate.modelVersion!=='asset-distance-2'||!Number.isFinite(candidate.temperature)||candidate.temperature<1||!Number.isFinite(candidate.futureOpenAtOrAfter))throw Error('Invalid frozen candidate');
 const {rows,audit}=extract(data,candidate.modelVersion,[30,60,120,300,600]),future=rows.filter(r=>r.open>=candidate.futureOpenAtOrAfter),stages=[30,60,120,300,600].map(stage=>{const a=future.filter(r=>r.stage===stage);return {stage,current:metrics(a),candidate:metrics(a,candidate.temperature),paired:paired(a,candidate.temperature)};}),primary=stages.find(x=>x.stage===120),rules=candidate.futureRequirements;
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}),days=new Set(future.filter(r=>r.stage===120).map(r=>day.format(r.at))).size;
 const checks={windows:primary.current.windows>=rules.windows,hourBlocks:primary.current.hourBlocks>=rules.hourBlocks,newYorkCalendarDays:days>=rules.newYorkCalendarDays,highConfidenceMarkets:primary.current.original95.markets>=rules.original95PercentMarketsAtPrimaryStage};
 for(const metric of ['brier','logLoss'])checks[metric]=['closeWindowBootstrap','hourBlockBootstrap'].every(k=>primary.paired[metric][k]?.interval95[1]<0);
 checks.secondaryBrier=[60,300].every(stage=>{const s=stages.find(x=>x.stage===stage);return s.current.markets>0&&s.candidate.brier<=s.current.brier;});
 return {experiment:candidate.experiment,temperature:candidate.temperature,futureOpenAtOrAfter:candidate.futureOpenAtOrAfter,audit,stages,newYorkCalendarDays:days,checks,eligibleForFurtherReview:Object.values(checks).every(Boolean),automaticPromotion:false,productionChanged:false,notice:'An evaluation gate is not authorization to change live weights. Failing or incomplete cohorts remain offline.'};
}
function coverage(rows,candidate){
 const primary=rows.filter(r=>r.open>=candidate.futureOpenAtOrAfter&&r.stage===120),rules=candidate.futureRequirements;
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
 const counts={markets:primary.length,windows:new Set(primary.map(r=>r.window)).size,hourBlocks:new Set(primary.map(r=>Math.floor((r.window-1)/3600000))).size,newYorkCalendarDays:new Set(primary.map(r=>day.format(r.at))).size,highConfidenceMarkets:primary.filter(r=>Math.max(r.p,1-r.p)>=.95).length};
 const enough=counts.windows>=rules.windows&&counts.hourBlocks>=rules.hourBlocks&&counts.newYorkCalendarDays>=rules.newYorkCalendarDays&&counts.highConfidenceMarkets>=rules.original95PercentMarketsAtPrimaryStage;
 return {counts,enough};
}
globalThis.MatchdayResearchMath=Object.freeze({temperature,confirmed,extract,metrics,paired,coverage,checkCandidate});
})();
