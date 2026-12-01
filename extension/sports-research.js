(() => {
  'use strict';
  const KEY='matchdaySportsReviews',finite=Number.isFinite,clone=v=>JSON.parse(JSON.stringify(v));
  const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  async function digest(v){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(v)))))].map(b=>b.toString(16).padStart(2,'0')).join('');}
  const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
  const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
  const day=at=>dayFormat.format(at);
  function week(at){const [y,m,d]=day(at).split('-').map(Number),date=new Date(Date.UTC(y,m-1,d));date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);return date.toISOString().slice(0,10);}
  const clip=p=>Math.max(1e-9,Math.min(1-1e-9,p));
  function vector(f,sport){
    const p=sport==='tennis'?[f?.first,1-f?.first]:['home','draw','away'].map(k=>f?.probabilities?.[k]);
    return p.every(n=>finite(n)&&n>=0&&n<=1)&&Math.abs(p.reduce((s,n)=>s+n,0)-1)<1e-6?p:null;
  }
  function soften(p,t){const q=p.map(v=>clip(v)**(1/t)),sum=q.reduce((s,v)=>s+v,0);return q.map(v=>v/sum);}
  function pace(game,s){const i=s.inputs||{},duration=game.sport==='soccer'?90:60,elapsed=i.elapsedMinutes??(finite(i.remainingSeconds)?duration-i.remainingSeconds/60:null),end=i.forecastEnd??duration;return finite(i.total)&&i.total>=0&&finite(elapsed)&&elapsed>0&&finite(end)&&end>=elapsed?Math.max(i.total,i.total/elapsed*end):null;}
  function extract(records,p,{exportedAt=Date.now(),futureStartAtOrAfter=-Infinity}={}){
    const seen=new Set(),rows=[],audit={games:0,oldGames:0,pending:0,excluded:0,invalidOutcomes:0,invalidSnapshots:0,missingPrimary:0};
    for(const r of records){
      if(r.game?.sport!==p.sport)continue;
      if(typeof r.game.id!=='string'||seen.has(r.game.id))throw Error('Duplicate or missing sports identity');seen.add(r.game.id);audit.games++;
      const snapshots=[...(r.snapshots||[])].sort((a,b)=>a.at-b.at||String(a.origin).localeCompare(String(b.origin)));
      const firstAt=snapshots[0]?.at,start=Date.parse(r.game.start);
      if(!finite(firstAt)||!finite(start)||firstAt<futureStartAtOrAfter||start<futureStartAtOrAfter){audit.oldGames++;continue;}
      const o=r.outcome;if(!o){audit.pending++;continue;}if(o.state==='excluded'){audit.excluded++;continue;}
      const scope=p.sport==='tennis'?'completed-match':'regulation';
      if(o.state!=='verified'||o.source!=='Kalshi'||o.scope!==scope||!finite(o.at)||o.at>exportedAt||o.at<=firstAt||o.at<start||p.sport==='tennis'&&![0,1].includes(o.winner)||p.sport!=='tennis'&&(!Number.isInteger(o.total)||o.total<0)||p.sport==='soccer'&&!['home','draw','away'].includes(o.winner)){audit.invalidOutcomes++;continue;}
      const stages=new Set();
      for(const s of snapshots){
        if(s.modelVersion!==p.modelVersion)continue;
        const i=s.inputs||{},f=s.forecast||{};
        if(!finite(s.at)||s.at<start||s.at>=o.at||s.at>exportedAt||f.scope!==scope||!finite(i.receivedAt)||i.receivedAt>s.at||s.at-i.receivedAt>65000){audit.invalidSnapshots++;continue;}
        const stage=globalThis.MatchdayPredictionLog.stageAnchor(r.game,s);if(!p.stages.includes(stage)||stages.has(stage))continue;stages.add(stage);
        const probabilities=['tennis','soccer'].includes(p.sport)?vector(f,p.sport):null;
        const total=p.sport==='tennis'?null:f.total,baselineTotal=p.sport==='hockey'?f.baselineTotal:pace(r.game,s);
        if(['tennis','soccer'].includes(p.sport)&&!probabilities||p.sport!=='tennis'&&(!finite(total)||total<0||!finite(baselineTotal)||baselineTotal<0)){audit.invalidSnapshots++;continue;}
        // The first observation at each anchor is immutable. Invalid comparator
        // data cannot cause a later, more favorable observation to replace it.
        rows.push({id:r.game.id,sport:p.sport,modelVersion:p.modelVersion,start,firstAt,at:s.at,stage,day:day(s.at),week:week(s.at),current:{total,probabilities},alternate:{total:p.sport==='tennis'?null:baselineTotal,probabilities:probabilities?soften(probabilities,p.temperature):null},outcome:{at:o.at,total:p.sport==='tennis'?null:o.total,winner:p.sport==='tennis'?o.winner:p.sport==='soccer'?['home','draw','away'].indexOf(o.winner):null},evidence:{forecast:clone(f),inputs:clone(i)}});
      }
      if(!rows.some(row=>row.id===r.game.id&&row.stage===p.primary))audit.missingPrimary++;
    }
    rows.sort((a,b)=>a.id.localeCompare(b.id)||a.stage.localeCompare(b.stage));return {rows,audit};
  }
  function coverage(rows,p){const a=rows.filter(r=>r.stage===p.primary),counts={matches:a.length,days:new Set(a.map(r=>r.day)).size,weeks:new Set(a.map(r=>r.week)).size};return {counts,enough:counts.matches>=p.minimumMatches&&counts.days>=p.minimumDays&&counts.weeks>=p.minimumWeeks};}
  function cohort(rows,p){
    const primary=rows.filter(r=>r.stage===p.primary).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id)),ids=new Set(),dates=new Set(),weeks=new Set();
    // Fixed, outcome-blind selection bounds the sealed journal size even when
    // many games arrive before the calendar/week gate is met.
    for(const r of primary){if(dates.size<p.minimumDays&&!dates.has(r.day)){dates.add(r.day);ids.add(r.id);}if(weeks.size<p.minimumWeeks&&!weeks.has(r.week)){weeks.add(r.week);ids.add(r.id);}}
    for(const r of primary){if(ids.size>=p.minimumMatches)break;ids.add(r.id);}return rows.filter(r=>ids.has(r.id));
  }
  function errors(r,side){const f=r[side],p=f.probabilities,w=r.outcome.winner;return {absoluteTotal:finite(f.total)&&finite(r.outcome.total)?Math.abs(f.total-r.outcome.total):null,bias:finite(f.total)&&finite(r.outcome.total)?f.total-r.outcome.total:null,brier:p?(p.length===2?(p[0]-Number(w===0))**2:p.reduce((sum,v,i)=>sum+(v-Number(i===w))**2,0)):null,logLoss:p?-Math.log(clip(p[w])):null};}
  function metrics(rows,side){const e=rows.map(r=>errors(r,side)),p=rows.filter(r=>r[side].probabilities),high=p.filter(r=>Math.max(...r[side].probabilities)>=.9);return {matches:rows.length,totalMAE:mean(e.map(x=>x.absoluteTotal).filter(finite)),totalBias:mean(e.map(x=>x.bias).filter(finite)),brier:mean(e.map(x=>x.brier).filter(finite)),logLoss:mean(e.map(x=>x.logLoss).filter(finite)),high90:{matches:high.length,predicted:mean(high.map(r=>Math.max(...r[side].probabilities))),observed:mean(high.map(r=>Number(r[side].probabilities.indexOf(Math.max(...r[side].probabilities))===r.outcome.winner)))}};}
  function bootstrap(rows,metric,cluster){const groups=new Map();for(const r of rows){const a=errors(r,'alternate')[metric],b=errors(r,'current')[metric];if(!finite(a)||!finite(b))continue;const key=r[cluster];if(!groups.has(key))groups.set(key,[]);groups.get(key).push(a-b);}const blocks=[...groups.values()];if(blocks.length<2)return null;let seed=29112026;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},values=[];for(let j=0;j<2000;j++){let sum=0,n=0;for(let i=0;i<blocks.length;i++){const b=blocks[Math.floor(random()*blocks.length)];sum+=b.reduce((a,v)=>a+v,0);n+=b.length;}values.push(sum/n);}values.sort((a,b)=>a-b);return {clusters:blocks.length,interval95:[values[49],values[1949]]};}
  function score(rows,p){return {primary:p.primary,stages:p.stages.map(stage=>{const a=rows.filter(r=>r.stage===stage),differences={};for(const metric of ['absoluteTotal','brier','logLoss']){const paired=a.map(r=>[errors(r,'alternate')[metric],errors(r,'current')[metric]]).filter(([x,y])=>finite(x)&&finite(y));if(paired.length)differences[metric]={alternateMinusCurrent:mean(paired.map(([x,y])=>x-y)),dateBootstrap:bootstrap(a,metric,'day'),weekBootstrap:p.minimumWeeks?bootstrap(a,metric,'week'):null};}return {stage,current:metrics(a,'current'),alternate:metrics(a,'alternate'),differences};}),automaticPromotion:false,productionChanged:false};}
  function create({storage,records,plan=globalThis.MatchdaySportsResearchPlan,now=Date.now}={}){
    const config=clone(plan),pendingIds=new Set(),working=new Map();let initialized=false,indexDirty=false;let flight,dirty=false,lastError='',lastCheck=0,lastAttempt=0,loaded;
    async function configuration(){if(!loaded)loaded=(async()=>{if(config.schema!==1||config.automaticPromotion!==false||config.productionChanged!==false||!finite(config.futureStartAtOrAfter)||!Array.isArray(config.protocols)||new Set(config.protocols.map(p=>p.sport)).size!==5)throw Error('Invalid frozen sports plan');const fingerprints={};for(const p of config.protocols){if(!['tennis','soccer','hockey','nfl','ncaaf'].includes(p.sport)||!p.stages.includes(p.primary)||!Number.isInteger(p.minimumMatches)||p.minimumMatches<1||!Number.isInteger(p.minimumDays)||p.minimumDays<1||!Number.isInteger(p.minimumWeeks)||p.minimumWeeks<0||['tennis','soccer'].includes(p.sport)&&(!finite(p.temperature)||p.temperature<1))throw Error('Invalid sports protocol');fingerprints[p.sport]=await digest({plan:config.id,futureStartAtOrAfter:config.futureStartAtOrAfter,sampling:config.sampling,...p});}return fingerprints;})();return loaded;}
    async function states(){const fingerprints=await configuration(),saved=(await storage.get(KEY))[KEY]||{},out={};for(const p of config.protocols){const s=saved[config.id]?.[p.sport];if(s&&s.fingerprint!==fingerprints[p.sport])throw Error('Frozen sports configuration changed');out[p.sport]=s||{status:'collecting',sport:p.sport,experiment:config.id,fingerprint:fingerprints[p.sport],requirements:clone(p),futureStartAtOrAfter:config.futureStartAtOrAfter,automaticPromotion:false,productionChanged:false};}return out;}
    async function status(){try{return {schema:1,experiment:config.id,protocols:clone(await states()),automaticPromotion:false,productionChanged:false,...(lastError?{error:lastError}:{})};}catch(e){return {schema:1,status:'error',error:e.message,automaticPromotion:false,productionChanged:false};}}
    async function pass(force){
      const previous=await states(),at=now();lastAttempt=at;
      if(Object.values(previous).every(s=>s.status==='ready'))return status();
      if(!force&&lastCheck&&at-lastCheck<60000)return status();
      const ids=[...pendingIds];for(const id of ids)pendingIds.delete(id);
      const full=!initialized||force;
      if(!full&&!ids.length&&!indexDirty){lastCheck=at;return status();}
      let changed;
      try{changed=full||ids.length?await records(full?undefined:ids):[];}catch(e){for(const id of ids)pendingIds.add(id);throw e;}
      // Stage a complete replacement in memory. A malformed delta or failed
      // read leaves the prior index and pending notifications retryable.
      const updated=full?new Map():new Map(working),seen=new Set();
      try{for(const row of changed){const id=row.game?.id;if(!id||seen.has(id))throw Error('Duplicate or missing sports identity');seen.add(id);const p=config.protocols.find(p=>p.sport===row.game.sport);if(p)updated.set(id,{sport:p.sport,...extract([row],p,{exportedAt:at,futureStartAtOrAfter:config.futureStartAtOrAfter})});}}catch(e){for(const id of ids)pendingIds.add(id);throw e;}
      working.clear();for(const [id,row] of updated)working.set(id,row);initialized=true;indexDirty=true;
      const next={...previous};
      for(const p of config.protocols){
        if(previous[p.sport].status==='ready')continue;
        const groups=[...working.values()].filter(r=>r.sport===p.sport),rows=groups.flatMap(r=>r.rows).sort((a,b)=>a.id.localeCompare(b.id)||a.stage.localeCompare(b.stage)),audit={};
        for(const g of groups)for(const [key,n] of Object.entries(g.audit))audit[key]=(audit[key]||0)+n;
        const c=coverage(rows,p);next[p.sport]={...previous[p.sport],status:c.enough?'ready':'collecting',checkedAt:at,counts:c.counts,audit};
        if(c.enough){const selected=cohort(rows,p);Object.assign(next[p.sport],{counts:coverage(selected,p).counts,completedAt:at,cohort:selected,cohortSha256:await digest(selected),result:score(selected,p)});}
      }
      const current=(await storage.get(KEY))[KEY]||{},existing=current[config.id]||{};for(const p of config.protocols)if(existing[p.sport]?.status==='ready'){if(existing[p.sport].fingerprint!==next[p.sport].fingerprint)throw Error('Frozen sports configuration changed');next[p.sport]=existing[p.sport];}
      await storage.set({[KEY]:{...current,[config.id]:next}});lastCheck=at;indexDirty=false;return status();}
    function check({force=false,changedIds=[]}={}){for(const id of changedIds)if(typeof id==='string')pendingIds.add(id);if(flight){dirty=true;return flight;}flight=(async()=>{let s;do{dirty=false;s=await pass(force);}while(dirty);lastError='';if(s?.error){const {error,...clean}=s;return clean;}return s;})().catch(e=>{lastError=e.message;return {status:'error',error:lastError,automaticPromotion:false,productionChanged:false};}).finally(()=>flight=undefined);return flight;}
    return {check,status,retryDue:()=>now()-lastAttempt>=600000?check():Promise.resolve(null)};
  }
  globalThis.MatchdaySportsResearch=Object.freeze({create,extract,coverage,cohort,score,digest,canonical});
})();
