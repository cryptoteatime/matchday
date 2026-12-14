(() => {
 'use strict';
 const KEY='matchdayBlueIndicatorReview',TIMINGS=['first-early','first-late','final2m'],clone=v=>JSON.parse(JSON.stringify(v));
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 async function digest(v){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(v)))))].map(b=>b.toString(16).padStart(2,'0')).join('');}
 const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
 const original=rows=>rows.map(({outcome,...r})=>r);
 function create({storage,records,evidence,now=Date.now,math=globalThis.MatchdayBlueIndicatorMath}={}){
  const plan=clone(math.PLAN),pending=new Set(),working=new Map(),validated=new Set();let initialized=false,finished=false,flight,dirty=false,lastAttempt=-Infinity,error='',fingerprint;
  const hash=()=>fingerprint||=(digest(plan));
  const data=(rows,at)=>({schema:1,kind:'matchday-fifteen-paper',exportedAt:at,records:rows});
  const recordsFor=(rows,results=true)=>rows.map(r=>({id:r.id,asset:r.asset,open:r.open,close:r.close,blueObservations:[{version:plan.recordingVersion,modelVersion:plan.modelVersion,[r.stage]:clone(r.signal)}],...(results&&r.outcome?{outcome:clone(r.outcome)}:{})}));
  async function read(){const fingerprint=await hash(),s=(await storage.get(KEY))[KEY];if(s&&(s.fingerprint!==fingerprint||!same(s.plan,plan)))throw Error('Frozen indicator plan changed');return s||{schema:1,experiment:plan.id,plan:clone(plan),fingerprint,automaticPromotion:false,productionChanged:false,cohorts:Object.fromEntries(TIMINGS.map(t=>[t,{status:'collecting',counts:{markets:0,windows:0,hourBlocks:0,days:0}}]))};}
  async function save(s){const previous=(await storage.get(KEY))[KEY];if(previous&&previous.fingerprint!==s.fingerprint)throw Error('Frozen indicator plan changed');for(const t of TIMINGS)if(previous?.cohorts?.[t]?.status==='ready'&&!same(previous.cohorts[t],s.cohorts[t]))throw Error('Sealed indicator result changed');const omit=({checkedAt,...r})=>r;if(!previous||!same(omit(previous),omit(s)))await storage.set({[KEY]:clone(s)});return s;}
  function parsed(proof,at,timing){const rows=math.extract(data(proof.records,at)).rows;if(rows.length!==proof.records.length||rows.some(r=>r.timing!==timing)||!rows.length)throw Error('Invalid indicator evidence');return rows;}
  async function selectionProof(s,timing){
   const p=await evidence.get(s.selectionKey);if(!p||p.key!==s.selectionKey||p.fingerprint!==await hash()||p.selectedAt!==s.selectedAt||p.cutoff!==s.cutoff)throw Error('Indicator selection evidence missing');
   const rows=parsed(p,s.selectedAt,timing),selected=math.select(rows,s.selectedAt);if(!selected||selected.length!==rows.length||rows.at(-1).close!==s.cutoff||await digest(original(rows))!==s.selectionSha256||!same(math.coverage(rows),s.counts))throw Error('Indicator selection evidence changed');return rows;
  }
  async function readyProof(s,timing,force=false){
   const p=await evidence.get(s.evidenceKey);if(!p||p.key!==s.evidenceKey||p.fingerprint!==await hash()||p.completedAt!==s.completedAt)throw Error('Indicator result evidence missing');
   if(force||!validated.has(s.evidenceKey)){const selected=await selectionProof(s,timing),rows=parsed(p,s.completedAt,timing);if(rows.some(r=>!r.outcome)||await digest(original(rows))!==s.selectionSha256||await digest(rows)!==s.cohortSha256||!same(math.scoreSelected(rows),s.result)||rows.length!==selected.length)throw Error('Indicator result evidence changed');validated.add(s.evidenceKey);}return p;
  }
  async function seal(s,timing,source,at){
   const selected=await selectionProof(s,timing),ids=new Set(selected.map(r=>r.id)),rows=math.extract(data(source,at)).rows.filter(r=>r.timing===timing&&ids.has(r.id));
   if(rows.length!==selected.length||await digest(original(rows))!==s.selectionSha256)throw Error('Original signal-time indicators missing or changed');
   const unresolved=rows.filter(r=>!r.outcome).length;if(unresolved)return {...s,pendingResults:unresolved};
   const cohortSha256=await digest(rows),key='blue-indicators/result/'+plan.id+'/'+timing+'/'+cohortSha256;let proof=await evidence.get(key);
   if(!proof){proof={schema:1,key,fingerprint:await hash(),completedAt:at,records:recordsFor(rows)};await evidence.put(proof);}
   const next={...s,status:'ready',completedAt:proof.completedAt,pendingResults:0,cohortSha256,evidenceKey:key,result:math.scoreSelected(rows)};await readyProof(next,timing,true);return next;
  }
  async function pass(force=false){
   const state=clone(await read()),at=now();if(!evidence)throw Error('Indicator comparison archive unavailable');
   for(const t of TIMINGS)if(state.cohorts[t].status==='ready')await readyProof(state.cohorts[t],t);
   if(TIMINGS.every(t=>state.cohorts[t].status==='ready')){finished=true;working.clear();pending.clear();return state;}
   if(!force&&at-lastAttempt<60000)return state;lastAttempt=at;
   const ids=new Set(pending);for(const t of TIMINGS)if(state.cohorts[t].status==='resolving')for(const r of await selectionProof(state.cohorts[t],t))ids.add(r.id);
   const requested=[...ids],full=!initialized,staged=new Map(working);requested.forEach(id=>pending.delete(id));
   try{if(full||requested.length){const changed=await records(full?undefined:requested),seen=new Set();if(full)staged.clear();for(const r of changed){if(!r?.id||seen.has(r.id))throw Error('Duplicate indicator source');seen.add(r.id);if(r.open>=plan.futureOpenAtOrAfter)staged.set(r.id,clone(math.projectBlueRecord(r)));}if(!full)for(const id of requested)if(working.has(id)&&!seen.has(id))throw Error('Original indicator source missing');}}catch(e){requested.forEach(id=>pending.add(id));throw e;}
   working.clear();for(const [id,r] of staged)working.set(id,r);initialized=true;
   const source=[...working.values()],{rows,audit}=math.extract(data(source,at));state.audit=audit;
   for(const timing of TIMINGS){let s=state.cohorts[timing];if(s.status==='ready')continue;
    if(s.status!=='resolving'){
     const candidates=rows.filter(r=>r.timing===timing),selected=math.select(candidates,at);
     if(!selected){state.cohorts[timing]={status:'collecting',counts:math.coverage(candidates.filter(r=>r.close<=at-plan.maturityMs))};continue;}
     const selectionSha256=await digest(original(selected)),key='blue-indicators/selection/'+plan.id+'/'+timing+'/'+selectionSha256;let proof=await evidence.get(key);
     if(!proof){proof={schema:1,key,fingerprint:await hash(),selectedAt:at,cutoff:selected.at(-1).close,records:recordsFor(selected,false)};await evidence.put(proof);}
     s={status:'resolving',selectionKey:key,selectedAt:proof.selectedAt,cutoff:proof.cutoff,selectionSha256,counts:math.coverage(selected),pendingResults:selected.filter(r=>!r.outcome).length};
     await selectionProof(s,timing);state.cohorts[timing]=s;state.checkedAt=at;await save(state);
    }
    state.cohorts[timing]=await seal(s,timing,source,at);
   }
   state.checkedAt=at;return save(state);
  }
  function check({force=false,changedIds=[]}={}){if(finished)return status();for(const id of changedIds)if(typeof id==='string')pending.add(id);if(flight){dirty=true;return flight;}flight=(async()=>{let s;do{dirty=false;s=await pass(force);}while(dirty);error='';return clone(s);})().catch(e=>{error=e.message;return {status:'error',message:error,automaticPromotion:false,productionChanged:false};}).finally(()=>{flight=undefined;});return flight;}
  async function status({includeEvidence=false}={}){try{if(error)throw Error(error);const s=clone(await read());if(includeEvidence)for(const timing of TIMINGS)if(s.cohorts[timing].status==='ready')s.cohorts[timing].cohortRecords=clone((await readyProof(s.cohorts[timing],timing,true)).records);return s;}catch(e){return {status:'error',message:e.message,automaticPromotion:false,productionChanged:false};}}
  return {check,status,retryDue:()=>!finished&&now()-lastAttempt>=60000?check():Promise.resolve(null)};
 }
 globalThis.MatchdayBlueIndicatorReview=Object.freeze({create,KEY,TIMINGS,digest});
})();
