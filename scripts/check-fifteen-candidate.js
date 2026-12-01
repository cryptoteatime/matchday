// Score the frozen offline candidate on wholly future rounds. Never fits weights.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {hash} from './audit-fifteen-calibration.js';
export {checkCandidate} from './lib/research-math.js';
import {checkCandidate} from './lib/research-math.js';
if(process.argv[1]&&fileURLToPath(import.meta.url)===fs.realpathSync(process.argv[1])){
 const [input,candidatePath,output]=process.argv.slice(2);if(!output)throw Error('Usage: node scripts/check-fifteen-candidate.js export.json frozen-candidate.json output.json');
 const raw=fs.readFileSync(input,'utf8'),frozen=fs.readFileSync(candidatePath,'utf8'),result=checkCandidate(JSON.parse(raw),JSON.parse(frozen));result.sources={exportSha256:hash(raw),candidateSha256:hash(frozen)};fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({checks:result.checks,eligibleForFurtherReview:result.eligibleForFurtherReview,productionChanged:false}));
}
