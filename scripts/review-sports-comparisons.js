// Uses local exports only. No fitting, credentials, network or live update path.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {plan,extract,coverage,score,digest,canonical} from './lib/sports-research.js';
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
// Only score arithmetic may differ by a few browser/Node floating-point units.
// Hashes, source evidence, configuration, integer counts and decisions stay exact.
function sameScores(a,b){
 if(a===b)return true;
 if(typeof a==='number'&&typeof b==='number')return Number.isFinite(a)&&Number.isFinite(b)&&!Number.isInteger(a)&&!Number.isInteger(b)&&Math.abs(a-b)<=64*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b));
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameScores(a[k],b[k]));
}
export function calibrationBands(rows,p){
 const mean=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
 return p.stages.map(stage=>({stage,groups:['current','alternate'].map(model=>({model,bands:[[0,.6],[.6,.7],[.7,.8],[.8,.9],[.9,.95],[.95,1.000000001]].map(([minimum,maximum])=>{const a=rows.filter(r=>r.stage===stage&&r[model].probabilities&&Math.max(...r[model].probabilities)>=minimum&&Math.max(...r[model].probabilities)<maximum);return {minimum,maximum:Math.min(1,maximum),matches:a.length,dates:new Set(a.map(r=>r.day)).size,predicted:mean(a.map(r=>Math.max(...r[model].probabilities))),observed:mean(a.map(r=>Number(r[model].probabilities.indexOf(Math.max(...r[model].probabilities))===r.outcome.winner)))};})}))}));
}
export async function reviewSports(data,{diagnostic=false}={}){
 if(data.schema!==1||!Array.isArray(data.records)||!Number.isFinite(data.exportedAt))throw Error('Expected dated sports export');
 const reports=[];
 for(const p of plan.protocols){
  const state=data.sportsComparisons?.protocols?.[p.sport];
  if(!diagnostic&&state?.status!=='ready'){reports.push({sport:p.sport,status:state?.status||'unavailable',counts:state?.counts});continue;}
  let rows,result;
  if(diagnostic){({rows}=extract(data.records,p,{exportedAt:data.exportedAt}));result=score(rows,p);}
  else{
   const fingerprint=await digest({plan:plan.id,futureStartAtOrAfter:plan.futureStartAtOrAfter,sampling:plan.sampling,...p});
   if(state.experiment!==plan.id||state.fingerprint!==fingerprint||state.automaticPromotion!==false||state.productionChanged!==false||!Number.isFinite(state.completedAt)||state.completedAt>data.exportedAt||!Array.isArray(state.cohort))throw Error('Invalid sealed sports comparison');
   rows=state.cohort;
   if(await digest(rows)!==state.cohortSha256)throw Error('Sealed sports cohort changed');
   // The compact sealed evidence survives normal archive retention. Verify it
   // independently, then compare any still-retained source matches as well.
   const grouped=new Map();for(const row of rows){if(!grouped.has(row.id))grouped.set(row.id,{game:{id:row.id,sport:p.sport,start:new Date(row.start).toISOString()},snapshots:[],outcome:{...row.outcome,state:'verified',source:'Kalshi',scope:p.sport==='tennis'?'completed-match':'regulation',winner:p.sport==='soccer'?['home','draw','away'][row.outcome.winner]:row.outcome.winner}});const r=grouped.get(row.id);r.snapshots.push({at:row.at,modelVersion:p.modelVersion,forecast:row.evidence.forecast,inputs:row.evidence.inputs});}
   // firstAt can precede all selected anchors; retain the frozen boundary as a
   // separate eligibility check rather than pretending an anchor was first.
   for(const row of rows)if(row.firstAt<plan.futureStartAtOrAfter||row.start<plan.futureStartAtOrAfter)throw Error('Old match in prospective cohort');
   const replay=extract([...grouped.values()],p,{exportedAt:state.completedAt,futureStartAtOrAfter:plan.futureStartAtOrAfter}).rows;
   if(!same(replay.map(({firstAt,...r})=>r),rows.map(({firstAt,...r})=>r)))throw Error('Sealed sports evidence does not reproduce');
   const ids=new Set(rows.map(r=>r.id)),retained=data.records.filter(r=>ids.has(r.game?.id));
   if(retained.length){const actual=extract(retained,p,{exportedAt:state.completedAt,futureStartAtOrAfter:plan.futureStartAtOrAfter}).rows,byId=new Map(rows.map(r=>[r.id+'|'+r.stage,r]));for(const r of actual)if(!same(r,byId.get(r.id+'|'+r.stage)))throw Error('Retained sports source changed');for(const r of rows)if(retained.some(x=>x.game.id===r.id)&&!actual.some(x=>x.id===r.id&&x.stage===r.stage))throw Error('Retained sports source is missing');}
   const c=coverage(rows,p);if(!c.enough||!same(c.counts,state.counts))throw Error('Sports coverage gate failed');result=score(rows,p);if(!sameScores(result,state.result))throw Error('Saved sports scores do not match replay');
  }
  reports.push({sport:p.sport,status:diagnostic?'retrospective diagnostic':'ready',counts:coverage(rows,p).counts,result,calibration:['soccer','tennis'].includes(p.sport)?calibrationBands(rows,p):undefined,...(state?.cohortSha256?{cohortSha256:state.cohortSha256}:{})});
 }
 return {schema:1,experiment:plan.id,exportedAt:data.exportedAt,diagnostic,reports,automaticPromotion:false,productionChanged:false};
}
export function markdown(report){const f=n=>Number.isFinite(n)?n.toFixed(4):'—',lines=['# Sports comparison review','',`Source export: ${new Date(report.exportedAt).toISOString()}. Live weights unchanged.`,report.diagnostic?'Retrospective diagnostic; this does not count toward the new prospective comparison.':'Prospective reports are sealed once each coverage gate is met.','','| Sport / stage | Paired games | Current total MAE | Baseline total MAE | Current Brier | T=1.2 Brier |','| --- | ---: | ---: | ---: | ---: | ---: |'];for(const r of report.reports){if(!r.result){lines.push(`| ${r.sport} · ${r.status} | ${r.counts?.matches??0} | — | — | — | — |`);continue;}for(const s of r.result.stages)lines.push(`| ${r.sport} / ${s.stage} | ${s.current.matches} | ${f(s.current.totalMAE)} | ${f(s.alternate.totalMAE)} | ${f(s.current.brier)} | ${f(s.alternate.brier)} |`);}lines.push('','Lower error is better. Tennis uses binary Brier; soccer uses three-outcome Brier. Do not compare scores across sports or pool overlapping stages. Hockey baseline removes the live-stat adjustment; soccer and football use raw scoring pace. The probability alternative only softens the saved probabilities, not injury/lineup models.','', 'Primary stages and coverage gates were frozen before prospective collection. Bootstrap differences cluster games by New York date, and football also by week. Few weeks or selected leagues still limit conclusions. No trading returns or calibrated total ranges are established.');return lines.join('\n')+'\n';}
if(process.argv[1]&&fileURLToPath(import.meta.url)===fs.realpathSync(process.argv[1])){const [input,output,flag]=process.argv.slice(2);if(!output)throw Error('Usage: node scripts/review-sports-comparisons.js export.json report.md [--diagnostic]');if(flag&&flag!=='--diagnostic')throw Error('Unknown option');const report=await reviewSports(JSON.parse(fs.readFileSync(input,'utf8')),{diagnostic:flag==='--diagnostic'});fs.writeFileSync(output,markdown(report));fs.writeFileSync(output.replace(/\.md$/,'')+'.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.reports.map(r=>({sport:r.sport,status:r.status,counts:r.counts,primary:r.result?.stages.find(s=>s.stage===r.result.primary)})),null,2));}
