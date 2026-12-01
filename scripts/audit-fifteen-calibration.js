import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {temperature,confirmed,extract,metrics,paired} from './lib/research-math.js';
export {temperature,confirmed,extract,metrics,paired};
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const modelRecord=(base,version)=>base.modelVersion===version?base:base.models?.[version];
export const hash=text=>createHash('sha256').update(text).digest('hex');
export function assertImmutable(previous,next,version){
 const map=new Map(next.records.map(r=>[r.id,r]));let compared=0,missing=0;
 for(const base of previous.records){const now=map.get(base.id);if(!now){missing++;continue;}if(now.open!==base.open||now.close!==base.close||now.asset!==base.asset)throw Error('Historical identity changed');
  if(base.outcome&&JSON.stringify(base.outcome)!==JSON.stringify(now.outcome))throw Error('Confirmed outcome changed');
  const old=modelRecord(base,version),current=modelRecord(now,version);if(!old)continue;if(!current)throw Error('Historical model lost');
  for(const [key,s] of Object.entries({first:old.first,...old.anchors})){if(!s)continue;const other=key==='first'?current.first:current.anchors?.[key];if(JSON.stringify(s)!==JSON.stringify(other))throw Error('First forecast or stage anchor changed');compared++;}
 }
 return {comparedImmutableSamples:compared,missingPreviouslyExportedMarkets:missing};
}
export function selectCandidate(rows,plan){
 const primary=rows.filter(r=>r.stage===plan.primaryStage);if(primary.length<plan.minimumDevelopment.markets||new Set(primary.map(r=>r.window)).size<plan.minimumDevelopment.windows)throw Error('Insufficient development cohort');
 const scores=plan.temperatureGrid.map(t=>({temperature:t,...metrics(primary,t)})).sort((a,b)=>a.logLoss-b.logLoss||a.temperature-b.temperature);
 return {selected:scores[0].temperature,developmentGrid:scores};
}
function byStage(rows,t,stages){return stages.map(stage=>{const r=rows.filter(x=>x.stage===stage);return {stage,current:metrics(r),candidate:metrics(r,t),paired:paired(r,t)};});}
function bins(rows,t){const edges=[.5,.6,.7,.8,.85,.9,.95,.975,1];return edges.slice(0,-1).map((lower,i)=>{const upper=edges[i+1],r=rows.filter(r=>Math.max(r.p,1-r.p)>=lower&&Math.max(r.p,1-r.p)<upper),m=metrics(r,t);return {lower,upper,markets:r.length,windows:m.windows,currentMean:mean(r.map(r=>Math.max(r.p,1-r.p))),candidateMean:mean(r.map(r=>Math.max(temperature(r.p,t),1-temperature(r.p,t)))),wins:r.filter(r=>(r.p>=.5?1:0)===r.y).length,observed:mean(r.map(r=>Number((r.p>=.5?1:0)===r.y)))};});}
export function run(previous,next,plan){
 if(plan.productionModel!=='asset-distance-2'||previous.exportedAt!==plan.developmentExportedAt||next.exportedAt<=previous.exportedAt||plan.developmentMaxClose!==Math.max(...previous.records.map(r=>r.close))||plan.validationOpenAtOrAfter<plan.developmentMaxClose)throw Error('Frozen temporal split changed');
 const immutable=assertImmutable(previous,next,plan.productionModel),dev=extract(previous,plan.productionModel,plan.stages),fresh=extract(next,plan.productionModel,plan.stages),known=new Set(previous.records.map(r=>r.id));
 const development=dev.rows.filter(r=>r.window<=plan.developmentExportedAt),validation=fresh.rows.filter(r=>r.open>=plan.validationOpenAtOrAfter&&!known.has(r.id)),selected=selectCandidate(development,plan),t=selected.selected;
 const newYorkDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}),primary=validation.filter(r=>r.stage===plan.primaryStage);
 const prospectiveOpenAtOrAfter=Math.ceil(Math.max(next.exportedAt,Date.parse(plan.createdUTC))/900000)*900000;
 return {schema:1,experiment:plan.id,model:plan.productionModel,developmentAudit:dev.audit,validationAudit:fresh.audit,immutable,...selected,development:byStage(development,t,plan.stages),validation:byStage(validation,t,plan.stages),primaryReliability:{development:bins(development.filter(r=>r.stage===plan.primaryStage),t),validation:bins(primary,t)},primaryByAsset:[...new Set(primary.map(r=>r.asset))].sort().map(asset=>{const r=primary.filter(r=>r.asset===asset);return {asset,current:metrics(r),candidate:metrics(r,t)};}),diagnostics:{quotePolicy:'Fresh underlying forecasts remain eligible when contract quotes are stale; stale quotes are excluded from quote benchmarks. Quote freshness does not change an asset-only probability.',validationNewYorkDays:[...new Set(validation.map(r=>newYorkDay.format(r.at)))],validationWindows:new Set(validation.map(r=>r.window)).size,validationMarkets:new Set(validation.map(r=>r.id)).size,validationHourBlocks:new Set(validation.map(r=>Math.floor((r.window-1)/3600000))).size,priorPendingOrInFlightExcluded:fresh.rows.filter(r=>r.open<plan.validationOpenAtOrAfter&&!dev.rows.some(x=>x.id===r.id&&x.stage===r.stage)).length,highConfidenceMisses:primary.filter(r=>Math.max(r.p,1-r.p)>=.95&&(r.p>=.5?1:0)!==r.y).map(r=>({asset:r.asset,confidence:Math.max(r.p,1-r.p),sourceAge:r.sourceAge,quoteAge:r.quoteAge,df:r.df,effective:r.effective})),developmentHighConfidenceMisses:development.filter(r=>r.stage===plan.primaryStage&&Math.max(r.p,1-r.p)>=.95&&(r.p>=.5?1:0)!==r.y).map(r=>({asset:r.asset,confidence:Math.max(r.p,1-r.p),sourceAge:r.sourceAge,quoteAge:r.quoteAge,df:r.df,effective:r.effective})),developmentMissWindows:new Set(development.filter(r=>r.stage===plan.primaryStage&&Math.max(r.p,1-r.p)>=.95&&(r.p>=.5?1:0)!==r.y).map(r=>r.window)).size,primaryQuoteBenchmark:metrics(primary.filter(r=>r.mid>0&&r.mid<1).map(r=>({...r,p:r.mid})))},future:{temperature:t,openAtOrAfter:prospectiveOpenAtOrAfter,requirements:plan.futurePromotionRequirements,automaticPromotion:false},productionChanged:false,limits:['Newer validation windows are wholly excluded from training. No retuning after validation. This is retrospective forward validation, not a prospective trial.','Stages and assets can overlap; use stage-level results and clustered intervals, not pooled independent sample counts. Nearby windows can remain serially dependent.','Recorded probability calibration is replayable. Exact alternative volatility/raw-index models cannot be replayed from this archive: full price paths, raw-versus-average state, rule rounding and method are not stored per anchor.','Metrics are forecasts versus confirmed settlement, not actual blue-entry fills, profitability or a full tick tape.']};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===fs.realpathSync(process.argv[1])){
 const [oldPath,newPath,planPath,output]=process.argv.slice(2);if(!output)throw Error('Usage: node scripts/audit-fifteen-calibration.js old.json new.json plan.json output.json');
 const a=fs.readFileSync(oldPath,'utf8'),b=fs.readFileSync(newPath,'utf8'),plan=JSON.parse(fs.readFileSync(planPath,'utf8'));if(hash(a)!==plan.developmentSha256)throw Error('Development file changed');
 const result=run(JSON.parse(a),JSON.parse(b),plan);result.sources={developmentSha256:hash(a),validationSha256:hash(b),developmentExportedAt:JSON.parse(a).exportedAt,validationExportedAt:JSON.parse(b).exportedAt,planSha256:hash(fs.readFileSync(planPath,'utf8')),productionSourceSha256:hash(fs.readFileSync(new URL('../extension/fifteen.js',import.meta.url),'utf8'))};
 fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({selected:result.selected,diagnostics:result.diagnostics,validation:result.validation},null,2));
}
