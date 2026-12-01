import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const context=vm.createContext({crypto:webcrypto,TextEncoder});
for(const name of ['prediction-log.js','sports-research-plan.js','sports-research.js'])vm.runInContext(fs.readFileSync(new URL('../../extension/'+name,import.meta.url),'utf8'),context);
export const plan=JSON.parse(JSON.stringify(context.MatchdaySportsResearchPlan));
export const {extract,coverage,score,digest,canonical}=context.MatchdaySportsResearch;
