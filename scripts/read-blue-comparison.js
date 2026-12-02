// Replays a completed, frozen prospective timing cohort; never fits or promotes.
import fs from 'node:fs';import vm from 'node:vm';import {webcrypto} from 'node:crypto';import {fileURLToPath} from 'node:url';
import {readFifteenExport} from './lib/read-fifteen-export.js';
const context=vm.createContext({crypto:webcrypto,TextEncoder});vm.runInContext(fs.readFileSync(new URL('../src/blue-review.js',import.meta.url),'utf8'),context);const api=context.MatchdayBlueReview;
export async function readBlueComparison(data,plan=api.PLAN){
 const s=data?.summary?.blueComparison;if(s?.status!=='ready')return {status:s?.status||'unavailable',counts:s?.counts||null,automaticPromotion:false,productionChanged:false};
 if(data.schema!==1||data.kind!=='matchday-fifteen-paper'||!Array.isArray(data.records)||!Number.isFinite(data.exportedAt)||s.completedAt>data.exportedAt||!Array.isArray(s.cohortRecords))throw Error('Blue comparison source unavailable');
 const rows=await api.replay(s,s.cohortRecords,plan),ids=new Set(rows.map(r=>r.id)),retained=data.records.filter(r=>ids.has(r.id)),actual=api.extract(retained,plan,s.completedAt).rows,present=new Set(retained.map(r=>r.id));
 if(await api.digest(actual)!==await api.digest(rows.filter(r=>present.has(r.id))))throw Error('Retained blue comparison source changed');
 return {status:'ready',experiment:s.experiment,completedAt:s.completedAt,cohortSha256:s.cohortSha256,counts:s.counts,result:s.result,automaticPromotion:false,productionChanged:false};
}
if(process.argv[1]&&fs.existsSync(process.argv[1])&&fileURLToPath(import.meta.url)===fs.realpathSync(process.argv[1])){
 const [input,output]=process.argv.slice(2);if(!input)throw Error('Usage: node scripts/read-blue-comparison.js history.json [comparison.json]');
 const data=await readFifteenExport(input,{projectRecord:r=>({id:r.id,asset:r.asset,open:r.open,close:r.close,outcome:r.outcome,blueObservations:r.blueObservations})}),result=await readBlueComparison(data);if(output)fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(result));
}
