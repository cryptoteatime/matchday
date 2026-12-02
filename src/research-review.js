(() => {
  'use strict';
  const KEY='matchdayFifteenReviews',clone=v=>JSON.parse(JSON.stringify(v));
  const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  async function digest(value){const bytes=new TextEncoder().encode(JSON.stringify(canonical(value)));return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
  function create({storage,records,candidate,evidence,now=Date.now,math=globalThis.MatchdayResearchMath}={}){
    let flight,dirty=false,error='',loaded;const sealed=new Set();
    const config=()=>loaded||=(async()=>{const c=clone(typeof candidate==='function'?await candidate():candidate);
      if(c.automaticPromotion!==false||c.experiment!=='fifteen-calibration-2026-11-28-v1'||c.modelVersion!=='asset-distance-2'||c.temperature!==1.35||!Number.isFinite(c.futureOpenAtOrAfter)||![c.futureRequirements?.windows,c.futureRequirements?.hourBlocks,c.futureRequirements?.newYorkCalendarDays,c.futureRequirements?.original95PercentMarketsAtPrimaryStage].every(v=>Number.isInteger(v)&&v>0))throw Error('Frozen comparison configuration unavailable');
      return {candidate:c,fingerprint:await digest(c)};
    })().catch(e=>{loaded=undefined;throw e;});
    const key=s=>s.experiment+'|'+s.cohortSha256+'|'+s.completedAt;
    const sample=s=>Object.fromEntries(['at','seconds','yes','sourceAt','quoteAt','horizon','value','strike','sigma','df','effective','yesBid','yesAsk'].filter(k=>Object.hasOwn(s,k)).map(k=>[k,s[k]]));
    function compact(data,c,at){const selected=math.extract({...data,exportedAt:at},c.modelVersion,[30,60,120,300,600]).rows.filter(r=>r.open>=c.futureOpenAtOrAfter),ids=new Set(selected.map(r=>r.id));return data.records.filter(r=>ids.has(r.id)).map(r=>{const m=r.modelVersion===c.modelVersion?r:r.models[c.modelVersion];return {id:r.id,asset:r.asset,open:r.open,close:r.close,outcome:clone(r.outcome),modelVersion:c.modelVersion,anchors:Object.fromEntries(Object.entries(m.anchors||{}).filter(([,v])=>v.at<=at).map(([k,v])=>[k,sample(v)]))};});}
    async function validate(saved,state,c){
      if(!saved||saved.key!==key(state)||saved.fingerprint!==state.fingerprint||saved.completedAt!==state.completedAt||!Array.isArray(saved.records))throw Error('Frozen comparison evidence unavailable; original report kept');
      const data={schema:1,kind:'matchday-fifteen-paper',exportedAt:state.completedAt,records:saved.records},rows=math.extract(data,c.modelVersion,[30,60,120,300,600]).rows.filter(r=>r.open>=c.futureOpenAtOrAfter);
      if(await digest(rows)!==state.cohortSha256||JSON.stringify(canonical(math.coverage(rows,c).counts))!==JSON.stringify(canonical(state.counts)))throw Error('Frozen comparison evidence changed');
      return saved;
    }
    async function preserve(state,c,data){
      if(!evidence)return;
      const id=key(state);if(sealed.has(id))return;
      let saved=await evidence.get(id);
      if(!saved){data||={schema:1,kind:'matchday-fifteen-paper',exportedAt:state.completedAt,records:await records()};saved={schema:1,key:id,fingerprint:state.fingerprint,completedAt:state.completedAt,records:compact(data,c,state.completedAt)};await validate(saved,state,c);await evidence.put(saved);}
      else await validate(saved,state,c);
      sealed.add(id);
    }
    async function status({includeEvidence=false}={}){try{const {candidate:c,fingerprint}=await config(),all=(await storage.get(KEY))[KEY]||{},state=all[c.experiment];if(state&&state.fingerprint!==fingerprint)throw Error('Frozen comparison configuration changed');
      if(includeEvidence&&state?.status==='ready'&&evidence){await preserve(state,c);const saved=await validate(await evidence.get(key(state)),state,c);return {...clone(state),cohortRecords:clone(saved.records)};}
      return state?clone(state):{schema:1,experiment:c.experiment,status:'collecting',automaticPromotion:false,productionChanged:false};}catch(e){return {status:'error',message:e.message,automaticPromotion:false,productionChanged:false};}}
    async function restore(data){const {candidate:c,fingerprint}=await config(),state=((await storage.get(KEY))[KEY]||{})[c.experiment];if(state?.status!=='ready'||state.fingerprint!==fingerprint||data?.summary?.comparison?.cohortSha256!==state.cohortSha256||data.summary.comparison.completedAt!==state.completedAt)throw Error('Recovery does not match the original comparison');const saved={schema:1,key:key(state),fingerprint,completedAt:state.completedAt,records:compact(data,c,state.completedAt)};await validate(saved,state,c);if(!evidence)throw Error('Comparison archive unavailable');await evidence.put(saved);sealed.add(key(state));error='';return {cohortSha256:state.cohortSha256,records:saved.records.length};}
    async function pass(){
      const {candidate:c,fingerprint}=await config(),saved=(await storage.get(KEY))[KEY]||{},previous=saved[c.experiment];
      if(previous&&previous.fingerprint!==fingerprint)throw Error('Frozen comparison configuration changed');
      if(previous?.status==='ready'){await preserve(previous,c);return clone(previous);}
      const at=now(),data={schema:1,kind:'matchday-fifteen-paper',exportedAt:at,records:await records()},extracted=math.extract(data,c.modelVersion,[30,60,120,300,600]),coverage=math.coverage(extracted.rows,c);
      const state={schema:1,experiment:c.experiment,fingerprint,status:coverage.enough?'ready':'collecting',checkedAt:at,counts:coverage.counts,requirements:clone(c.futureRequirements),candidate:clone(c),automaticPromotion:false,productionChanged:false};
      if(coverage.enough){
        const eligible=extracted.rows.filter(r=>r.open>=c.futureOpenAtOrAfter);
        state.completedAt=at;state.cohortSha256=await digest(eligible);state.result=math.checkCandidate(data,c);
        state.source={exportedAt:at,records:data.records.length,eligibleMarkets:new Set(eligible.map(r=>r.id)).size,firstClose:Math.min(...eligible.map(r=>r.window)),lastClose:Math.max(...eligible.map(r=>r.window)),audit:extracted.audit};
      }
      // Preserve other experiments and write a completed report once, even if it
      // rejects the candidate. No production model or execution interface exists.
      const current=(await storage.get(KEY))[KEY]||{};
      if(current[c.experiment]?.status==='ready'){
        if(current[c.experiment].fingerprint!==fingerprint)throw Error('Frozen comparison configuration changed');
        await preserve(current[c.experiment],c);return clone(current[c.experiment]);
      }
      if(state.status==='ready')await preserve(state,c,data);
      await storage.set({[KEY]:{...current,[c.experiment]:state}});return clone(state);
    }
    function check(){
      if(flight){dirty=true;return flight;}
      flight=(async()=>{let result;do{dirty=false;result=await pass();}while(dirty&&result?.status!=='ready');error='';return result;})().catch(e=>{error=e.message;return {status:'error',message:error,automaticPromotion:false,productionChanged:false};}).finally(()=>{flight=undefined;});return flight;
    }
    return {check,restore,status:async options=>error?{status:'error',message:error,automaticPromotion:false,productionChanged:false}:status(options)};
  }
  globalThis.MatchdayResearchReview=Object.freeze({create});
})();
