import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const tennisSource=fs.readFileSync(path.join(root,'extension/tennis.js'),'utf8');
const context=vm.createContext({});vm.runInContext(tennisSource,context);
vm.runInContext(fs.readFileSync(path.join(root,'extension/prediction-log.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'extension/sports.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'extension/hockey-model.js'),'utf8'),context);
const tennis=context.MatchdayTennis;
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
const clip=p=>Math.max(1e-9,Math.min(1-1e-9,p));
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export const EXPERIMENT={id:'initial-baselines-1',temperatures:[.85,1,1.2,1.5],totalBlends:[0,.25,.5,.75,1],minimumDevelopmentGames:30,minimumHoldoutGames:30};

// Export files can overlap. A game contributes once, irrespective of the
// number of polls or copies exported. Conflicting evidence excludes the game.
export function mergeExports(exports){
  const records=new Map(),conflicts=new Set();let duplicateSnapshots=0;
  for(const data of exports){
    if(data.schema!==1||!Array.isArray(data.records))throw Error('Expected a schema 1 Matchday prediction export');
    for(const row of data.records){
      if(!row.game?.id||!Array.isArray(row.snapshots))continue;
      let current=records.get(row.game.id);
      if(!current){current={game:row.game,competitors:row.competitors,snapshots:new Map(),outcome:null};records.set(row.game.id,current);}
      if(current.game.sport!==row.game.sport)conflicts.add(row.game.id);
      if(row.outcome){
        const outcomeKey=o=>JSON.stringify([o.state,o.scope,o.winner,o.total,o.sets]);
        if(current.outcome&&outcomeKey(current.outcome)!==outcomeKey(row.outcome))conflicts.add(row.game.id);
        else if(!current.outcome||row.outcome.at<current.outcome.at)current.outcome=row.outcome;
      }
      for(const s of row.snapshots){
        const key=[s.at,s.modelVersion,s.origin].join('|'),old=current.snapshots.get(key);
        if(old){duplicateSnapshots++;if(!same(old.forecast,s.forecast)||!same(old.inputs,s.inputs))conflicts.add(row.game.id);}
        else current.snapshots.set(key,s);
      }
    }
  }
  return {records:[...records].filter(([id])=>!conflicts.has(id)).map(([,r])=>({...r,snapshots:[...r.snapshots.values()].sort((a,b)=>a.at-b.at||String(a.origin).localeCompare(String(b.origin)))})),conflictingGames:[...conflicts],duplicateSnapshots};
}
export function phase(row,s){
  return context.MatchdayPredictionLog.stagePhase(row.game,s);
}
export const anchor=(row,s)=>context.MatchdayPredictionLog.stageAnchor(row.game,s);
function vector(f){return finite(f?.first)&&f.first>=0&&f.first<=1?[f.first,1-f.first]:f?.probabilities&&['home','draw','away'].every(k=>finite(f.probabilities[k])&&f.probabilities[k]>=0&&f.probabilities[k]<=1)&&Math.abs(Object.values(f.probabilities).reduce((a,b)=>a+b)-1)<1e-6?['home','draw','away'].map(k=>f.probabilities[k]):null;}
function outcomeIndex(outcome,length){return length===2?[0,1].includes(outcome.winner)?outcome.winner:null:['home','draw','away'].indexOf(outcome.winner);}
export function metrics(samples,select){
  const primary=!select;select||=(s=>s.forecast);const total=[],probability=[],intervals=[];
  for(const row of samples){
    const f=select(row);if(!f)continue;
    if(finite(f.total)&&finite(row.outcome.total))total.push(f.total-row.outcome.total);
    const interval=f.range||(primary?row.rangeReplay:null);
    if(interval&&finite(row.outcome.total)&&Number.isInteger(interval.lower)&&Number.isInteger(interval.upper)&&interval.lower>=0&&interval.upper>=interval.lower&&finite(interval.level)&&interval.level>0&&interval.level<1)intervals.push({covered:row.outcome.total>=interval.lower&&row.outcome.total<=interval.upper,width:interval.upper-interval.lower,level:interval.level,replayed:!f.range});
    const p=vector(f),winner=p?outcomeIndex(row.outcome,p.length):null;
    if(!p||winner===null||winner<0)continue;
    const first=p.length===2,loss=first?(p[0]-(winner===0?1:0))**2:p.reduce((s,v,i)=>s+(v-(i===winner?1:0))**2,0),favorite=p.indexOf(Math.max(...p));
    probability.push({brier:loss,logLoss:-Math.log(clip(p[winner])),confidence:p[favorite],won:favorite===winner});
  }
  const calibration=Array.from({length:10},(_,i)=>{
    const group=probability.filter(p=>Math.min(9,Math.floor(p.confidence*10))===i);
    return {range:[i/10,(i+1)/10],matches:group.length,meanPrediction:mean(group.map(p=>p.confidence)),observedRate:mean(group.map(p=>Number(p.won)))};
  }).filter(b=>b.matches);
  return {matches:samples.length,totals:{matches:total.length,mae:mean(total.map(Math.abs)),bias:mean(total),rmse:total.length?Math.sqrt(mean(total.map(e=>e*e))):null},probabilities:{matches:probability.length,favoriteWins:probability.filter(p=>p.won).length,favoriteAccuracy:mean(probability.map(p=>Number(p.won))),brier:mean(probability.map(p=>p.brier)),logLoss:mean(probability.map(p=>p.logLoss)),calibration},intervals:{matches:intervals.length,coverage:mean(intervals.map(r=>Number(r.covered))),meanWidth:mean(intervals.map(r=>r.width)),nominalLevel:mean(intervals.map(r=>r.level)),recorded:intervals.filter(r=>!r.replayed).length,replayed:intervals.filter(r=>r.replayed).length}};
}
function coverage(s){return [s.inputs?.servicePointSample>0?'serve-data':null,s.inputs?.historyUsed||finite(s.inputs?.history?.home)&&finite(s.inputs?.history?.away)?'history':null,s.inputs?.used?.length?'match-stats':null].filter(Boolean).join('+')||'score-only';}
function replay(row,s){
  if(row.game.sport==='hockey'&&s.modelVersion==='hockey-1'){
    const i=s.inputs,g={sport:'hockey',live:true,total:i.total,homeScore:i.homeScore,awayScore:i.awayScore,remaining:i.remainingSeconds,receivedAt:i.receivedAt,scoringPrior:i.history};
    const base=context.MatchdaySports.scoringPace(g,undefined,s.at);if(!base||!finite(s.forecast.baselineTotal)||Math.abs(base.projected-s.forecast.baselineTotal)>1e-12)return {ok:false};
    const estimate=context.MatchdayHockeyModel.project({...g,hockeyLive:i.hockey},base,s.at);
    return estimate&&Math.abs(estimate.projected-s.forecast.total)<1e-12?{ok:true,withoutHockey:{total:base.projected}}:{ok:false};
  }
  if(row.game.sport!=='tennis'||s.modelVersion!=='tennis-1'||!s.inputs?.board)return null;
  const b={...s.inputs.board,id:row.game.id,format:s.forecast.format,prior:s.inputs.historyUsed&&s.inputs.historicalServe?{serve:s.inputs.historicalServe}:null};
  let original;try{original=tennis.estimate(b);}catch{return {ok:false};}
  if(!finite(original.probability)||Math.abs(original.probability-s.forecast.first)>1e-12)return {ok:false};
  const scoreOnly=tennis.estimate({...b,prior:null,counts:b.counts.map(c=>({...c,won:null,lost:null}))});
  const noHistory=tennis.estimate({...b,prior:null});
  return {ok:true,scoreOnly:finite(scoreOnly.probability)?{first:scoreOnly.probability}:null,noHistory:finite(noHistory.probability)?{first:noHistory.probability}:null};
}
export function temperature(f,t){const p=vector(f);if(!p)return null;const powers=p.map(v=>clip(v)**(1/t)),sum=powers.reduce((a,b)=>a+b);return p.length===2?{first:powers[0]/sum}:{probabilities:Object.fromEntries(['home','draw','away'].map((k,i)=>[k,powers[i]/sum]))};}
function paceBaseline(row,s){
  const i=s.inputs||{},duration=row.game.sport==='soccer'?90:60,elapsed=i.elapsedMinutes??(finite(i.remainingSeconds)?duration-i.remainingSeconds/60:null),end=i.forecastEnd??duration;
  return finite(i.total)&&finite(elapsed)&&elapsed>0&&finite(end)&&end>=elapsed?{total:Math.max(i.total,i.total/elapsed*end)}:null;
}
// Both splits use complete games. Development labels must have been known at
// the cutoff, and holdout games must have no earlier saved forecast.
export function forwardSplit(samples,cutoff){
  if(!finite(cutoff))return {development:[],holdout:[],overlap:0};
  return {development:samples.filter(s=>s.at<cutoff&&s.outcome.at<cutoff),holdout:samples.filter(s=>s.firstAt>=cutoff),overlap:samples.filter(s=>s.firstAt<cutoff&&s.outcome.at>=cutoff).length};
}
function candidates(rows){
  const defs=rows[0]?.forecast.kind==='winner'?EXPERIMENT.temperatures.map(t=>({name:`temperature-${t}`,predict:r=>temperature(r.forecast,t)})):EXPERIMENT.totalBlends.map(w=>({name:`total-model-weight-${w}`,predict:r=>r.baselines.pace?{total:w*r.forecast.total+(1-w)*r.baselines.pace.total}:null}));
  return defs;
}
export function analyze(exports,{cutoff=null}={}){
  const merged=mergeExports(exports),first=[],byPhase=new Map(),byAnchor=new Map(),byModel=new Map();let invalidSnapshots=0,replayed=0,replayMismatches=0;
  for(const row of merged.records){
    if(row.outcome?.state!=='verified'||!finite(row.outcome.at))continue;
    const valid=row.snapshots.filter(s=>finite(s.at)&&s.at<row.outcome.at&&s.forecast?.scope===row.outcome.scope&&(finite(s.forecast.total)&&s.forecast.total>=0||vector(s.forecast)));
    invalidSnapshots+=row.snapshots.length-valid.length;
    for(const s of valid){
      const groupPhase=phase(row,s),key=row.game.id+'|'+s.modelVersion+'|'+groupPhase,stage=anchor(row,s),anchorKey=stage?row.game.id+'|'+s.modelVersion+'|'+stage:null,firstForGame=s===valid[0];if(!firstForGame&&byPhase.has(key)&&(!anchorKey||byAnchor.has(anchorKey)))continue;
      const reproduced=replay(row,s);if(reproduced){replayed++;if(!reproduced.ok)replayMismatches++;}
      const sample={id:row.game.id,sport:row.game.sport,league:row.game.league,modelVersion:s.modelVersion,phase:groupPhase,coverage:coverage(s),format:s.forecast.format||null,at:s.at,firstAt:valid[0].at,forecast:s.forecast,outcome:row.outcome,baselines:{pace:paceBaseline(row,s),scoreOnly:reproduced?.ok?reproduced.scoreOnly:null,noHistory:reproduced?.ok?reproduced.noHistory:null,withoutHockey:reproduced?.ok?reproduced.withoutHockey:null,noMoreScoring:finite(s.inputs?.total)?{total:s.inputs.total}:null}};
      sample.anchor=stage;sample.rangeReplay=s.forecast.range?null:context.MatchdaySports.totalRange(row.game.sport,s.inputs?.total,s.forecast.total);
      if(firstForGame)first.push(sample);const modelKey=row.game.id+'|'+s.modelVersion;if(!byModel.has(modelKey))byModel.set(modelKey,sample);if(!byPhase.has(key))byPhase.set(key,sample);if(anchorKey&&!byAnchor.has(anchorKey))byAnchor.set(anchorKey,sample);
    }
  }
  function groups(samples,parts){const groups=new Map();for(const s of samples){const key=parts.map(k=>s[k]).join(' | ');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(s);}return [...groups].map(([group,rows])=>({group,...metrics(rows)}));}
  const stageGroups=new Map();for(const sample of byAnchor.values()){const key=[sample.sport,sample.modelVersion,sample.anchor].join(' | ');if(!stageGroups.has(key))stageGroups.set(key,[]);stageGroups.get(key).push(sample);}
  const stageComparisons=[...stageGroups].map(([group,rows])=>{const baseline=rows[0].sport==='tennis'?'scoreOnly':rows[0].modelVersion==='hockey-1'?'withoutHockey':'pace',paired=rows.filter(r=>r.baselines[baseline]);return {group,baseline,matchedGames:paired.length,live:metrics(paired),comparison:metrics(paired,r=>r.baselines[baseline])};});
  const comparisons=[];
  for(const key of [...new Set([...byModel.values()].map(s=>s.sport+' | '+s.modelVersion))]){
    const rows=[...byModel.values()].filter(s=>s.sport+' | '+s.modelVersion===key),paired={};
    for(const name of ['scoreOnly','noHistory','pace','noMoreScoring','withoutHockey']){
      const eligible=rows.filter(r=>r.baselines[name]);if(eligible.length)paired[name]={live:metrics(eligible),baseline:metrics(eligible,r=>r.baselines[name])};
    }
    const split=forwardSplit(rows,cutoff),defs=candidates(rows),ready=split.development.length>=EXPERIMENT.minimumDevelopmentGames&&split.holdout.length>=EXPERIMENT.minimumHoldoutGames;
    // Candidate weights are ranked on development only. Holdout outcomes never
    // choose a candidate, and this command never installs or promotes weights.
    const ranked=defs.map(d=>({definition:d,score:metrics(split.development,d.predict)})).filter(r=>r.score.probabilities.matches===split.development.length||r.score.totals.matches===split.development.length).sort((a,b)=>(a.score.probabilities.brier??a.score.totals.mae??Infinity)-(b.score.probabilities.brier??b.score.totals.mae??Infinity));
    const selected=ready?ranked[0]:null;
    comparisons.push({group:key,paired,developmentGames:split.development.length,holdoutGames:split.holdout.length,overlappingGamesExcluded:split.overlap,tuningStatus:selected?'candidate evaluated; requires review and independent future confirmation':'collecting; insufficient forward holdout evidence',candidate:selected?{name:selected.definition.name,development:selected.score,holdout:metrics(split.holdout,selected.definition.predict),holdoutLive:metrics(split.holdout)}:null});
  }
  return {generatedAt:new Date().toISOString(),experiment:EXPERIMENT,sourceHash:createHash('sha256').update(tennisSource).digest('hex'),cutoff:finite(cutoff)?new Date(cutoff).toISOString():null,counts:{games:merged.records.length,snapshots:merged.records.reduce((n,r)=>n+r.snapshots.length,0),verifiedGames:merged.records.filter(r=>r.outcome?.state==='verified').length,pendingGames:merged.records.filter(r=>!r.outcome).length,excludedGames:merged.records.filter(r=>r.outcome?.state==='excluded').length,duplicateSnapshots:merged.duplicateSnapshots,conflictingGames:merged.conflictingGames,invalidSnapshots,replayed,replayMismatches},firstPerGame:groups(first,['sport','modelVersion']),firstPerModel:groups([...byModel.values()],['sport','modelVersion']),phase:groups([...byPhase.values()],['sport','modelVersion','phase']),standardizedStages:groups([...byAnchor.values()],['sport','modelVersion','anchor']),stageComparisons,coverage:groups(first,['sport','modelVersion','coverage']),formats:groups(first,['sport','modelVersion','format']),leagues:groups(first,['sport','modelVersion','league']),comparisons,notes:['Exploratory diagnostics; small selected live cohorts do not establish general accuracy.','One earliest retained eligible forecast per game per main metric. Historical trimming can remove earlier observations; exports do not reconstruct them.','Fixed-minute anchors accept the first observation from the target minute up to, but excluding, two minutes later. Tennis anchors use the first observation at 0, 4, 8 or 12 combined games in each set. Games can appear at multiple stages; those rows are correlated, never independent pooled samples.','Goal ranges use central 80% Poisson remaining-goal scenarios. Missing historical ranges are replayed from original saved totals/projections and labeled replayed; they were not displayed forecasts. These do not quantify parameter, feed or clock uncertainty.','Brier scores use the binary convention for tennis and sum-of-three-squares convention for soccer. Compare within the same sport.','Calibration bins describe predicted favorites, with sample counts; more late-stage winners do not validate early-stage forecasts.','Replayed baselines use the recorded contemporaneous inputs only; replay mismatches exclude those comparator values.','This evaluator never changes live weights. First-per-model cohorts can overlap by game and must not be pooled. No market prices, settlement or returns are evaluated.']};
}
export function markdown(report){
 const lines=['# Recorded prediction evaluation','',`Generated ${report.generatedAt}`,`Games: ${report.counts.games}; saved snapshots: ${report.counts.snapshots}; verified outcomes: ${report.counts.verifiedGames}; pending: ${report.counts.pendingGames}.`,'','## First saved forecast per match','','| Model | Games | Total MAE | Probability Brier |','| --- | ---: | ---: | ---: |'];
 const fmt=n=>finite(n)?n.toFixed(4):'—',cell=s=>String(s).replaceAll('|',' / ').replaceAll('\n',' ');for(const r of report.firstPerGame)lines.push(`| ${cell(r.group)} | ${r.matches} | ${fmt(r.totals.mae)} | ${fmt(r.probabilities.brier)} |`);
 for(const r of report.firstPerModel||[])if(!report.firstPerGame.some(g=>g.group===r.group&&g.matches===r.matches))lines.push(`\nFirst per model: ${cell(r.group)} · ${r.matches} games · total MAE ${fmt(r.totals.mae)} · Brier ${fmt(r.probabilities.brier)} (may overlap games above).`);
 lines.push('','## Paired baselines','','| Model | Baseline | Matched games | Live total MAE | Baseline total MAE | Live Brier | Baseline Brier |','| --- | --- | ---: | ---: | ---: | ---: | ---: |');
 for(const c of report.comparisons)for(const [name,p] of Object.entries(c.paired))lines.push(`| ${cell(c.group)} | ${name} | ${p.live.matches} | ${fmt(p.live.totals.mae)} | ${fmt(p.baseline.totals.mae)} | ${fmt(p.live.probabilities.brier)} | ${fmt(p.baseline.probabilities.brier)} |`);
 lines.push('','## Fixed-stage comparisons','','| Model / stage | Games | Total MAE | Probability Brier |','| --- | ---: | ---: | ---: |');
 for(const r of report.standardizedStages||[])lines.push(`| ${cell(r.group)} | ${r.matches} | ${fmt(r.totals.mae)} | ${fmt(r.probabilities.brier)} |`);
 lines.push('','## Paired fixed-stage baselines','','| Model / stage | Paired games | Metric | Model | Baseline |','| --- | ---: | --- | ---: | ---: |');
 for(const r of report.stageComparisons||[]){const probability=r.baseline==='scoreOnly';lines.push(`| ${cell(r.group)} | ${r.matchedGames} | ${probability?'Brier':'Total MAE'} | ${fmt(probability?r.live.probabilities.brier:r.live.totals.mae)} | ${fmt(probability?r.comparison.probabilities.brier:r.comparison.totals.mae)} |`);}
 lines.push('','## Goal-range diagnostics','','| Model | Games | Outcomes inside range | Mean range width | Recorded / replayed |','| --- | ---: | ---: | ---: | --- |');
 for(const r of report.firstPerGame.filter(r=>r.intervals?.matches))lines.push(`| ${cell(r.group)} | ${r.intervals.matches} | ${(r.intervals.coverage*100).toFixed(1)}% | ${fmt(r.intervals.meanWidth)} goals | ${r.intervals.recorded} / ${r.intervals.replayed} |`);
 lines.push('','## Evidence limits','','- '+report.notes.join('\n- '),'',`Replay checks: ${report.counts.replayed}; mismatches: ${report.counts.replayMismatches}.`,`Forward cutoff: ${report.cutoff||'not supplied; tuning disabled'}.`,...report.comparisons.map(c=>`${c.group}: ${c.tuningStatus}. Development ${c.developmentGames}; holdout ${c.holdoutGames}; overlapping games excluded ${c.overlappingGamesExcluded}.`),'','Full phase, format, league, input-coverage and calibration counts are in the paired JSON report.','');return lines.join('\n');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
   const args=process.argv.slice(2),files=[];let output='reports/prediction-evaluation',cutoff=null;
   for(let i=0;i<args.length;i++){if(args[i]==='--out')output=args[++i];else if(args[i]==='--cutoff'){cutoff=Date.parse(args[++i]);if(!finite(cutoff))throw Error('Invalid --cutoff date');}else if(args[i].startsWith('--'))throw Error('Unknown option '+args[i]);else files.push(args[i]);}
   if(!files.length)throw Error('Usage: npm run evaluate -- export.json [other-export.json] [--out report-prefix] [--cutoff ISO-date]');
   const data=files.map(f=>{if(fs.statSync(f).size>100000000)throw Error('Export is too large');return JSON.parse(fs.readFileSync(f,'utf8'));}),report=analyze(data,{cutoff});
   fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output+'.json',JSON.stringify(report,null,2)+'\n');fs.writeFileSync(output+'.md',markdown(report));console.log(JSON.stringify({counts:report.counts,reports:[path.resolve(output+'.json'),path.resolve(output+'.md')]}));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
