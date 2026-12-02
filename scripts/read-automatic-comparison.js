// Validate and summarize the extension's sealed comparison. Never fits or promotes.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {extract,checkCandidate,coverage} from './lib/research-math.js';
import {readFifteenExport} from './lib/read-fifteen-export.js';
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
// Browser and Node Math implementations can differ by a few floating-point
// units. Keep cohort/config hashes, counts, decisions and structure exact.
function sameScores(a,b){
 if(a===b)return true;
 if(typeof a==='number'&&typeof b==='number')return Number.isFinite(a)&&Number.isFinite(b)&&!Number.isInteger(a)&&!Number.isInteger(b)&&Math.abs(a-b)<=64*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b));
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameScores(a[k],b[k]));
}
export function readAutomaticComparison(data,candidate){
 const state=data?.summary?.comparison;if(!state||state.status!=='ready')return {status:state?.status||'unavailable',counts:state?.counts||null};
 if(state.experiment!==candidate.experiment||state.fingerprint!==digest(candidate)||state.automaticPromotion!==false||state.productionChanged!==false||!Number.isFinite(state.completedAt)||state.completedAt>data.exportedAt)throw Error('Invalid sealed comparison');
 const sealed=state.cohortRecords;
 if(sealed!==undefined&&!Array.isArray(sealed))throw Error('Invalid sealed comparison evidence');
 const snapshot={...data,records:sealed||data.records,exportedAt:state.completedAt},rows=extract(snapshot,candidate.modelVersion,[30,60,120,300,600]).rows.filter(r=>r.open>=candidate.futureOpenAtOrAfter);
 if(digest(rows)!==state.cohortSha256)throw Error('Saved comparison cohort is missing or changed');
 if(sealed){
  const ids=new Set(sealed.map(r=>r.id)),retained=data.records.filter(r=>ids.has(r.id));
  const actual=extract({...snapshot,records:retained},candidate.modelVersion,[30,60,120,300,600]).rows.filter(r=>r.open>=candidate.futureOpenAtOrAfter),present=new Set(retained.map(r=>r.id));
  if(digest(actual)!==digest(rows.filter(r=>present.has(r.id))))throw Error('Retained comparison source changed');
 }
 const replay=checkCandidate(snapshot,candidate),{audit:replayAudit,...scoredReplay}=replay,{audit:storedAudit,...scoredStored}=state.result;
 if(!sameScores(scoredReplay,scoredStored)||JSON.stringify(canonical(coverage(rows,candidate).counts))!==JSON.stringify(canonical(state.counts)))throw Error('Saved comparison does not match replay');
 const assetCounts={};for(const r of rows.filter(r=>r.stage===120))assetCounts[r.asset]=(assetCounts[r.asset]||0)+1;
 const time=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',dateStyle:'medium',timeStyle:'short'}).format(state.completedAt),fmt=n=>Number.isFinite(n)?n.toFixed(5):'—';
 const table=replay.stages.map(s=>`| ${s.stage}s | ${s.current.markets} / ${s.current.windows} | ${fmt(s.current.brier)} | ${fmt(s.candidate.brier)} | ${fmt(s.current.logLoss)} | ${fmt(s.candidate.logLoss)} |`).join('\n');
 return {status:'ready',cohortSha256:state.cohortSha256,markdown:`# Automatic 15m comparison\n\nCompleted ${time} America/New_York. **Live weights unchanged; review required.**\n\nThe frozen T=${candidate.temperature} candidate was compared with ${candidate.modelVersion} on ${state.counts.windows} new closing windows across ${state.counts.newYorkCalendarDays} New York calendar days (${state.counts.hourBlocks} hour blocks). No parameters were selected using these outcomes.\n\n${replay.eligibleForFurtherReview?'The predeclared score checks passed. This is a candidate for review, not approval to deploy.':'The predeclared score checks did not all pass. Keep this candidate offline.'}\n\n| Checkpoint | Markets / windows | Current Brier | Candidate Brier | Current log loss | Candidate log loss |\n| --- | ---: | ---: | ---: | ---: | ---: |\n${table}\n\nLower scores are better. Windows and stages overlap; they are not independent samples. The saved result includes close-window and hour-block bootstrap intervals. Primary-stage asset counts: ${Object.entries(assetCounts).sort().map(([asset,n])=>asset+' '+n).join(', ')}. Inspect Brent/WTI coverage before drawing conclusions about energy markets.\n\nThis compares the frozen probability adjustment only. The raw-window prototype needs its own outcome validation. The archive's selected forecasts do not establish actual entry profitability.\n\nExperiment: ${candidate.experiment}. Cohort SHA-256: ${state.cohortSha256}. The exported archive was replayed against its original completion time and matched the sealed scored result.\n`};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===fs.realpathSync(process.argv[1])){
 const [input,output]=process.argv.slice(2);if(!output)throw Error('Usage: node scripts/read-automatic-comparison.js export.json report.md');
 const data=await readFifteenExport(input),candidate=JSON.parse(fs.readFileSync(new URL('../reports/fifteen-calibration-candidate-1.json',import.meta.url),'utf8')),review=readAutomaticComparison(data,candidate);
 if(review.status==='ready')fs.writeFileSync(output,review.markdown);console.log(JSON.stringify({status:review.status,cohortSha256:review.cohortSha256,counts:review.counts,productionChanged:false}));
}
