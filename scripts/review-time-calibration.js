import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {develop,reviewFuture,reviewHistoricalFamily} from './lib/time-calibration.js';

const [mode,input,configuration,candidateOutput,reportOutput]=process.argv.slice(2);
if(!['develop','review','diagnose'].includes(mode)||!input||!configuration||!candidateOutput||mode==='develop'&&!reportOutput)throw Error('Usage: node scripts/review-time-calibration.js develop export.json plan.json NEW-candidate.json NEW-report.json | review/diagnose export.json candidate.json NEW-report.json');
const raw=fs.readFileSync(input,'utf8'),data=JSON.parse(raw),config=JSON.parse(fs.readFileSync(configuration,'utf8')),sourceSha256=createHash('sha256').update(raw).digest('hex');
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
if(mode==='develop'){
 // Never silently replace a frozen candidate or previous result.
 if(fs.existsSync(candidateOutput)||fs.existsSync(reportOutput))throw Error('Output already exists; preserve the frozen candidate and prior results');
 const result=develop(data,config,{sourceSha256,frozenAt:Date.now()});write(candidateOutput,result.candidate);write(reportOutput,result.report);
 console.log(JSON.stringify({selectedStrength:result.candidate.strength,identitySelected:result.report.identitySelected,futureOpenAtOrAfter:result.candidate.futureOpenAtOrAfter,retrospectiveChecks:result.report.retrospectiveDiagnostic.checks,productionChanged:false}));
}else if(mode==='review'){
 const result=reviewFuture(data,config);write(candidateOutput,{...result,sourceSha256});console.log(JSON.stringify({status:result.status,coverage:result.coverage,scoreChecksPassed:result.scoreChecksPassed,productionChanged:false}));
}else{
 const result=reviewHistoricalFamily(data,config,{sourceSha256});write(candidateOutput,result);console.log(JSON.stringify({reusedHistory:true,selectionAllowed:false,selectedStrength:result.selectedStrength,productionChanged:false}));
}
