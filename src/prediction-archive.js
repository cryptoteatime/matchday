(() => {
  'use strict';
  const LIMITS={days:90,games:5000,bytes:32*1024*1024},clone=v=>JSON.parse(JSON.stringify(v));
  const key=s=>[s.at,s.modelVersion,s.origin].join('|');
  const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
  function compact(record){
    const ordered=[...record.snapshots].sort((a,b)=>a.at-b.at),keep=new Set(),seen=new Set();
    ordered.forEach((s,i)=>{
      const tags=[s.modelVersion+'|first',s.modelVersion+'|phase|'+MatchdayPredictionLog.stagePhase(record.game,s)],anchor=MatchdayPredictionLog.stageAnchor(record.game,s);
      if(anchor)tags.push(s.modelVersion+'|anchor|'+anchor);
      if(s.forecast?.winnerResearch?.researchOnly){const version=s.forecast.winnerResearch.version;tags.push(version+'|first',version+'|phase|'+MatchdayPredictionLog.stagePhase(record.game,s));if(anchor)tags.push(version+'|anchor|'+anchor);}
      const state=s.inputs?.hockeyAppliedState;
      if(record.game.sport==='hockey'&&state&&s.inputs?.used?.some(v=>v==='observed power play'||v==='observed empty net'))tags.push(s.modelVersion+'|strength|'+MatchdayPredictionLog.stagePhase(record.game,s)+'|'+[state.homeGoalie,state.homeSkaters,state.awayGoalie,state.awaySkaters].join(','));
      for(const tag of tags)if(!seen.has(tag)){seen.add(tag);keep.add(i);}
    });
    if(ordered.length)keep.add(ordered.length-1);
    return {...record,snapshots:ordered.filter((s,i)=>keep.has(i))};
  }
  function merge(old,row,trim=true){
    if(old&&old.game.sport!==row.game.sport)throw Error('Archived sport identity conflict');
    const outcomeKey=o=>JSON.stringify([o.state,o.scope,o.winner,o.total,o.sets]);
    if(old?.outcome&&row.outcome&&outcomeKey(old.outcome)!==outcomeKey(row.outcome))throw Error('Archived final result conflict');
    const snapshots=new Map();for(const s of [...(old?.snapshots||[]),...row.snapshots]){
      const previous=snapshots.get(key(s));if(previous&&(!same(previous.forecast,s.forecast)||!same(previous.inputs,s.inputs)))throw Error('Archived forecast conflict');
      snapshots.set(key(s),s);
    }
    const result={...old,...row,game:old?.game||row.game,outcome:old?.outcome||row.outcome,snapshots:[...snapshots.values()].sort((a,b)=>a.at-b.at)};
    return trim?compact(result):result;
  }
  function create({indexedDB=globalThis.indexedDB,now=()=>Date.now(),name='matchday-predictions-v1',limits=LIMITS}={}){
    if(!indexedDB)return null;
    let db,queue=Promise.resolve(),stats={games:0,bytes:0,removed:0,lastPrune:0},failure=null;
    const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||Error('Prediction archive request failed'));});
    const ready=new Promise((resolve,reject)=>{
      const open=indexedDB.open(name,1);
      open.onupgradeneeded=()=>{const records=open.result.createObjectStore('records',{keyPath:'id'});records.createIndex('retainedAt','retainedAt');records.createIndex('state','state');open.result.createObjectStore('meta');};
      open.onsuccess=()=>{db=open.result;db.onversionchange=()=>db.close();resolve();};open.onerror=()=>reject(open.error||Error('Prediction archive unavailable'));open.onblocked=()=>reject(Error('Prediction archive is blocked by another version'));
    }).then(async()=>{const tx=db.transaction('meta','readonly');stats=await request(tx.objectStore('meta').get('stats'))||stats;});
    const serial=fn=>{const p=queue.then(async()=>{await ready;return fn();});queue=p.catch(()=>{});return p;};
    function put(rows){return serial(async()=>{
      if(!rows.length)return;
      const tx=db.transaction(['records','meta'],'readwrite'),records=tx.objectStore('records'),meta=tx.objectStore('meta');
      const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Prediction archive write aborted'));tx.onerror=()=>{};});done.catch(()=>{});
      try{
        const next={...((await request(meta.get('stats')))||{games:0,bytes:0,removed:0,lastPrune:0})};
        for(const row of rows){
          const old=await request(records.get(row.game.id)),data=merge(old?.data,row),retainedAt=data.outcome?.at||data.snapshots.at(-1)?.at||now(),bytes=JSON.stringify(data).length*2;
          next.games+=old?0:1;next.bytes+=bytes-(old?.bytes||0);
          await request(records.put({id:row.game.id,data,retainedAt,bytes,state:data.outcome?'closed':'pending'}));
        }
        if(now()-next.lastPrune>=3600000||next.bytes>limits.bytes||next.games>limits.games){
          await new Promise((resolve,reject)=>{const cursor=records.index('retainedAt').openCursor();cursor.onerror=()=>reject(cursor.error);cursor.onsuccess=()=>{
            const c=cursor.result;if(!c)return resolve();const old=c.value;
            if(old.retainedAt>=now()-limits.days*86400000&&next.bytes<=limits.bytes&&next.games<=limits.games)return resolve();
            next.bytes-=old.bytes;next.games--;next.removed++;c.delete();c.continue();
          };});next.lastPrune=now();
        }
        await request(meta.put(next,'stats'));await done;stats=next;failure=null;
      }catch(e){try{tx.abort();}catch{}await done.catch(()=>{});failure='Couldn’t save the prediction archive';throw e;}
    });}
    const readIds=ids=>serial(async()=>{const tx=db.transaction('records','readonly'),store=tx.objectStore('records'),rows=await Promise.all([...new Set(ids)].map(id=>request(store.get(id))));return rows.filter(Boolean).map(r=>clone(r.data));});
    const read=onlyPending=>serial(async()=>{const tx=db.transaction('records','readonly'),store=tx.objectStore('records'),rows=await request(onlyPending?store.index('state').getAll('pending'):store.getAll());return rows.map(r=>clone(r.data));});
    return {put,records:ids=>Array.isArray(ids)?readIds(ids):read(false),pending:()=>read(true),closedIds:()=>serial(()=>request(db.transaction('records','readonly').objectStore('records').index('state').getAllKeys('closed'))),status:()=>({...stats,days:limits.days,maxBytes:limits.bytes,error:failure}),close:async()=>{await queue;await ready;db.close();}};
  }
  globalThis.MatchdayPredictionArchive=Object.freeze({create,compact,merge,LIMITS});
})();
