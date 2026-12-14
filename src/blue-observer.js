(() => {
 'use strict';
 const KEY='matchdayBlueObserver',VERSION='blue-observer-1',MAX_PENDING=160,clone=v=>JSON.parse(JSON.stringify(v));
 const pick=(v,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(v,k)).map(k=>[k,v[k]]));
 function create({storage,record,now=Date.now,view=MatchdayFifteenView.createState()}={}){
  const pending=new Map(),recorded=new Set();let checkpoint=[],lastSaved=0,lastSignalAt=0,lastRecordedAt=0,recordedStages=0,flight,latest,error='',lastKey='';
  const key=o=>[o.market.id,'blue-observation-1',o.model.version,o.stage].join('|');
  const ready=(async()=>{const saved=(await storage.get(KEY))[KEY];if(saved?.version!==VERSION)return;checkpoint=Array.isArray(saved.checkpoint)?saved.checkpoint.slice(0,80):[];view.restore({schema:1,at:saved.checkedAt||0,rows:checkpoint},now());for(const k of (Array.isArray(saved.recorded)?saved.recorded:[]).slice(0,MAX_PENDING))if(typeof k==='string'&&k.length<256)recorded.add(k);for(const o of (Array.isArray(saved.pending)?saved.pending:[]).slice(0,MAX_PENDING))if(Number.isFinite(o?.at)&&o.at<=now()&&now()-o.at<=300000&&o.market?.id&&o.model&&['first','final2m'].includes(o.stage))pending.set(key(o),clone(o));lastSignalAt=saved.lastSignalAt||0;lastRecordedAt=saved.lastRecordedAt||0;recordedStages=saved.recordedStages||0;})().catch(e=>{error=e.message;throw e;});ready.catch(()=>{});
  function state(){return {version:VERSION,checkedAt:now(),lastSignalAt,lastRecordedAt,recordedStages,checkpoint,pending:[...pending.values()],recorded:[...recorded]};}
  async function persist(){const saved=state();await storage.set({[KEY]:saved});lastSaved=now();lastKey=JSON.stringify(checkpoint.map(r=>[r.market.id,r.trackedSide,!!r.blueTrack]));}
  async function pass(board){
   await ready;const at=now(),prepared=view.prepare(board,at),live=new Set(prepared.rows.map(r=>r.market.id));
   for(const k of recorded)if(!live.has(k.split('|')[0]))recorded.delete(k);
   for(const [k,o] of pending)if(at-o.at>300000)pending.delete(k);
   for(const row of prepared.rows){const observation=MatchdayFifteenView.blueObservation(row,at);if(!observation)continue;let indicators,captured=false;
    for(const stage of [...(observation.mode==='ready'?['first']:[]),...(observation.market.close-at<=120000?['final2m']:[])]){const o={...observation,stage},k=key(o);if(recorded.has(k)||pending.has(k))continue;if(pending.size>=MAX_PENDING)throw Error('Blue recording backlog full');if(!captured){captured=true;try{indicators=MatchdayFifteenResearch.blueIndicators(row.market,row.chart,at,observation.model);}catch{indicators=null;}}pending.set(k,clone({...o,indicators}));lastSignalAt=at;}
   }
   // Preserve direction and prior-blue proof, never cached confirmation counts.
   checkpoint=prepared.rows.filter(r=>r.trackedSide).slice(0,80).map(r=>({market:pick(r.market,['id','event','asset','open','close','method','comparison','strike','digits','available','quoteAt']),trackedSide:r.trackedSide,blueTrack:r.blueTrack?clone(r.blueTrack):null}));
   const directionKey=JSON.stringify(checkpoint.map(r=>[r.market.id,r.trackedSide,!!r.blueTrack]));
   if(pending.size){await persist();const batch=[...pending.entries()].slice(0,80),acked=new Set(await record(batch.map(([,o])=>clone(o))));for(const [k] of batch)if(acked.has(k)){pending.delete(k);recorded.add(k);recordedStages++;lastRecordedAt=at;}await persist();}
   else if(at-lastSaved>=30000||directionKey!==lastKey)await persist();
   error='';return prepared;
  }
  function observe(board){latest=board;if(flight)return flight;flight=(async()=>{let result;while(latest){const b=latest;latest=null;result=await pass(b);}return result;})().catch(e=>{error=e.message;return null;}).finally(()=>{flight=undefined;});return flight;}
  return {observe,ready,status:()=>({version:VERSION,checkedAt:lastSaved,lastSignalAt,lastRecordedAt,recordedStages,pending:pending.size,error})};
 }
 globalThis.MatchdayBlueObserver=Object.freeze({create,KEY,VERSION});
})();
