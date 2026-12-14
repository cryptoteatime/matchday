// Shared offline/background math; never provider requests or runtime settings writes.
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {readFifteenExport} from './lib/read-fifteen-export.js';
const c=vm.createContext({});
for(const name of ['blue-indicator-plan.js','fifteen-research.js','fifteen-history.js','blue-indicator-math.js'])vm.runInContext(fs.readFileSync(new URL('../src/'+name,import.meta.url),'utf8'),c);
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const sha=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
export const PLAN=c.MatchdayBlueIndicatorPlan;
export const projectBlueRecord=c.MatchdayBlueIndicatorMath.projectBlueRecord;
export const warningFlags=(...args)=>JSON.parse(JSON.stringify(c.MatchdayBlueIndicatorMath.warningFlags(...args)));
export const reviewBlueIndicators=data=>JSON.parse(JSON.stringify(c.MatchdayBlueIndicatorMath.reviewBlueIndicators(data,sha)));
if(process.argv[1]&&fs.existsSync(process.argv[1])&&fileURLToPath(import.meta.url)===fs.realpathSync(process.argv[1])){
 const [input,output]=process.argv.slice(2);if(!output)throw Error('Usage: node scripts/review-blue-indicators.js export-checks.json NEW-report.json');
 const data=await readFifteenExport(input,{projectRecord:projectBlueRecord}),result=reviewBlueIndicators(data),hash=createHash('sha256');for await(const chunk of fs.createReadStream(input))hash.update(chunk);result.source={sha256:hash.digest('hex'),bytes:fs.statSync(input).size};
 fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});console.log(JSON.stringify({experiment:result.experiment,audit:result.audit,cohorts:result.cohorts.map(({model,timing,status,observed,mature,selected,pendingResults})=>({model,timing,status,observed,mature,selected,pendingResults})),productionChanged:false}));
}
