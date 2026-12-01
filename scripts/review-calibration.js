import fs from 'node:fs';
import {mergeExports,forwardSplit,metrics,temperature,anchor} from './evaluate-predictions.js';
const [input,output]=process.argv.slice(2);
if(!input||!output)throw Error('Usage: node scripts/review-calibration.js sports-export.json output.json');
const experiment=JSON.parse(fs.readFileSync(new URL('../reports/prediction-experiment-1.json',import.meta.url),'utf8'));
const data=JSON.parse(fs.readFileSync(input,'utf8')),merged=mergeExports([data]),groups=new Map();
for(const row of merged.records){
 if(row.outcome?.state!=='verified')continue;
 const valid=row.snapshots.filter(s=>Number.isFinite(s.at)&&s.at<row.outcome.at&&s.forecast?.scope===row.outcome.scope&&(Number.isFinite(s.forecast.first)||s.forecast.probabilities));
 const selected=new Set();
 for(const s of valid)for(const stage of ['first',anchor(row,s)]){
  if(!stage||!['tennis','soccer'].includes(row.game.sport))continue;
  const key=[row.game.sport,s.modelVersion,stage].join(' | ');if(selected.has(key))continue;selected.add(key);
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push({at:s.at,firstAt:valid[0].at,forecast:s.forecast,outcome:row.outcome});
 }
}
const result={experiment,exportedAt:data.exportedAt,groups:[]};
for(const [group,samples] of groups){
 const split=forwardSplit(samples,Date.parse(experiment.cutoff));
 const ranked=experiment.parameters.temperatures.map(t=>({temperature:t,development:metrics(split.development,s=>temperature(s.forecast,t))})).sort((a,b)=>(a.development.probabilities.brier??Infinity)-(b.development.probabilities.brier??Infinity));
 const enough=split.development.length>=experiment.minimumDevelopmentGames&&split.holdout.length>=experiment.minimumHoldoutGames,chosen=enough?ranked[0]:null;
 result.groups.push({group,developmentGames:split.development.length,holdoutGames:split.holdout.length,overlapExcluded:split.overlap,candidate:chosen?{temperature:chosen.temperature,developmentBrier:chosen.development.probabilities.brier,holdout:metrics(split.holdout,s=>temperature(s.forecast,chosen.temperature)),holdoutCurrent:metrics(split.holdout)}:null});
}
result.notes=['Original frozen cutoff and temperature grid retained. Candidate selected on development only, never holdout.','One game per model and stage. Cohorts overlap; do not pool them as independent games.','This is an offline diagnostic. No production weights changed. A held-out improvement still requires independent future confirmation.'];
fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');
for(const r of result.groups)console.log(JSON.stringify({group:r.group,development:r.developmentGames,holdout:r.holdoutGames,temperature:r.candidate?.temperature,candidateBrier:r.candidate?.holdout.probabilities.brier,currentBrier:r.candidate?.holdoutCurrent.probabilities.brier}));
