import fs from 'node:fs';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const ctx=vm.createContext({});for(const n of ['fifteen-research.js','research-math.js'])vm.runInContext(fs.readFileSync(new URL('../extension/'+n,import.meta.url),'utf8'),ctx);
const plan=JSON.parse(JSON.stringify(ctx.MatchdayFifteenResearch.SHADOW)),planKey=ctx.MatchdayFifteenResearch.SHADOW_PLAN,mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const brier=(p,y)=>(p-y)**2,loss=(p,y)=>-Math.log(y?p:1-p);
function interval(rows,delta){
 const groups=new Map();for(const row of rows){if(!groups.has(row.close))groups.set(row.close,[]);groups.get(row.close).push(delta(row));}const blocks=[...groups.values()];if(blocks.length<2)return null;
 let seed=30112026;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},samples=[];for(let i=0;i<2000;i++){let total=0,n=0;for(let j=0;j<blocks.length;j++){const b=blocks[Math.floor(random()*blocks.length)];total+=b.reduce((s,x)=>s+x,0);n+=b.length;}samples.push(total/n);}samples.sort((a,b)=>a-b);return [samples[49],samples[1949]];
}
export function reviewMotion(data,{diagnostic=false}={}){
 if(data.schema!==1||data.kind!=='matchday-fifteen-paper'||!Array.isArray(data.records)||!Number.isFinite(data.exportedAt))throw Error('Expected a dated 15m export');
 const rows=[],seen=new Set(),audit={pending:0,preProspective:0,invalidOutcome:0,invalidSample:0,missingShadow:0};
 for(const base of data.records){
  if(seen.has(base.id))throw Error('Duplicate market');seen.add(base.id);
  if(!base.outcome){audit.pending++;continue;}if(!ctx.MatchdayResearchMath.confirmed(base,data.exportedAt)){audit.invalidOutcome++;continue;}
  if(!diagnostic&&base.open<plan.futureOpenAtOrAfter){audit.preProspective++;continue;}
  if(!Number.isFinite(base.open)||base.close-base.open!==900000||!/^KX[A-Z0-9]+15M-[A-Z0-9-]+$/.test(base.id||'')||base.id.split('-')[0].slice(2,-3)!==base.asset)continue;
  const eligible=(base.motionResearch?.samples||[]).filter(s=>{
   const a=s.shadow;if(!a||a.version!==plan.version){audit.missingShadow++;return false;}
   const valid=a.planKey===planKey&&a.production===false&&a.calibrated===false&&a.modelVersion===plan.modelVersion&&s.model?.version===plan.modelVersion&&s.model.yes===a.baselineYes&&s.model.sourceAt===s.sourceAt&&a.sourceAt===s.sourceAt&&a.at===s.at&&[a.yes,a.baselineYes].every(p=>Number.isFinite(p)&&p>0&&p<1)&&Number.isFinite(s.at)&&s.at>=base.open&&s.at<base.close&&s.at<=data.exportedAt&&s.sourceAt<=s.at&&s.at-s.sourceAt<=12000&&Math.abs(s.seconds-(base.close-s.at)/1000)<.001&&s.quotes?.fresh===true&&Number.isFinite(s.quotes.at)&&s.quotes.at<=s.at&&s.at-s.quotes.at<=12000&&a.prospective===(base.open>=plan.futureOpenAtOrAfter);
   if(!valid)audit.invalidSample++;return valid;
  }).sort((a,b)=>a.at-b.at);
  for(const stage of [600,300,120,60,30]){const s=eligible.find(s=>s.seconds<=stage&&s.seconds>=stage-35);if(s)rows.push({id:base.id,asset:base.asset,close:base.close,at:s.at,stage,baseline:s.shadow.baselineYes,shadow:s.shadow.yes,y:Number(base.outcome.result==='yes')});}
 }
 const stages=[600,300,120,60,30].map(stage=>{const a=rows.filter(r=>r.stage===stage),difference=r=>brier(r.shadow,r.y)-brier(r.baseline,r.y);return {stage,markets:a.length,windows:new Set(a.map(r=>r.close)).size,baselineBrier:mean(a.map(r=>brier(r.baseline,r.y))),shadowBrier:mean(a.map(r=>brier(r.shadow,r.y))),brierDifference:mean(a.map(difference)),windowBootstrap95:interval(a,difference),baselineLogLoss:mean(a.map(r=>loss(r.baseline,r.y))),shadowLogLoss:mean(a.map(r=>loss(r.shadow,r.y)))};});
 const primary=rows.filter(r=>r.stage===120),days=new Set(primary.map(r=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(r.at))),hours=new Set(primary.map(r=>Math.floor(r.close/3600000)));
 return {schema:1,experiment:plan.version,plan,diagnostic,automaticPromotion:false,productionChanged:false,audit,stages,coverage:{windows:stages.find(s=>s.stage===120).windows,hourBlocks:hours.size,newYorkDays:days.size},readyForReview:!diagnostic&&stages.find(s=>s.stage===120).windows>=100&&hours.size>=24&&days.size>=3,limits:['One immutable observation per market/stage; stages overlap and must not be pooled.','Assets sharing a close are clustered; ranges do not establish future calibration.','Contract volume is separate from underlying liquidity. No profit, fill or automatic live-weight claim.']};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===fs.realpathSync(process.argv[1])){
 const args=process.argv.slice(2),diagnostic=args.includes('--diagnostic'),[input,output]=args.filter(a=>a!=='--diagnostic');if(!input||!output)throw Error('Usage: node scripts/review-motion-shadow.js export.json result.json [--diagnostic]');const text=fs.readFileSync(input,'utf8'),result=reviewMotion(JSON.parse(text),{diagnostic});result.sourceSha256=createHash('sha256').update(text).digest('hex');fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n',{mode:0o600});console.log(JSON.stringify({experiment:result.experiment,coverage:result.coverage,readyForReview:result.readyForReview,productionChanged:false}));
}
