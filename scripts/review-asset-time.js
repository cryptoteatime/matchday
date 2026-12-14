import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {readFifteenExport,comparisonRecord} from './lib/read-fifteen-export.js';
import {extract,confirmed} from './lib/research-math.js';
const c=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../src/fifteen-history.js',import.meta.url),'utf8'),c);
const stages=[600,300,120,60,30],bands=[.5,.6,.7,.8,.9,.95,1];
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const block=r=>Math.floor((r.window-1)/3600000);
const time=s=>s<=30?'0–30s':s<=60?'30–60s':s<=120?'1–2m':s<=300?'2–5m':s<=600?'5–10m':'10–15m';
function interval(rows,kind){
 const groups=new Map();for(const r of rows){const key=block(r);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 const blocks=[...groups.values()].map(a=>({n:a.length,won:a.reduce((s,r)=>s+r.y,0),gap:a.reduce((s,r)=>s+r.p-r.y,0),cost:a.reduce((s,r)=>s+(r.ask||0),0)}));
 if(blocks.length<2)return null;let seed=8122026;const values=[];
 for(let i=0;i<1000;i++){let n=0,won=0,gap=0,cost=0;for(let j=0;j<blocks.length;j++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const b=blocks[Math.floor(seed/4294967296*blocks.length)];n+=b.n;won+=b.won;gap+=b.gap;cost+=b.cost;}values.push(kind==='roi'?(won-cost)/cost:gap/n);}
 values.sort((a,b)=>a-b);return [values[24],values[974]];
}
function metrics(rows,quotes=false){
 const n=rows.length,wins=rows.reduce((s,r)=>s+r.y,0),boundary=n>0&&(wins===0||wins===n),cost=quotes?rows.reduce((s,r)=>s+r.ask,0):null,hours=new Set(rows.map(block)).size;
 return {samples:n,markets:new Set(rows.map(r=>r.id)).size,rounds:new Set(rows.map(r=>r.window)).size,hourBlocks:hours,wins,meanProbability:mean(rows.map(r=>r.p)),winRate:n?wins/n:null,overconfidence:mean(rows.map(r=>r.p-r.y)),brier:mean(rows.map(r=>(r.p-r.y)**2)),logLoss:mean(rows.map(r=>-Math.log(r.y?r.p:1-r.p))),meanSeconds:mean(rows.map(r=>r.seconds)),boundaryOutcomes:boundary,gapHourBootstrap95:boundary?null:interval(rows,'gap'),thin:n<100||hours<24,...(quotes?{quotedCost:cost,settlementPayout:wins,grossQuotedProfit:wins-cost,modelImpliedGrossProfit:rows.reduce((s,r)=>s+r.p-r.ask,0),modelImpliedReturnOnCost:cost?rows.reduce((s,r)=>s+r.p-r.ask,0)/cost:null,grossReturnOnCost:cost?(wins-cost)/cost:null,meanAsk:n?cost/n:null,meanBreakEvenFeePerContract:n?(wins-cost)/n:null,roiHourBootstrap95:cost&&!boundary?interval(rows,'roi'):null}:{})};
}
function grouped(rows,keys,quotes=false){
 const groups=new Map();for(const row of rows){const values=keys.map(k=>row[k]),key=JSON.stringify(values);if(!groups.has(key))groups.set(key,{values,rows:[]});groups.get(key).rows.push(row);}
 return [...groups.values()].map(g=>({...Object.fromEntries(keys.map((k,i)=>[k,g.values[i]])),...metrics(g.rows,quotes)}));
}
export function reviewAssetTime(data){
 if(data?.schema!==1||data.kind!=='matchday-fifteen-paper'||!Number.isFinite(data.exportedAt)||!Array.isArray(data.records))throw Error('Expected dated original 15m forecast history');
 const ids=new Set();for(const r of data.records){if(ids.has(r.id))throw Error('Duplicate market identity');ids.add(r.id);}
 const versions=[...new Set(data.records.flatMap(r=>[r.modelVersion,...Object.keys(r.models||{}),...(r.blueObservations||[]).map(b=>b.modelVersion)]).filter(Boolean))].sort();
 const calibration=[],audits=[];
 for(const model of versions){const e=extract(data,model,stages);audits.push({model,...e.audit});for(const r of e.rows){const p=Math.max(r.p,1-r.p),band=bands.findIndex((lo,i)=>i<bands.length-1&&p>=lo&&p<bands[i+1]);calibration.push({...r,model,p,y:Number((r.p>=.5?1:0)===r.y),seconds:(r.window-r.at)/1000,confidenceBand:band<0?'invalid':`${bands[band]*100}–${bands[band+1]*100}%`});}}
 const entries=[],tracking=[];const exclusions={invalidSignals:0,at100Cents:0,pendingSignals:0,unconfirmedSignals:0},pending=[];
 for(const r of data.records){const seen=new Set();for(const cohort of r.blueObservations||[])for(const stage of ['first','final2m']){
  const b=cohort[stage];if(!b)continue;const key=[cohort.version,cohort.modelVersion,stage].join('|');if(seen.has(key)){exclusions.invalidSignals++;continue;}seen.add(key);
  const isolated={...r,blueObservations:[{version:cohort.version,modelVersion:cohort.modelVersion,[stage]:b}]},valid=c.MatchdayFifteenHistory.blueResults([isolated],data.exportedAt)[0];
  if(!valid?.recorded){exclusions.invalidSignals++;continue;}
  if(b.ask===1){exclusions.at100Cents++;continue;}
  if(!confirmed(r,data.exportedAt)){if(!r.outcome)exclusions.pendingSignals++;else exclusions.unconfirmedSignals++;pending.push({id:r.id,model:cohort.modelVersion,stage,asset:r.asset,ask:b.ask});continue;}
  const row={id:r.id,asset:r.asset,model:cohort.modelVersion,stage,timing:time(b.seconds),at:b.at,window:r.close,seconds:b.seconds,p:b.probability,y:Number(b.side===r.outcome.result),ask:b.ask,bid:b.bid,side:b.side,mode:b.mode};
  (b.mode==='ready'?entries:tracking).push(row);
 }}
 return {schema:1,exportedAt:data.exportedAt,detail:data.detail||'full-history',records:data.records.length,versions,stages,bands,audits,calibration:{byStage:grouped(calibration,['model','stage']),byAssetStage:grouped(calibration,['model','asset','stage']),byBand:grouped(calibration,['model','stage','confidenceBand']),high90:grouped(calibration.filter(r=>r.p>=.9),['model','stage']),high95ByAssetStage:grouped(calibration.filter(r=>r.p>=.95),['model','asset','stage'])},signals:{exclusions,pending,first:grouped(entries.filter(r=>r.stage==='first'),['model'],true),byTime:grouped(entries,['model','stage','timing'],true),byAsset:grouped(entries,['model','stage','asset'],true),byAssetTime:grouped(entries,['model','stage','asset','timing'],true),tracking:grouped(tracking,['model','stage'],true),rows:entries},productionChanged:false,notes:['Original fixed-stage observations only; checkpoints can be recorded up to 35 seconds after their threshold. Mean actual seconds is reported.','Each model and checkpoint stays separate. Stages share markets and assets share closing rounds; groups are not additive or independent. Hour-block bootstrap intervals are descriptive and may still understate serial dependence.','Signal returns use one contract at the original same-side recorded ask, held to confirmed binary settlement. Quotes are not fills; fees, slippage, depth and actual exit proceeds are unmeasured.','First Ready blue and later Ready blue in the last two minutes overlap and must not be added together. Tracking is not a new entry. 100-cent observations and unconfirmed outcomes are excluded from returns.','All-win/all-loss cells omit bootstrap intervals: resampling cannot infer unseen losses or wins.','Thin means fewer than 100 observations or 24 hourly blocks; it is a display flag, not a promotion gate or statistical power guarantee.','No weights fitted, no signals reconstructed and no live strategy/settings changed.']};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===fs.realpathSync(process.argv[1])){
 const [input,output]=process.argv.slice(2);if(!output)throw Error('Usage: node scripts/review-asset-time.js export.json NEW-result.json');
 const data=await readFifteenExport(input,{projectRecord:r=>({...comparisonRecord(r),blueObservations:r.blueObservations})});
 const result=reviewAssetTime(data),hash=createHash('sha256');for await(const chunk of fs.createReadStream(input))hash.update(chunk);
 result.source={sha256:hash.digest('hex'),bytes:fs.statSync(input).size};fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({exportedAt:new Date(result.exportedAt).toISOString(),records:result.records,versions:result.versions,high90:result.calibration.high90,blueFirst:result.signals.first,exclusions:result.signals.exclusions,productionChanged:false},null,2));
}
