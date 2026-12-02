// Prospective actual-sidebar blue observations only. No reconstructed historical signals.
import fs from 'node:fs';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {readFifteenExport} from './lib/read-fifteen-export.js';
const c=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../src/fifteen-history.js',import.meta.url),'utf8'),c);
export function reviewBlue(data){
 if(data?.schema!==1||data.kind!=='matchday-fifteen-paper'||!Number.isFinite(data.exportedAt)||!Array.isArray(data.records))throw Error('Expected dated 15m history');
 const ids=new Set();for(const r of data.records){if(ids.has(r.id))throw Error('Duplicate market identity');ids.add(r.id);}
 return {exportedAt:data.exportedAt,records:data.records.length,cohorts:c.MatchdayFifteenHistory.blueResults(data.records,data.exportedAt),productionChanged:false,notes:['First = first recorded confirmed Ready blue; final2m = first recorded fresh blue with 0–120 seconds left, including separately counted Tracking observations.','Recorded while the sidebar watchlist is active, regardless of sport, asset search or list filter. Gaps before recording began or while the sidebar was closed are not reconstructed.','Displayed asks are observations, not fills. Cohorts overlap and assets sharing settlement windows are correlated. Only confirmed Kalshi outcomes enter win-rate denominators.']};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===fs.realpathSync(process.argv[1])){
 const [input,output]=process.argv.slice(2);if(!input)throw Error('Usage: node scripts/review-blue.js history.json [report.json]');
 const data=await readFifteenExport(input,{projectRecord:r=>({id:r.id,asset:r.asset,open:r.open,close:r.close,outcome:r.outcome,blueObservations:r.blueObservations})}),result=reviewBlue(data);
 if(output)fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(result));
}
