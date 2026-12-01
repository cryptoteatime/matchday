import fs from 'node:fs';
import {createHash} from 'node:crypto';
const [input,output]=process.argv.slice(2);
if(!input||!output)throw Error('Usage: node scripts/review-fifteen.js export.json output.json');
const text=fs.readFileSync(input,'utf8'),data=JSON.parse(text);
if(data.schema!==1||data.kind!=='matchday-fifteen-paper'||!Array.isArray(data.records))throw Error('Expected a Matchday 15m export');
const groups=new Map(),seen=new Set();let invalid=0,pending=0;
for(const base of data.records){
 if(seen.has(base.id))throw Error('Duplicate round');seen.add(base.id);
 if(!base.outcome){pending++;continue;}
 if(base.outcome.source!=='Kalshi confirmed settlement'||!['yes','no'].includes(base.outcome.result)||!Number.isFinite(base.outcome.at)||!['settled','finalized'].includes(base.outcome.nativeStatus)||base.outcome.nativeStatus==='finalized'&&!(base.outcome.settledAt<=base.outcome.at)){invalid++;continue;}
 const models=[base,...Object.entries(base.models||{}).map(([modelVersion,m])=>({...m,modelVersion}))];
 for(const model of models)for(const [stage,s] of Object.entries({first:model.first,...model.anchors})){
  if(!s||!Number.isFinite(s.yes)||s.yes<0||s.yes>1||!Number.isFinite(s.at)||s.at>=base.close||s.at>=base.outcome.at||s.sourceAt>s.at||s.at-s.sourceAt>12000||s.quoteAt>s.at||s.at-s.quoteAt>12000){invalid++;continue;}
  if(stage!=='first'&&(!(s.seconds<=Number(stage))||s.seconds<Number(stage)-35)){invalid++;continue;}
  const key=model.modelVersion+'|'+stage;if(!groups.has(key))groups.set(key,[]);
  const bid=s.yesBid,ask=s.yesAsk,mid=Number.isFinite(bid)&&Number.isFinite(ask)&&bid>=0&&ask<=1&&bid<=ask?(bid+ask)/2:null;
  groups.get(key).push({window:base.close,yes:s.yes,y:Number(base.outcome.result==='yes'),baseline:s.baselineYes,mid,asset:base.asset});
 }
}
const mean=a=>a.length?a.reduce((a,b)=>a+b,0)/a.length:null;
const score=(p,y)=>(p-y)**2;
let seed=27112026;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
function paired(rows,key){
 const valid=rows.filter(r=>Number.isFinite(r[key])&&r[key]>=0&&r[key]<=1);if(!valid.length)return null;
 const windows=new Map();for(const r of valid){if(!windows.has(r.window))windows.set(r.window,[]);windows.get(r.window).push(score(r.yes,r.y)-score(r[key],r.y));}
 const clusters=[...windows.values()],boots=[];
 if(clusters.length>=2)for(let b=0;b<2000;b++){let sum=0,n=0;for(let i=0;i<clusters.length;i++){const c=clusters[Math.floor(random()*clusters.length)];sum+=c.reduce((a,b)=>a+b,0);n+=c.length;}boots.push(sum/n);}boots.sort((a,b)=>a-b);
 return {markets:valid.length,windows:clusters.length,modelBrier:mean(valid.map(r=>score(r.yes,r.y))),baselineBrier:mean(valid.map(r=>score(r[key],r.y))),difference:mean(valid.map(r=>score(r.yes,r.y)-score(r[key],r.y))),windowBootstrap95:boots.length?[boots[50],boots[1949]]:null};
}
const cohorts=[...groups].map(([group,rows])=>{
 const confidence=[.85,.90,.95].map(minimum=>{
  const r=rows.filter(r=>Math.max(r.yes,1-r.yes)>=minimum);
  return {minimum,markets:r.length,windows:new Set(r.map(x=>x.window)).size,
   meanEstimate:mean(r.map(x=>Math.max(x.yes,1-x.yes))),
   wins:r.reduce((n,x)=>n+Number((x.yes>=.5?1:0)===x.y),0),
   observed:mean(r.map(x=>Number((x.yes>=.5?1:0)===x.y)))};
 });
 return {group,markets:rows.length,windows:new Set(rows.map(r=>r.window)).size,
  brier:mean(rows.map(r=>score(r.yes,r.y))),oldModel:paired(rows,'baseline'),
  quoteMidpoint:paired(rows,'mid'),confidence};
});
const result={sourceSha256:createHash('sha256').update(text).digest('hex'),exportedAt:data.exportedAt,records:data.records.length,pending,rejectedSamplesOrOutcomes:invalid,cohorts,limits:['One saved observation per model, market and stage. Stages and model cohorts overlap and must not be pooled.','Assets sharing a close time are clustered together; only one trading day is represented. Bootstrap intervals do not cover a future regime change.','Quote midpoint is a paired forecast benchmark, not an executable entry, profit or fee estimate.','Threshold bins are exploratory, not evidence to optimize or promote new live weights.']};
fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');
for(const r of cohorts.filter(r=>r.group.startsWith('asset-distance-2|')))console.log(JSON.stringify(r));
