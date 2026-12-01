(() => {
  'use strict';
  const KEY='matchdayFifteenReviews',clone=v=>JSON.parse(JSON.stringify(v));
  const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  async function digest(value){const bytes=new TextEncoder().encode(JSON.stringify(canonical(value)));return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
  function create({storage,records,candidate,now=Date.now,math=globalThis.MatchdayResearchMath}={}){
    let flight,dirty=false,error='',loaded;
    const config=()=>loaded||=(async()=>{const c=clone(typeof candidate==='function'?await candidate():candidate);
      if(c.automaticPromotion!==false||c.experiment!=='fifteen-calibration-2026-11-28-v1'||c.modelVersion!=='asset-distance-2'||c.temperature!==1.35||!Number.isFinite(c.futureOpenAtOrAfter)||![c.futureRequirements?.windows,c.futureRequirements?.hourBlocks,c.futureRequirements?.newYorkCalendarDays,c.futureRequirements?.original95PercentMarketsAtPrimaryStage].every(v=>Number.isInteger(v)&&v>0))throw Error('Frozen comparison configuration unavailable');
      return {candidate:c,fingerprint:await digest(c)};
    })().catch(e=>{loaded=undefined;throw e;});
    async function status(){try{const {candidate:c,fingerprint}=await config(),all=(await storage.get(KEY))[KEY]||{},state=all[c.experiment];if(state&&state.fingerprint!==fingerprint)throw Error('Frozen comparison configuration changed');return state?clone(state):{schema:1,experiment:c.experiment,status:'collecting',automaticPromotion:false,productionChanged:false};}catch(e){return {status:'error',message:e.message,automaticPromotion:false,productionChanged:false};}}
    async function pass(){
      const {candidate:c,fingerprint}=await config(),saved=(await storage.get(KEY))[KEY]||{},previous=saved[c.experiment];
      if(previous&&previous.fingerprint!==fingerprint)throw Error('Frozen comparison configuration changed');
      if(previous?.status==='ready')return clone(previous);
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
        return clone(current[c.experiment]);
      }
      await storage.set({[KEY]:{...current,[c.experiment]:state}});return clone(state);
    }
    function check(){
      if(flight){dirty=true;return flight;}
      flight=(async()=>{let result;do{dirty=false;result=await pass();}while(dirty&&result?.status!=='ready');error='';return result;})().catch(e=>{error=e.message;return {status:'error',message:error,automaticPromotion:false,productionChanged:false};}).finally(()=>{flight=undefined;});return flight;
    }
    return {check,status:async()=>error?{status:'error',message:error,automaticPromotion:false,productionChanged:false}:status()};
  }
  globalThis.MatchdayResearchReview=Object.freeze({create});
})();
