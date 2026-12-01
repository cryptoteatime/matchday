import fs from 'node:fs';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const ctx=vm.createContext({});for(const n of ['fifteen-research.js','research-math.js'])vm.runInContext(fs.readFileSync(new URL('../extension/'+n,import.meta.url),'utf8'),ctx);
const plan=JSON.parse(JSON.stringify(ctx.MatchdayFifteenResearch.EMA_PLAN)),planKey=ctx.MatchdayFifteenResearch.EMA_PLAN_KEY,finite=Number.isFinite,mean=a=>a.length?a.reduce((sum,v)=>sum+v,0)/a.length:null;
const stages=[600,300,120,60,30],groups=['aligned','mixed','opposed'],band=p=>p<.7?'50–70':p<.85?'70–85':p<.95?'85–95':'95–100';
function summary(rows){return {markets:rows.length,windows:new Set(rows.map(r=>r.window)).size,accuracy:mean(rows.map(r=>Number((r.p>=.5?1:0)===r.y))),meanConfidence:mean(rows.map(r=>Math.max(r.p,1-r.p))),brier:mean(rows.map(r=>(r.p-r.y)**2))};}
export function reviewEma(data){
 const extracted=ctx.MatchdayResearchMath.extract(data,plan.modelVersion,stages),bases=new Map(data.records.map(r=>[r.id,r])),rows=[],audit={...extracted.audit,preProspective:0,missingEma:0,invalidEma:0,notWarm:0};
 for(const row of extracted.rows){
  if(row.open<plan.futureOpenAtOrAfter){audit.preProspective++;continue;}
  const base=bases.get(row.id),model=base.modelVersion===plan.modelVersion?base:base.models?.[plan.modelVersion],sample=model.anchors[row.stage],motion=sample.research?.motion,e=motion?.ema;
  if(!e){audit.missingEma++;continue;}
  const method=sample.research.method,comparison=sample.research.comparison,digits=sample.research.digits,sign=['less','less_or_equal'].includes(comparison)?-1:1,side=values=>values.every(v=>v>0)?'yes':values.every(v=>v<0)?'no':null;
  const valid=e.version===plan.version&&e.planKey===planKey&&motion.version==='motion-1'&&motion.at===row.at&&motion.sourceAt===row.at-row.sourceAge&&e.sourceAt===motion.sourceAt&&finite(motion.receivedAt)&&motion.receivedAt<=row.at&&row.at-motion.receivedAt<=15000&&motion.value===row.value&&row.quoteFresh&&['close','average60'].includes(method)&&motion.settlement?.method===method&&['greater','greater_or_equal','less','less_or_equal'].includes(comparison)&&Number.isInteger(digits)&&digits>=0&&digits<=8&&finite(row.strike)&&row.strike>0&&Array.isArray(e.values)&&e.values.length===2&&e.values.every(v=>finite(v)&&v>0)&&Array.isArray(e.distanceToStrike)&&e.distanceToStrike.length===2&&e.distanceToStrike.every((v,i)=>v===e.values[i]-row.strike)&&e.side===side(e.values.map(v=>(v-row.strike)*sign))&&finite(e.warmupSeconds)&&e.warmupSeconds>=0;
  if(!valid){audit.invalidEma++;continue;}
  if(e.eligible!==true||e.warmupSeconds<plan.minWarmupSeconds){audit.notWarm++;continue;}
  const predicted=row.p>=.5?'yes':'no';rows.push({...row,method,band:band(Math.max(row.p,1-row.p)),group:e.side===null?'mixed':e.side===predicted?'aligned':'opposed'});
 }
 const stageResults=stages.map(stage=>{const all=rows.filter(r=>r.stage===stage);return {stage,all:summary(all),groups:Object.fromEntries(groups.map(g=>[g,summary(all.filter(r=>r.group===g))]))};});
 const strata=[];for(const stage of stages)for(const method of ['close','average60'])for(const confidenceBand of ['50–70','70–85','85–95','95–100']){const a=rows.filter(r=>r.stage===stage&&r.method===method&&r.band===confidenceBand);if(a.length)strata.push({stage,method,confidenceBand,groups:Object.fromEntries(groups.map(g=>[g,summary(a.filter(r=>r.group===g))]))});}
 const primary=rows.filter(r=>r.stage===plan.primaryStage),coverage={windows:new Set(primary.map(r=>r.window)).size,hourBlocks:new Set(primary.map(r=>Math.floor(r.window/3600000))).size,newYorkDays:new Set(primary.map(r=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',dateStyle:'short'}).format(r.at))).size,alignedWindows:new Set(primary.filter(r=>r.group==='aligned').map(r=>r.window)).size,nonAlignedWindows:new Set(primary.filter(r=>r.group!=='aligned').map(r=>r.window)).size};
 const assets=[...new Set(primary.map(r=>r.asset))].sort().map(asset=>({asset,groups:Object.fromEntries(groups.map(g=>[g,summary(primary.filter(r=>r.asset===asset&&r.group===g))]))}));
 return {schema:1,experiment:plan.version,plan,productionChanged:false,automaticPromotion:false,audit,stages:stageResults,strata,assets,coverage,readyForReview:coverage.windows>=plan.minWindows&&coverage.hourBlocks>=plan.minHourBlocks&&coverage.newYorkDays>=plan.minDays&&coverage.alignedWindows>=plan.minGroupWindows&&coverage.nonAlignedWindows>=plan.minGroupWindows,limits:['Recorded prospective EMA observations only; no retrospective reconstruction of missing features.','One immutable anchor per market/stage. Stages overlap and must not be pooled.','Assets sharing a close are correlated; market count is not an independent sample count.','Alignment cohorts can differ in baseline confidence and asset mix; this is observational, not proof of a safer strategy.','No entry fills, fees, slippage, profit or calibrated-confidence claim. No automatic changes to live models, highlights or exits.']};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===fs.realpathSync(process.argv[1])){
 const [input,output]=process.argv.slice(2);if(!input||!output)throw Error('Usage: node scripts/review-ema-filter.js export.json result.json');if(fs.existsSync(output)&&fs.realpathSync(input)===fs.realpathSync(output))throw Error('Output must differ from the source export');const text=fs.readFileSync(input,'utf8'),result=reviewEma(JSON.parse(text));result.sourceSha256=createHash('sha256').update(text).digest('hex');fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n',{mode:0o600});fs.chmodSync(output,0o600);console.log(JSON.stringify({experiment:result.experiment,coverage:result.coverage,readyForReview:result.readyForReview,productionChanged:false}));
}
