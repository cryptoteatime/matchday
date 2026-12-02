(() => {
  'use strict';
  const PLAN=Object.freeze({schema:1,id:'blue-first-timing-2026-12-02-v1',modelVersion:'asset-distance-2',recordingVersion:'blue-observation-1',futureOpenAtOrAfter:1796238900000,maturityMs:300000,requirements:Object.freeze({windows:100,hourBlocks:24,days:3,marketsPerGroup:100,windowsPerGroup:30,daysPerGroup:3}),automaticPromotion:false,productionChanged:false});
  const KEY='matchdayBlueTimingReview',finite=Number.isFinite,clone=v=>JSON.parse(JSON.stringify(v));
  const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  async function digest(v){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(v)))))].map(b=>b.toString(16).padStart(2,'0')).join('');}
  const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}),day=t=>dayFormat.format(t),hour=t=>Math.floor((t-1)/3600000);
  function extract(records,p=PLAN,at=Date.now()){
    const seen=new Set(),rows=[],audit={records:records.length,old:0,invalid:0,invalidOutcomes:0};
    for(const r of records){if(!r?.id||seen.has(r.id))throw Error('Duplicate or missing blue market');seen.add(r.id);
      if(!/^KX[A-Z0-9]+15M-[A-Z0-9-]+$/.test(r.id)||r.id.startsWith('KXCRYPTOLEAD15M-')||![r.open,r.close].every(finite)||r.close-r.open!==900000||r.id.split('-')[0].slice(2,-3)!==r.asset){audit.invalid++;continue;}
      if(r.open<p.futureOpenAtOrAfter){audit.old++;continue;}
      const cohorts=(r.blueObservations||[]).filter(c=>c.version===p.recordingVersion&&c.modelVersion===p.modelVersion);if(cohorts.length>1)throw Error('Duplicate original blue cohort');
      const b=cohorts[0]?.first;if(!b)continue;
      if(b.origin!=='sidebar-watchlist'||b.mode!=='ready'||!['yes','no'].includes(b.side)||![b.at,b.seconds,b.sourceAt,b.quoteAt,b.ask,b.probability,b.yes,b.value,b.strike,b.horizon].every(finite)||b.at<r.open||b.at>=r.close||b.at>at||Math.abs(b.seconds-(r.close-b.at)/1000)>.001||[b.sourceAt,b.quoteAt].some(t=>t>b.at||b.at-t>12000)||Math.abs(b.horizon-(r.close-b.sourceAt)/1000)>.001||b.ask<=0||b.ask>=1||b.probability<=b.ask||b.probability>=1||b.yes<=0||b.yes>=1||Math.abs(b.probability-(b.side==='yes'?b.yes:1-b.yes))>1e-12){audit.invalid++;continue;}
      const o=r.outcome,confirmed=o&&o.source==='Kalshi confirmed settlement'&&['yes','no'].includes(o.result)&&finite(o.at)&&o.at>=r.close&&o.at<=at&&(o.nativeStatus==='settled'||o.nativeStatus==='finalized'&&finite(o.settledAt)&&o.settledAt>=r.close&&o.settledAt<=o.at);
      if(o&&!confirmed)audit.invalidOutcomes++;
      rows.push({id:r.id,asset:r.asset,open:r.open,close:r.close,modelVersion:p.modelVersion,group:b.seconds>120?'early':'late',first:clone(b),outcome:confirmed?clone(o):null});
    }
    rows.sort((a,b)=>a.close-b.close||a.id.localeCompare(b.id));return {rows,audit};
  }
  function counter(p){const windows=new Set(),hours=new Set(),days=new Set(),dates=new Map(),groups={early:{n:0,windows:new Set(),days:new Set()},late:{n:0,windows:new Set(),days:new Set()}};let n=0;
    const counts=()=>({markets:n,windows:windows.size,hourBlocks:hours.size,days:days.size,...Object.fromEntries(Object.entries(groups).map(([k,g])=>[k,{markets:g.n,windows:g.windows.size,days:g.days.size}]))});
    const enough=()=>{const q=p.requirements;return windows.size>=q.windows&&hours.size>=q.hourBlocks&&days.size>=q.days&&Object.values(groups).every(g=>g.n>=q.marketsPerGroup&&g.windows.size>=q.windowsPerGroup&&g.days.size>=q.daysPerGroup);};
    return {counts,enough,add:r=>{if(!dates.has(r.close))dates.set(r.close,day(r.close-1));const d=dates.get(r.close),g=groups[r.group];n++;windows.add(r.close);hours.add(hour(r.close));days.add(d);g.n++;g.windows.add(r.close);g.days.add(d);}};
  }
  function coverage(rows,p=PLAN){const c=counter(p);rows.forEach(c.add);return {counts:c.counts(),enough:c.enough()};}
  const withoutOutcomes=rows=>rows.map(({outcome,...r})=>r);
  const recordsFor=(rows,p,results=true)=>rows.map(r=>({id:r.id,asset:r.asset,open:r.open,close:r.close,blueObservations:[{version:p.recordingVersion,modelVersion:p.modelVersion,first:clone(r.first)}],...(results&&r.outcome?{outcome:clone(r.outcome)}:{})}));
  function select(rows,p=PLAN,at=Date.now()){
    const mature=rows.filter(r=>r.close<=at-p.maturityMs),prefix=[],count=counter(p);
    for(let i=0;i<mature.length;){const close=mature[i].close;while(i<mature.length&&mature[i].close===close){const row=mature[i++];prefix.push(row);count.add(row);}if(count.enough())return {rows:prefix,cutoff:close};}
    return null;
  }
  function metrics(rows){const n=rows.length,wins=rows.filter(r=>r.first.side===r.outcome.result).length,mean=fn=>n?rows.reduce((s,r)=>s+fn(r),0)/n:null;return {markets:n,windows:new Set(rows.map(r=>r.close)).size,wins,losses:n-wins,winRate:n?wins/n:null,meanAsk:mean(r=>r.first.ask),meanProbability:mean(r=>r.first.probability),brier:mean(r=>(r.first.probability-Number(r.first.side===r.outcome.result))**2),logLoss:mean(r=>-Math.log(r.first.side===r.outcome.result?r.first.probability:1-r.first.probability))};}
  function interval(rows,cluster){
    const map=new Map();for(const r of rows){const key=cluster(r);if(!map.has(key))map.set(key,{early:[0,0],late:[0,0]});const a=map.get(key)[r.group];a[0]++;a[1]+=Number(r.first.side===r.outcome.result);}
    const blocks=[...map.values()];if(blocks.length<2)return null;for(const group of ['early','late']){const a=rows.filter(r=>r.group===group),won=a.filter(r=>r.first.side===r.outcome.result).length;if(!won||won===a.length)return {clusters:blocks.length,interval95:null,reason:'A group has no observed wins or no observed losses; bootstrap cannot quantify unseen outcomes'};}let seed=2122026;const values=[],random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    for(let b=0;b<3000;b++){let en=0,ew=0,ln=0,lw=0;for(let i=0;i<blocks.length;i++){const s=blocks[Math.floor(random()*blocks.length)];en+=s.early[0];ew+=s.early[1];ln+=s.late[0];lw+=s.late[1];}if(en&&ln)values.push(lw/ln-ew/en);}
    if(values.length<2900)return null;values.sort((a,b)=>a-b);return {clusters:blocks.length,interval95:[values[Math.floor(values.length*.025)],values[Math.min(values.length-1,Math.floor(values.length*.975))]],method:'shared-block percentile bootstrap'};
  }
  function score(rows){
    if(rows.some(r=>!r.outcome))throw Error('Selected blue settlements are incomplete');
    const early=metrics(rows.filter(r=>r.group==='early')),late=metrics(rows.filter(r=>r.group==='late'));
    return {early,late,lateMinusEarlyWinRate:early.markets&&late.markets?late.winRate-early.winRate:null,windowBootstrap:interval(rows,r=>r.close),hourBootstrap:interval(rows,r=>hour(r.close)),byAsset:[...new Set(rows.map(r=>r.asset))].sort().map(asset=>({asset,early:metrics(rows.filter(r=>r.asset===asset&&r.group==='early')),late:metrics(rows.filter(r=>r.asset===asset&&r.group==='late'))})),automaticPromotion:false,productionChanged:false,notice:'Descriptive first-qualification groups under time-dependent blue screens. Asset, price and time mixes differ; this is not a causal timing effect or an execution/profit test. Bootstrap intervals from observed rounds do not establish calibrated future confidence, especially with no observed losses.'};
  }
  function same(a,b){if(a===b)return true;if(typeof a==='number'&&typeof b==='number')return finite(a)&&finite(b)&&!Number.isInteger(a)&&!Number.isInteger(b)&&Math.abs(a-b)<=64*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b));if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));}
  async function replay(state,records,p=PLAN){
    if(state.status!=='ready'||state.experiment!==p.id||state.fingerprint!==await digest(p)||state.automaticPromotion!==false||state.productionChanged!==false||!finite(state.completedAt)||!finite(state.selectedAt)||state.completedAt<state.selectedAt||!same(state.plan,p)||state.cutoff>state.selectedAt-p.maturityMs)throw Error('Invalid frozen blue comparison');
    const {rows,audit}=extract(records,p,state.completedAt);if(rows.length!==records.length||audit.invalid||audit.invalidOutcomes||rows.some(r=>!r.outcome||r.close>state.cutoff)||!rows.length||rows.at(-1).close!==state.cutoff||!coverage(rows,p).enough||!same(coverage(rows,p).counts,state.counts)||await digest(withoutOutcomes(rows))!==state.selectionSha256||await digest(rows)!==state.cohortSha256||!same(score(rows),state.result))throw Error('Frozen blue comparison changed');return rows;
  }
  function create({storage,records,evidence,plan=PLAN,now=Date.now}={}){
    const p=clone(plan),working=new Map(),pending=new Set(),validated=new Set();let initialized=false,finished=false,flight,dirty=false,lastAttempt=-Infinity,lastError='',fingerprint;
    const configuration=async()=>{if(p.schema!==1||p.id!==PLAN.id||p.modelVersion!==PLAN.modelVersion||p.recordingVersion!==PLAN.recordingVersion||p.automaticPromotion!==false||p.productionChanged!==false||!finite(p.futureOpenAtOrAfter)||!finite(p.maturityMs)||p.maturityMs<300000||Object.keys(PLAN.requirements).some(k=>!Number.isInteger(p.requirements?.[k])||p.requirements[k]<1))throw Error('Invalid frozen blue plan');return fingerprint||=await digest(p);};
    const stateRead=async()=>{const hash=await configuration(),s=(await storage.get(KEY))[KEY];if(s&&(s.fingerprint!==hash||!same(s.plan,p)))throw Error('Frozen blue configuration changed');return s||{schema:1,experiment:p.id,fingerprint:hash,status:'collecting',plan:clone(p),automaticPromotion:false,productionChanged:false};};
    async function save(s){const current=(await storage.get(KEY))[KEY];if(current?.status==='ready')return current;if(current&&current.fingerprint!==s.fingerprint)throw Error('Frozen blue configuration changed');const omit=({checkedAt,...rest})=>rest;if(!current||JSON.stringify(canonical(omit(current)))!==JSON.stringify(canonical(omit(s))))await storage.set({[KEY]:clone(s)});return s;}
    async function readyProof(s,force=false){if(!evidence)throw Error('Blue comparison evidence unavailable');const proof=await evidence.get(s.evidenceKey);if(!proof||proof.fingerprint!==s.fingerprint||proof.key!==s.evidenceKey)throw Error('Frozen blue evidence unavailable');if(force||!validated.has(s.evidenceKey)){await replay(s,proof.records,p);validated.add(s.evidenceKey);}return proof;}
    async function selectionProof(s){const proof=await evidence?.get(s.selectionKey);if(!proof||proof.key!==s.selectionKey||proof.fingerprint!==s.fingerprint||proof.cutoff!==s.cutoff||proof.selectedAt!==s.selectedAt)throw Error('Frozen blue selection unavailable');const selected=extract(proof.records,p,s.selectedAt).rows;if(selected.length!==proof.records.length||selected.some(r=>r.close>s.cutoff)||!coverage(selected,p).enough||await digest(withoutOutcomes(selected))!==s.selectionSha256)throw Error('Frozen blue selection changed');return selected;}
    async function resolveSelected(s,source){
      const selected=await selectionProof(s),ids=new Set(selected.map(r=>r.id)),at=now(),actual=extract(source||await records([...ids]),p,at).rows.filter(r=>ids.has(r.id));
      if(actual.length!==selected.length||await digest(withoutOutcomes(actual))!==s.selectionSha256)throw Error('Original blue observations missing or changed');
      const unresolved=actual.filter(r=>!r.outcome).length;if(unresolved)return save({...s,checkedAt:at,pendingResults:unresolved});
      const cohortSha256=await digest(actual),evidenceKey='blue-timing/result/'+p.id+'/'+cohortSha256+'/'+at,result=score(actual),next={...s,status:'ready',completedAt:at,checkedAt:at,pendingResults:0,cohortSha256,evidenceKey,result};await evidence.put({schema:1,key:evidenceKey,fingerprint:s.fingerprint,records:recordsFor(actual,p)});await save(next);validated.add(evidenceKey);finished=true;working.clear();pending.clear();return next;
    }
    async function pass(force){const s=await stateRead(),at=now();if(s.status==='ready'){await readyProof(s);finished=true;working.clear();pending.clear();return s;}if(!force&&at-lastAttempt<60000)return s;lastAttempt=at;if(s.status==='resolving')return resolveSelected(s);if(!evidence)throw Error('Blue comparison archive unavailable');
      const ids=[...pending];ids.forEach(id=>pending.delete(id));const full=!initialized||force;let staged=new Map(working);
      try{if(full||ids.length){const changed=await records(full?undefined:ids),seen=new Set();if(full)staged=new Map();for(const r of changed){if(!r?.id||seen.has(r.id))throw Error('Duplicate blue source');seen.add(r.id);staged.set(r.id,clone(r));}if(!full)for(const id of ids)if(working.has(id)&&!seen.has(id))throw Error('Original blue observation missing');}}catch(e){ids.forEach(id=>pending.add(id));throw e;}
      working.clear();for(const [id,r] of staged)working.set(id,r);initialized=true;
      const {rows,audit}=extract([...working.values()],p,at),mature=rows.filter(r=>r.close<=at-p.maturityMs),counts=coverage(mature,p).counts,chosen=select(rows,p,at);
      if(!chosen)return save({...s,status:'collecting',checkedAt:at,counts,audit});
      const selectionSha256=await digest(withoutOutcomes(chosen.rows)),selectionKey='blue-timing/selection/'+p.id+'/'+selectionSha256+'/'+at,next={...s,status:'resolving',selectedAt:at,checkedAt:at,cutoff:chosen.cutoff,selectionSha256,selectionKey,counts:coverage(chosen.rows,p).counts,pendingResults:chosen.rows.filter(r=>!r.outcome).length};
      await evidence.put({schema:1,key:selectionKey,fingerprint:s.fingerprint,selectedAt:at,cutoff:chosen.cutoff,records:recordsFor(chosen.rows,p,false)});const saved=await save(next);if(saved.status==='ready')return saved;return resolveSelected(saved,recordsFor(chosen.rows,p));
    }
    function check({force=false,changedIds=[]}={}){if(finished)return status();for(const id of changedIds)if(typeof id==='string')pending.add(id);if(flight){dirty=true;return flight;}flight=(async()=>{let s;do{dirty=false;s=await pass(force);}while(dirty&&s.status!=='ready');lastError='';return clone(s);})().catch(e=>{lastError=e.message;return {status:'error',message:lastError,automaticPromotion:false,productionChanged:false};}).finally(()=>{flight=undefined;});return flight;}
    async function status({includeEvidence=false}={}){try{if(lastError)return {status:'error',message:lastError,automaticPromotion:false,productionChanged:false};const s=clone(await stateRead());if(includeEvidence&&s.status==='ready')s.cohortRecords=clone((await readyProof(s,true)).records);return s;}catch(e){return {status:'error',message:e.message,automaticPromotion:false,productionChanged:false};}}
    return {check,status,retryDue:()=>now()-lastAttempt>=60000?check():Promise.resolve(null)};
  }
  globalThis.MatchdayBlueReview=Object.freeze({PLAN,KEY,create,extract,coverage,select,score,replay,digest});
})();
