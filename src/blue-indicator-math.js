(() => {
'use strict';
const PLAN=globalThis.MatchdayBlueIndicatorPlan;
const finite=Number.isFinite,clone=v=>JSON.parse(JSON.stringify(v));
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const hour=r=>Math.floor((r.close-1)/3600000);
const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const mean=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
const projectBlueRecord=r=>({id:r.id,asset:r.asset,open:r.open,close:r.close,outcome:r.outcome,blueObservations:r.blueObservations});
function coverage(rows){return {markets:rows.length,windows:new Set(rows.map(r=>r.close)).size,hourBlocks:new Set(rows.map(hour)).size,days:new Set(rows.map(r=>dateFormat.format(r.close-1))).size};}
function confirmed(r,at){const o=r.outcome;return !!(o?.source==='Kalshi confirmed settlement'&&['yes','no'].includes(o.result)&&finite(o.at)&&o.at>=r.close&&o.at<=at&&(o.nativeStatus==='settled'||o.nativeStatus==='finalized'&&finite(o.settledAt)&&o.settledAt>=r.close&&o.settledAt<=o.at));}
function extract(data){
 if(data?.schema!==1||data.kind!=='matchday-fifteen-paper'||!finite(data.exportedAt)||!Array.isArray(data.records))throw Error('Expected dated 15m history or Export checks');
 const rows=[],seen=new Set(),audit={oldRounds:0,otherModels:0,invalid:0,legacyWithoutIndicators:0,invalidIndicators:0,tracking:0,at100Cents:0,invalidOutcomes:0};
 for(const r of data.records){
  if(!r?.id||seen.has(r.id))throw Error('Duplicate or missing market identity');seen.add(r.id);
  if(!finite(r.open)||r.open<PLAN.futureOpenAtOrAfter){audit.oldRounds++;continue;}
  const keys=new Set();
  for(const cohort of r.blueObservations||[]){
   if(cohort.modelVersion!==PLAN.modelVersion){audit.otherModels++;continue;}
   for(const stage of ['first','final2m']){
    const b=cohort[stage];if(!b)continue;
    const key=[cohort.version,cohort.modelVersion,stage].join('|');if(keys.has(key))throw Error('Duplicate blue stage');keys.add(key);
    const isolated={...r,blueObservations:[{version:cohort.version,modelVersion:cohort.modelVersion,[stage]:b}]};
    if(!globalThis.MatchdayFifteenHistory.blueResults([isolated],data.exportedAt)[0]?.recorded||!['sidebar-watchlist','background-watchlist'].includes(b.origin)||!finite(b.value)||b.value<=0||!finite(b.strike)||b.strike<=0||!Number.isInteger(b.digits)||b.digits<0||b.digits>8||!['close','average60'].includes(b.method)||!['greater','greater_or_equal','less','less_or_equal'].includes(b.comparison)||!finite(b.horizon)||Math.abs(b.horizon-(r.close-b.sourceAt)/1000)>.001){audit.invalid++;continue;}
    if(b.mode!=='ready'){audit.tracking++;continue;}if(b.ask===1){audit.at100Cents++;continue;}
    if(!b.indicators){audit.legacyWithoutIndicators++;continue;}
    const indicators=globalThis.MatchdayFifteenResearch.readBlueIndicators(b.indicators,{...b,id:r.id,modelVersion:cohort.modelVersion});
    if(!indicators||indicators.version!==PLAN.indicatorVersion){audit.invalidIndicators++;continue;}
    const settled=confirmed(r,data.exportedAt);if(r.outcome&&!settled)audit.invalidOutcomes++;
    rows.push({id:r.id,asset:r.asset,open:r.open,close:r.close,modelVersion:cohort.modelVersion,stage,timing:stage==='first'?(b.seconds>120?'first-early':'first-late'):'final2m',signal:clone({...b,indicators}),outcome:settled?clone(r.outcome):null});
   }
  }
 }
 rows.sort((a,b)=>a.close-b.close||a.id.localeCompare(b.id));return {rows,audit};
}
function select(rows,at){
 const mature=rows.filter(r=>r.close<=at-PLAN.maturityMs),prefix=[];
 for(let i=0;i<mature.length;){const close=mature[i].close;while(i<mature.length&&mature[i].close===close)prefix.push(mature[i++]);const count=coverage(prefix);if(Object.entries(PLAN.requirements).every(([k,n])=>count[k]>=n))return prefix;}
 return null;
}
function volume(r,activity=false){
 const b=r.signal,l=b.indicators.liquidity;if(!l||!finite(l.volumeAt)||l.volumeAt>b.at||b.at-l.volumeAt>12000)return null;
 if(activity)return finite(l.volumeDelta)&&l.volumeDelta>=0&&finite(l.previousVolumeAt)&&l.previousVolumeAt<l.volumeAt&&finite(l.volumeSeconds)&&l.volumeSeconds>0&&l.volumeSeconds<=90&&Math.abs(l.volumeSeconds-(l.volumeAt-l.previousVolumeAt)/1000)<.001?l.volumeDelta/l.volumeSeconds:null;
 const minutes=(b.at-r.open)/60000;return finite(l.volume)&&l.volume>=0&&minutes>0?l.volume/minutes:null;
}
const volumeKey=r=>r.asset+'|'+r.signal.method;
function trainVolumes(rows){
 const out={};for(const activity of [false,true]){
  const groups=new Map();for(const r of rows){const value=volume(r,activity);if(value===null)continue;const key=volumeKey(r);if(!groups.has(key))groups.set(key,[]);groups.get(key).push({value,close:r.close});}
  out[activity?'activity':'rate']=Object.fromEntries([...groups].map(([key,a])=>{const values=a.map(v=>v.value).sort((a,b)=>a-b),windows=new Set(a.map(v=>v.close)).size;return [key,{windows,threshold:windows>=PLAN.minimumTrainingVolumeWindows?values[Math.floor((values.length-1)*PLAN.volumeQuantile)]:null}];}));
 }return out;
}
function warningFlags(r,thresholds={rate:{},activity:{}}){
 const b=r.signal,s=b.indicators.stochRsi,e=b.indicators.ema,sign=(['less','less_or_equal'].includes(b.comparison)?-1:1)*(b.side==='yes'?1:-1),ema=e?.eligible===true&&e.warmupSeconds>=PLAN.emaWarmupSeconds,stoch=s?.available===true&&[s.k,s.d].every(finite),adverse=sign>0?'bearish':'bullish';
 const boundary=b.strike+(['greater','less_or_equal'].includes(b.comparison)?1:-1)*10**-b.digits/2,crossKnown=stoch&&finite(s.previousAt)&&s.previousAt<b.sourceAt&&b.sourceAt-s.previousAt<=PLAN.crossoverMaxAgeMs&&s.previous?.length===2&&s.previous.every(finite);
 const rate=volume(r),activity=volume(r,true),threshold=key=>thresholds[key]?.[volumeKey(r)]?.threshold;
 return {
  emaNotAligned:ema? !e.values.every(v=>(v-boundary)*sign>0):null,
  emaSlopesAgainst:ema&&e.slopesPerMinute?.length===2&&e.slopesPerMinute.every(finite)?e.slopesPerMinute.every(v=>v*sign<0):null,
  stochAgainst:stoch?(s.k-s.d)*sign<0:null,
  stochAdverseCross:crossKnown?s.crossover===adverse&&Array.isArray(s.crossoverBetween)&&s.crossoverBetween.length===2&&b.sourceAt-s.crossoverBetween[1]<=PLAN.crossoverMaxAgeMs:null,
  stochExtremeTurn:stoch&&finite(s.slopesPerMinute?.[0])?(sign>0?s.k>=80:s.k<=20)&&s.slopesPerMinute[0]*sign<0:null,
  lowContractVolumeRate:rate!==null&&finite(threshold('rate'))?rate<threshold('rate'):null,
  lowContractActivity:activity!==null&&finite(threshold('activity'))?activity<threshold('activity'):null
 };
}
function metrics(rows){const n=rows.length,wins=rows.filter(r=>r.signal.side===r.outcome.result).length,cost=rows.reduce((s,r)=>s+r.signal.ask,0);return {...coverage(rows),wins,losses:n-wins,winRate:n?wins/n:null,meanAsk:n?cost/n:null,quotedCost:cost,grossQuotedProfit:wins-cost,grossReturnOnCost:cost?(wins-cost)/cost:null,meanSeconds:mean(rows.map(r=>r.signal.seconds))};}
function bootstrap(rows,rule){
 const known=rows.filter(r=>r.flags[rule]!==null),blocks=new Map();for(const r of known){if(!blocks.has(hour(r)))blocks.set(hour(r),[]);blocks.get(hour(r)).push(r);}
 const group=v=>known.filter(r=>r.flags[rule]===v);if(blocks.size<2||[true,false].some(v=>!group(v).some(r=>r.signal.side===r.outcome.result)||!group(v).some(r=>r.signal.side!==r.outcome.result)))return null;
 const a=[...blocks.values()].map(rows=>rows.reduce((s,r)=>{const v=r.flags[rule]?0:1;s[v].n++;s[v].loss+=Number(r.signal.side!==r.outcome.result);s[v].profit+=Number(r.signal.side===r.outcome.result)-r.signal.ask;return s;},[{n:0,loss:0,profit:0},{n:0,loss:0,profit:0}]));
 let seed=8122026;const gaps=[],changes=[];for(let b=0;b<1000;b++){let fn=0,fl=0,fp=0,un=0,ul=0;for(let i=0;i<a.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const [f,u]=a[Math.floor(seed/4294967296*a.length)];fn+=f.n;fl+=f.loss;fp+=f.profit;un+=u.n;ul+=u.loss;}if(fn&&un){gaps.push(fl/fn-ul/un);changes.push(-fp/(fn+un));}}
 if(gaps.length<950)return null;const interval=a=>{a.sort((a,b)=>a-b);return [a[Math.floor(a.length*.025)],a[Math.floor(a.length*.975)]];};return {hourBlocks:blocks.size,lossRateDifference95:interval(gaps),skipProfitChangePerSignal95:interval(changes),method:'shared hour-block bootstrap; descriptive, seven warnings tested'};
}
function compareRule(rows,rule){
 const known=rows.filter(r=>r.flags[rule]!==null),flagged=known.filter(r=>r.flags[rule]),clear=known.filter(r=>!r.flags[rule]),f=metrics(flagged),u=metrics(clear),baseline=metrics(known),losses=f.losses+u.losses,wins=f.wins+u.wins;
 return {rule,missing:rows.length-known.length,known:baseline,flagged:f,unflagged:u,lossRecall:losses?f.losses/losses:null,falseAlarmRate:wins?f.wins/wins:null,lossRateDifference:flagged.length&&clear.length?f.losses/flagged.length-u.losses/clear.length:null,grossProfitChangeIfSkipped:-f.grossQuotedProfit,uncertainty:bootstrap(rows,rule),enoughForReview:flagged.length>=PLAN.minimumRuleGroup&&clear.length>=PLAN.minimumRuleGroup&&losses>=PLAN.minimumValidationLosses};
}
function reviewBlueIndicators(data,sha=()=>null){
 const {rows,audit}=extract(data),groups=new Map();for(const r of rows){if(!groups.has(r.timing))groups.set(r.timing,[]);groups.get(r.timing).push(r);}
 const cohorts=[];for(const [timing,source] of groups){
  const mature=source.filter(r=>r.close<=data.exportedAt-PLAN.maturityMs),base={model:PLAN.modelVersion,timing,observed:coverage(source),mature:coverage(mature)},selected=select(source,data.exportedAt);
  if(!selected){cohorts.push({...base,status:'collecting'});continue;}
  const cutoff=selected.at(-1).close,selectionSha256=sha(selected.map(({outcome,...r})=>r)),pending=selected.filter(r=>!r.outcome).length,selection={...base,cutoff,selected:coverage(selected),selectionSha256};
  if(pending){cohorts.push({...selection,status:'resolving',pendingResults:pending});continue;}
  cohorts.push({...selection,cohortSha256:sha(selected),...scoreSelected(selected)});
 }
 return {schema:1,experiment:PLAN.id,exportedAt:data.exportedAt,plan:clone(PLAN),planSha256:sha(PLAN),audit,cohorts,automaticPromotion:false,productionChanged:false,feesIncluded:false,actualFills:false,notes:['Original signal-time snapshots only; no journals or backfill. Unknown indicators are excluded per rule, never treated as clear.','Ready first-early, first-late and final2m stay separate; overlapping stages and same-round assets are not independent. Tracking and 100-cent observations are not entries.','Coverage selection ignores outcomes and includes whole mature closing rounds. All selected settlements are required. Loss-count and rule-group gates only limit interpretation, never choose or extend the cohort.','Only the last third of hourly blocks is scored for warnings. Volume cutoffs use earlier training assets/methods, with at least ten distinct training rounds. Low volume is not proof of BTC sensitivity; underlying volume is not substituted.','A flip here means the original blue side lost at confirmed settlement. Interim reversals, actual fills, fees, sales and net account returns are not measured. Gross return uses one contract at the original ask.','Loss recall must be read with false alarms, missingness and quote returns. All seven fixed rules are reported, without automatic winner selection, model fitting or promotion. Descriptive bootstrap intervals do not adjust for multiple testing or prove future reliability.']};
}

function scoreSelected(selected){if(!selected.length||selected.some(r=>!r.outcome))throw Error('Selected indicator settlements incomplete');
  const blocks=[...new Set(selected.map(hour))].sort((a,b)=>a-b),split=blocks[Math.floor(blocks.length*(1-PLAN.validationFraction))],training=selected.filter(r=>hour(r)<split),validation=selected.filter(r=>hour(r)>=split),thresholds=trainVolumes(training),scored=validation.map(r=>({...r,flags:warningFlags(r,thresholds)})),all=metrics(selected),checks=PLAN.rules.map(rule=>compareRule(scored,rule));
  return {status:all.losses>=PLAN.minimumLosses&&metrics(validation).losses>=PLAN.minimumValidationLosses?'reviewable':'insufficient-losses',all,validationFromHour:split,training:metrics(training),validation:metrics(validation),thresholds,warnings:checks,byAsset:[...new Set(validation.map(r=>r.asset))].sort().map(asset=>({asset,...metrics(validation.filter(r=>r.asset===asset))})),byTime:[[0,120],[120,300],[300,900]].map(([minimum,maximum])=>({minimumExclusive:minimum,maximumInclusive:maximum,...metrics(validation.filter(r=>r.signal.seconds>minimum&&r.signal.seconds<=maximum))})),byPrice:[[0,.85],[.85,.9],[.9,.95],[.95,1]].map(([minimum,maximumExclusive])=>({minimum,maximumExclusive,...metrics(validation.filter(r=>r.signal.ask>=minimum&&r.signal.ask<maximumExclusive))}))};
}

globalThis.MatchdayBlueIndicatorMath=Object.freeze({PLAN,extract,coverage,select,scoreSelected,projectBlueRecord,warningFlags,reviewBlueIndicators});
})();
