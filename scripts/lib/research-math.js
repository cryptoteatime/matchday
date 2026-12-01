import fs from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../../extension/research-math.js',import.meta.url),'utf8'),context);
export const {temperature,confirmed,extract,metrics,paired,coverage,checkCandidate}=context.MatchdayResearchMath;
