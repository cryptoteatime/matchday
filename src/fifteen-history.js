(() => {
  'use strict';
  const finite=n=>typeof n==='number'&&Number.isFinite(n),clone=v=>JSON.parse(JSON.stringify(v));
  function archive(indexedDB){
    if(!indexedDB)return null;let db,queue=Promise.resolve();
    const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    const pendingRow=r=>!r.outcome&&finite(r.nextResultAt)?{id:r.id,at:r.nextResultAt}:null;
    const ready=new Promise((resolve,reject)=>{let blocked=false;const r=indexedDB.open('matchday-fifteen-research-v1',4);r.onupgradeneeded=()=>{
      const s=r.result.objectStoreNames.contains('rounds')?r.transaction.objectStore('rounds'):r.result.createObjectStore('rounds',{keyPath:'id'});
      if(!s.indexNames.contains('close'))s.createIndex('close','close');
      if(!r.result.objectStoreNames.contains('comparisons'))r.result.createObjectStore('comparisons',{keyPath:'key'});
      const addPending=!r.result.objectStoreNames.contains('pending'),addBlue=!r.result.objectStoreNames.contains('blue-first');
      const pending=addPending?r.result.createObjectStore('pending',{keyPath:'id'}):null;if(pending)pending.createIndex('at','at');
      const blue=addBlue?r.result.createObjectStore('blue-first',{keyPath:'id'}):null;
      // Add indexes only; leave every original research record untouched.
      if(addPending||addBlue){const cursor=s.openCursor();cursor.onsuccess=()=>{const c=cursor.result;if(!c)return;if(pending){const row=pendingRow(c.value);if(row)pending.put(row);}if(blue&&(c.value.blueObservations||[]).some(v=>v.first))blue.put({id:c.value.id});c.continue();};}
    };r.onsuccess=()=>{db=r.result;if(blocked){db.close();return;}db.onversionchange=()=>db.close();resolve();};r.onerror=()=>reject(r.error);r.onblocked=()=>{blocked=true;reject(Error('Forecast archive blocked'));};});
    const serial=fn=>{const p=queue.then(async()=>{await ready;return fn();});queue=p.catch(()=>{});return p;};
    function update(ids,fn){return serial(async()=>{const tx=db.transaction(['rounds','pending','blue-first'],'readwrite'),s=tx.objectStore('rounds'),pending=tx.objectStore('pending'),blue=tx.objectStore('blue-first');const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Forecast write aborted'));tx.onerror=()=>{};});done.catch(()=>{});try{const old=await Promise.all(ids.map(id=>request(s.get(id)))),rows=fn(old);for(const r of rows){s.put(r);const row=pendingRow(r);if(row)pending.put(row);else pending.delete(r.id);if((r.blueObservations||[]).some(v=>v.first))blue.put({id:r.id});else blue.delete(r.id);}await done;return rows;}catch(e){try{tx.abort();}catch{}await done.catch(()=>{});throw e;}});}
    const records=()=>serial(()=>request(db.transaction('rounds').objectStore('rounds').getAll()));
    const due=(at,limit=50)=>serial(async()=>{
      limit=Math.max(1,Math.min(50,Math.floor(limit)||50));
      const tx=db.transaction(['rounds','pending']),pending=tx.objectStore('pending'),s=tx.objectStore('rounds');
      const ids=await new Promise((resolve,reject)=>{const ids=[],r=pending.index('at').openCursor();r.onerror=()=>reject(r.error);r.onsuccess=()=>{const c=r.result;if(!c||c.key>at||ids.length>=limit)return resolve(ids);ids.push(c.primaryKey);if(ids.length>=limit)return resolve(ids);c.continue();};});
      return (await Promise.all(ids.map(id=>request(s.get(id))))).filter(r=>r&&!r.outcome&&r.nextResultAt<=at);
    });
    // Keep the existing hook compatible, without deleting forecasts by count or age.
    const prune=()=>serial(()=>undefined);
    const sample=s=>s&&Object.fromEntries(['at','seconds','yes','sourceAt','quoteAt','horizon','value','strike','sigma','df','effective','yesBid','yesAsk'].filter(k=>Object.hasOwn(s,k)).map(k=>[k,s[k]]));
    const model=m=>({first:sample(m.first),anchors:Object.fromEntries(Object.entries(m.anchors||{}).map(([k,v])=>[k,sample(v)]))});
    const researchRecords=()=>serial(()=>new Promise((resolve,reject)=>{const out=[],r=db.transaction('rounds').objectStore('rounds').openCursor();r.onerror=()=>reject(r.error);r.onsuccess=()=>{const c=r.result;if(!c)return resolve(out);const v=c.value;out.push({id:v.id,asset:v.asset,open:v.open,close:v.close,outcome:v.outcome,priceWatches:v.priceWatches,blueObservations:v.blueObservations,modelVersion:v.modelVersion,...model(v),...(v.models?{models:Object.fromEntries(Object.entries(v.models).map(([k,m])=>[k,model(m)]))}:{})});c.continue();};}));
    const blueRecords=(ids,{openAtOrAfter}={})=>serial(async()=>{
      const compact=r=>({id:r.id,asset:r.asset,open:r.open,close:r.close,outcome:r.outcome,blueObservations:r.blueObservations});
      if(!ids&&finite(openAtOrAfter))return new Promise((resolve,reject)=>{const rows=[],q=db.transaction('rounds').objectStore('rounds').index('close').openCursor(IDBKeyRange.lowerBound(openAtOrAfter+900000));q.onerror=()=>reject(q.error);q.onsuccess=()=>{const c=q.result;if(!c)return resolve(rows);const r=c.value;if(r.open>=openAtOrAfter&&(r.blueObservations||[]).some(v=>v.first))rows.push(compact(r));c.continue();};});
      const tx=db.transaction(['rounds','blue-first']),index=tx.objectStore('blue-first'),rounds=tx.objectStore('rounds');const keys=ids?await Promise.all([...new Set(ids)].map(id=>request(index.get(id)).then(r=>r?.id))):await request(index.getAllKeys());const rows=await Promise.all(keys.filter(Boolean).map(id=>request(rounds.get(id))));return rows.filter(Boolean).map(compact);
    });
    const comparison=key=>serial(()=>request(db.transaction('comparisons').objectStore('comparisons').get(key)));
    const saveComparison=value=>serial(async()=>{const tx=db.transaction('comparisons','readwrite'),s=tx.objectStore('comparisons'),done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Comparison write aborted'));tx.onerror=()=>{};});done.catch(()=>{});try{const old=await request(s.get(value.key));if(old&&JSON.stringify(old)!==JSON.stringify(value))throw Error('Frozen comparison evidence changed');if(!old)s.put(value);await done;}catch(e){try{tx.abort();}catch{}await done.catch(()=>{});throw e;}});
    return {update,records,researchRecords,blueRecords,due,prune,comparison,saveComparison,close:()=>serial(()=>db.close())};
  }
  function phase(seconds){return [30,60,120,300,600].find(n=>seconds<=n)||900;}
  const BLUE_VERSION='blue-observation-1';
  function blueResults(rows,at=Date.now()){
    const groups=new Map();
    for(const r of rows){if(!/^KX[A-Z0-9]+15M-[A-Z0-9-]+$/.test(r.id||'')||r.id.startsWith('KXCRYPTOLEAD15M-')||!finite(r.open)||!finite(r.close)||r.close-r.open!==900000||r.id.split('-')[0].slice(2,-3)!==r.asset)continue;const o=r.outcome,confirmed=o?.source==='Kalshi confirmed settlement'&&['yes','no'].includes(o.result)&&finite(o.at)&&o.at>=r.close&&o.at<=at&&(o.nativeStatus==='settled'||o.nativeStatus==='finalized'&&finite(o.settledAt)&&o.settledAt>=r.close&&o.settledAt<=o.at);
      const seen=new Set();for(const cohort of r.blueObservations||[]){if(cohort.version!==BLUE_VERSION||typeof cohort.modelVersion!=='string')continue;
        for(const stage of ['first','final2m']){const b=cohort[stage],key=cohort.version+'|'+cohort.modelVersion+'|'+stage;
          if(seen.has(key)||!b||!['yes','no'].includes(b.side)||!['ready','tracking'].includes(b.mode)||![b.at,b.ask,b.probability,b.seconds,b.sourceAt,b.quoteAt].every(finite)||b.at<r.open||b.at>=r.close||b.at>at||Math.abs(b.seconds-(r.close-b.at)/1000)>.001||b.ask<=0||b.ask>1||b.probability<=0||b.probability>=1||!finite(b.yes)||Math.abs(b.probability-(b.side==='yes'?b.yes:1-b.yes))>1e-12||b.mode==='ready'&&b.probability<=b.ask||b.mode==='tracking'&&(b.probability<.95||stage==='first')||[b.sourceAt,b.quoteAt].some(t=>t>b.at||b.at-t>12000)||stage==='final2m'&&b.seconds>120)continue;
          seen.add(key);const g=groups.get(key)||{version:cohort.version,model:cohort.modelVersion,stage,recorded:0,settled:0,wins:0,tracking:0,ask:0,probability:0,windows:new Set(),settledWindows:new Set()};g.recorded++;g.ask+=b.ask;g.probability+=b.probability;g.tracking+=Number(b.mode==='tracking');g.windows.add(r.close);if(confirmed){g.settled++;g.wins+=Number(b.side===o.result);g.settledWindows.add(r.close);}groups.set(key,g);
        }
      }
    }
    return [...groups.values()].map(g=>({...g,windows:g.windows.size,settledWindows:g.settledWindows.size,meanAsk:g.ask/g.recorded,meanProbability:g.probability/g.recorded,ask:undefined,probability:undefined,pending:g.recorded-g.settled,losses:g.settled-g.wins,winRate:g.settled?g.wins/g.settled:null}));
  }
  function quoteReturns(rows,at=Date.now()){
 const data={records:rows,exportedAt:at};
 const groups=new Map();let excluded100CentObservations=0;
 for(const r of data.records){
  const seen=new Set();
  for(const cohort of r.blueObservations||[])for(const stage of ['first','final2m']){
   const b=cohort[stage];if(!b)continue;
   const key=[cohort.version,cohort.modelVersion,stage].join('|');if(seen.has(key))continue;
   const observation={...cohort,first:stage==='first'?b:undefined,final2m:stage==='final2m'?b:undefined};
   const valid=blueResults([{...r,blueObservations:[observation]}],data.exportedAt)[0];
   if(!valid?.recorded)continue;seen.add(key);
   if(b.ask===1){excluded100CentObservations++;continue;}
   const timing=stage==='first'?(b.seconds>120?'early-first':'late-first'):'final2m';
   const groupKey=[key,timing,b.mode].join('|');
   if(!groups.has(groupKey))groups.set(groupKey,{version:cohort.version,model:cohort.modelVersion,stage,timing,mode:b.mode,isEntrySignal:b.mode==='ready',recorded:0,settled:0,wins:0,cost:0,probability:0,windows:new Set(),samples:[]});
   const g=groups.get(groupKey);g.recorded++;
   if(valid.settled){g.settled++;g.wins+=valid.wins;g.cost+=b.ask;g.probability+=b.probability;g.windows.add(r.close);g.samples.push({asset:r.asset,ask:b.ask,seconds:b.seconds,won:valid.wins,close:r.close});}
  }
 }
 const slice=a=>{const n=a.length,cost=a.reduce((s,r)=>s+r.ask,0),wins=a.reduce((s,r)=>s+r.won,0);return {settled:n,wins,windows:new Set(a.map(r=>r.close)).size,meanAsk:n?cost/n:null,meanSeconds:n?a.reduce((s,r)=>s+r.seconds,0)/n:null,grossQuoteReturn:wins-cost,grossQuoteReturnOnCost:cost?(wins-cost)/cost:null};};
 return {basis:'original recorded ask to confirmed settlement',currency:'USD',contractsPerObservation:1,feesIncluded:false,slippageIncluded:false,actualFills:false,excluded100CentObservations,groups:[...groups.values()].map(g=>({version:g.version,model:g.model,stage:g.stage,timing:g.timing,mode:g.mode,isEntrySignal:g.mode==='ready',recorded:g.recorded,settled:g.settled,pending:g.recorded-g.settled,windows:g.windows.size,wins:g.wins,losses:g.settled-g.wins,winRate:g.settled?g.wins/g.settled:null,meanSettledAsk:g.settled?g.cost/g.settled:null,meanSettledProbability:g.settled?g.probability/g.settled:null,quotedCost:g.cost,settlementPayout:g.wins,grossQuoteReturn:g.wins-g.cost,averageGrossQuoteReturn:g.settled?(g.wins-g.cost)/g.settled:null,grossQuoteReturnOnCost:g.cost?(g.wins-g.cost)/g.cost:null,meanSeconds:slice(g.samples).meanSeconds,assets:[...new Set(g.samples.map(r=>r.asset))].sort().map(asset=>({asset,...slice(g.samples.filter(r=>r.asset===asset))})),priceBands:[[0,.85],[.85,.9],[.9,.95],[.95,1]].map(([minimum,maximumExclusive])=>({minimum,maximumExclusive,...slice(g.samples.filter(r=>r.ask>=minimum&&r.ask<maximumExclusive))}))})),notes:['Separate model, timing, Ready and Tracking cohorts; final2m overlaps first and must not be added to it.','Only settled observations enter costs, payouts and return denominators. Pending, invalid and 100-cent observations cannot manufacture returns.','Quotes are not verified executions. Fees, slippage, liquidity, actual sizes and early sales are not measured. No exit simulation.']};
}
  function create({indexedDB=globalThis.indexedDB,store=archive(indexedDB),now=Date.now,onResultsUpdated,onBlueUpdated}={}){
    let queue=Promise.resolve(),error='',lastAt=0,lastPrune=0;
    const serial=fn=>{const p=queue.then(fn);queue=p.catch(()=>{});return p;};
    async function observe(board){return serial(async()=>{
      if(!store){error='Local forecast archive unavailable';return;}
      const at=now(),eligible=(board?.rows||[]).filter(r=>r.market?.open<=at&&r.market.close>at&&!r.market.raceCoin);
      try{await store.update(eligible.map(r=>r.market.id),old=>eligible.map((row,i)=>{
        const m=row.market,e=MatchdayFifteen.estimate(m,row.chart,at),seconds=(m.close-at)/1000,anchor=[30,60,120,300,600].find(n=>seconds<=n&&seconds>=n-35);
        const motion=globalThis.MatchdayFifteenResearch?.capture(m,row.chart,at,row.rawIndex,row.btcReference);
        if(!e.ok){
          const r=old[i]|| (motion?{id:m.id,asset:m.asset,open:m.open,close:m.close,modelVersion:e.version,anchors:{},nextResultAt:m.close+120000}:null);
          if(r&&r.close!==m.close)throw Error('Forecast identity changed');
          if(r&&motion)MatchdayFifteenResearch.record(r,motion,{quoteAt:m.quoteAt,yesAsk:m.yesAsk,noAsk:m.noAsk,yesBid:m.yesBid,noBid:m.noBid});
          return r;
        }
        const r=old[i]||{id:m.id,asset:m.asset,open:m.open,close:m.close,modelVersion:e.version,anchors:{},nextResultAt:m.close+120000};
        if(r.close!==m.close)throw Error('Forecast identity changed');
        const sample={at,sourceAt:e.at,quoteAt:m.quoteAt,bookAt:m.bookAt??null,seconds,yes:e.yes,value:e.value,strike:m.strike,sigma:e.sigma,horizon:e.horizon,baselineYes:e.baselineYes??null,effective:e.effective??null,df:e.df??null,yesBid:m.yesBid??null,noBid:m.noBid??null,yesAsk:m.yesAsk??null,noAsk:m.noAsk??null};
        sample.research={schema:1,method:m.method??null,comparison:m.comparison??null,digits:m.digits??null,predictiveSigma:e.predictiveSigma??null};
        if(e.settlement)sample.research.settlement={...e.settlement};
        if(e.forecastSettings)sample.research.forecastSettings={...e.forecastSettings};
        if(motion){sample.research.motion=motion;const shadow=MatchdayFifteenResearch.shadow?.(m,motion,e);if(shadow)sample.research.shadow=shadow;MatchdayFifteenResearch.record(r,motion,{...sample,version:e.version});}
        const raw=row.rawIndex;
        if(m.method==='average60'&&raw?.asset===m.asset&&raw.source==='Kalshi CF raw index'&&finite(raw.at)&&raw.at<=at&&at-raw.at<=12000&&finite(raw.observedAt)&&raw.observedAt<=at&&raw.at<=raw.observedAt&&finite(raw.value)&&raw.value>0&&Array.isArray(raw.tail)&&raw.tail.length<=61&&raw.tail.length>0&&raw.tail.every((p,i)=>Array.isArray(p)&&p.length===2&&finite(p[0])&&p[0]<=raw.at&&raw.at-p[0]<=65000&&(!i||p[0]>raw.tail[i-1][0])&&finite(p[1])&&p[1]>0)&&raw.tail.at(-1)[0]===raw.at&&raw.tail.at(-1)[1]===raw.value){
          sample.research.rawIndex={source:raw.source,at:raw.at,observedAt:raw.observedAt,value:raw.value,tail:raw.tail.map(p=>p.slice()),volatility:(raw.volatility||[]).filter(v=>[60,300,1800].includes(v.seconds)&&Number.isInteger(v.count)&&v.count>0&&v.count<=v.seconds&&finite(v.rms)&&v.rms>=0).map(v=>({seconds:v.seconds,count:v.count,rms:v.rms}))};
        }
        if(r.modelVersion===e.version){r.first||=sample;if(anchor)r.anchors[anchor]||=sample;r.last=sample;}else{r.models||={};const model=r.models[e.version]||={first:sample,anchors:{}};if(anchor)model.anchors[anchor]||=sample;model.last=sample;}
        if(typeof MatchdayFifteen.priceWatch==='function'){
          const watch=MatchdayFifteen.priceWatch(m,row.chart,at,e);
          if(at>=m.quoteAt&&at-m.quoteAt<=12000)r.priceWatchState=MatchdayFifteen.advancePriceWatch(r.priceWatchState,watch,at,e.at,m.quoteAt);
          if(watch&&r.priceWatchState?.count===2){r.priceWatches||=[];if(!r.priceWatches.some(x=>x.side===watch.side&&x.color===watch.color&&x.version===watch.version))r.priceWatches.push({...watch,at,sourceAt:e.at,quoteAt:m.quoteAt,modelVersion:e.version,yes:e.yes,value:e.value,strike:m.strike,seconds,method:m.method,comparison:m.comparison,digits:m.digits,origin:'background'});}
        }
        return r;
      }).filter(Boolean));lastAt=at;error='';if(at-lastPrune>3600000){await store.prune?.(at);lastPrune=at;}}
      catch(e){error='Couldn’t save forecast research; existing records kept';throw e;}
    });}
    // Save confirmed displayed watch flags without touching holdings, books or orders.
    async function recordWatches(observations){return serial(async()=>{
      if(!store)throw Error('Local research archive unavailable');
      const at=now(),valid=(observations||[]).slice(0,80).filter(row=>{
        const {market:m,model:e,priceSignal:s}=row||{};if(!m?.id||!e||!s||s.count!==2||s.at>at||at-s.at>12000||s.sourceAt!==e.at||s.quoteAt!==m.quoteAt)return false;
        const w=MatchdayFifteen.priceWatch(m,null,at,e);return w&&w.side===s.side&&w.color===s.color&&w.version===s.version;
      });
      if(!valid.length)return [];
      const ids=[...new Set(valid.map(r=>r.market.id))];
      await store.update(ids,old=>ids.map((id,i)=>{
        const matches=valid.filter(row=>row.market.id===id),row=matches[0];
        const {market:m,model:e}=row;
        const r=old[i]||{id:m.id,asset:m.asset,open:m.open,close:m.close,modelVersion:e.version,anchors:{},nextResultAt:m.close+120000};
        if(r.close!==m.close)throw Error('Forecast identity changed');
        r.priceWatches||=[];
        for(const row of matches){const {market:m,model:e,priceSignal:s}=row,w=MatchdayFifteen.priceWatch(m,null,at,e);
          if(!r.priceWatches.some(x=>x.side===w.side&&x.color===w.color&&x.version===w.version))r.priceWatches.push({...w,origin:'sidebar',at:s.at,sourceAt:e.at,quoteAt:m.quoteAt,modelVersion:e.version,yes:e.yes,value:e.value,strike:m.strike,seconds:(m.close-at)/1000,method:m.method,comparison:m.comparison,digits:m.digits});
        }
        return r;
      }));
      return valid.map(r=>[r.market.id,r.priceSignal.version,r.priceSignal.side,r.priceSignal.color].join('|'));
    });}
    async function recordBlue(observations,{observer='sidebar'}={}){return serial(async()=>{
      if(!store)throw Error('Local research archive unavailable');
      const at=now(),valid=[];
      for(const row of (observations||[]).slice(0,80)){
        if(!finite(row?.at)||row.at>at||at-row.at>300000||!['first','final2m'].includes(row.stage))continue;
        const m=row.market;if(!m||!/^KX[A-Z0-9]+15M-[A-Z0-9-]+$/.test(m.id||'')||!finite(m.open)||!finite(m.close)||m.close-m.open!==900000||m.id.split('-')[0].slice(2,-3)!==m.asset||row.stage==='final2m'&&m.close-row.at>120000)continue;
        const captured=globalThis.MatchdayFifteenView?.blueObservation(row,row.at,row.model);if(!captured||captured.side!==row.side||captured.mode!==row.mode||row.stage==='first'&&captured.mode!=='ready')continue;
        const {model:e}=captured,side=captured.side;
        const indicators=globalThis.MatchdayFifteenResearch?.readBlueIndicators(row.indicators,{at:row.at,sourceAt:e.at,quoteAt:m.quoteAt,id:m.id,modelVersion:e.version,method:m.method,comparison:m.comparison,strike:m.strike,digits:m.digits,value:e.value})??null;
        valid.push({market:m,stage:row.stage,modelVersion:e.version,sample:{at:row.at,sourceAt:e.at,quoteAt:m.quoteAt,seconds:(m.close-row.at)/1000,side,mode:captured.mode,ask:m[side+'Ask'],bid:m[side+'Bid']??null,probability:side==='yes'?e.yes:1-e.yes,yes:e.yes,value:e.value,strike:m.strike,sigma:e.sigma,horizon:e.horizon,method:m.method,comparison:m.comparison,digits:m.digits,...(e.settlement?{settlement:{...e.settlement}}:{}),indicators,origin:observer==='background'?'background-watchlist':'sidebar-watchlist'}});
      }
      if(!valid.length)return [];
      const ids=[...new Set(valid.map(v=>v.market.id))],changed=new Set();
      await store.update(ids,old=>ids.map((id,i)=>{const matches=valid.filter(v=>v.market.id===id),{market:m,modelVersion}=matches[0],r=old[i]||{id:m.id,asset:m.asset,open:m.open,close:m.close,modelVersion,anchors:{},nextResultAt:m.close+120000};if(r.close!==m.close||r.open!==m.open||r.asset!==m.asset)throw Error('Forecast identity changed');r.blueObservations||=[];
        for(const v of matches){let cohort=r.blueObservations.find(c=>c.version===BLUE_VERSION&&c.modelVersion===v.modelVersion);if(!cohort){cohort={version:BLUE_VERSION,modelVersion:v.modelVersion};r.blueObservations.push(cohort);}if(!cohort[v.stage]){
          const l=v.sample.indicators?.liquidity;
          if(l&&finite(l.volume)&&finite(l.volumeAt)&&v.sample.at-l.volumeAt<=12000){const prior=(r.motionResearch?.samples||[]).filter(s=>s.at<=v.sample.at&&finite(s.liquidity?.volume)&&finite(s.liquidity.volumeAt)&&s.liquidity.volumeAt<=s.at&&s.liquidity.volumeAt<l.volumeAt&&l.volumeAt-s.liquidity.volumeAt<=90000&&s.liquidity.volume<=l.volume).sort((a,b)=>b.liquidity.volumeAt-a.liquidity.volumeAt)[0]?.liquidity;if(prior){l.volumeDelta=l.volume-prior.volume;l.volumeSeconds=(l.volumeAt-prior.volumeAt)/1000;l.previousVolumeAt=prior.volumeAt;}}
          cohort[v.stage]=v.sample;changed.add(id);
        }}
        return r;
      }));
      if(changed.size)Promise.resolve().then(()=>onBlueUpdated?.([...changed])).catch(()=>{});
      return valid.map(v=>[v.market.id,BLUE_VERSION,v.modelVersion,v.stage].join('|'));
    });}
    let resultFlight;
    async function resolve(getResult,getResults){if(resultFlight)return resultFlight;resultFlight=(async()=>{if(!store)return;const at=now(),limit=getResults?50:4,pending=store.due?await store.due(at,limit):(await store.records()).filter(r=>!r.outcome&&r.nextResultAt<=at).sort((a,b)=>a.nextResultAt-b.nextResultAt).slice(0,limit);if(!pending.length)return;let found=[];try{found=getResults?await getResults(pending.map(r=>r.id)):await Promise.all(pending.map(r=>getResult(r.id).catch(()=>null)));}catch{}const map=new Map((found||[]).filter(Boolean).map(r=>[r.ticker,r]));let updated=0;await store.update(pending.map(r=>r.id),rows=>rows.filter(Boolean).map(r=>{if(r.outcome)return r;r.nextResultAt=at+300000;const result=map.get(r.id),terminal=result?.status==='settled'||result?.status==='finalized'&&finite(result.settledAt)&&result.settledAt<=now();if(terminal&&['yes','no'].includes(result.result)){r.outcome={at:result.at,result:result.result,source:'Kalshi confirmed settlement',nativeStatus:result.status,settledAt:result.settledAt??null,...(finite(result.expirationValue)?{expirationValue:result.expirationValue}:{})};updated++;}return r;}));if(updated)Promise.resolve().then(()=>onResultsUpdated?.(pending.map(r=>r.id))).catch(()=>{});})().finally(()=>resultFlight=undefined);return resultFlight;}
    async function report(exportData=false){await queue;const rows=store?await (exportData||!store.researchRecords?store.records():store.researchRecords()):[],settled=rows.filter(r=>r.outcome&&r.first);const cohorts={};for(const base of settled)for(const r of [base,...Object.entries(base.models||{}).map(([modelVersion,m])=>({...m,modelVersion,outcome:base.outcome}))])for(const [stage,s]of Object.entries({first:r.first,...r.anchors})){const k=r.modelVersion+'|'+stage,c=cohorts[k]||={model:r.modelVersion,stage,rounds:0,brier:0,meanYes:0,yesRate:0};c.rounds++;c.brier+=(s.yes-Number(r.outcome.result==='yes'))**2;c.meanYes+=s.yes;c.yesRate+=Number(r.outcome.result==='yes');}
      const checks=new Map();for(const base of settled)for(const r of [base,...Object.entries(base.models||{}).map(([modelVersion,m])=>({...m,modelVersion,outcome:base.outcome}))]){const s=r.first,confidence=Math.max(s.yes,1-s.yes),band=Math.min(19,Math.floor(confidence*20)),key=r.modelVersion+'|'+band,c=checks.get(key)||{model:r.modelVersion,band:band*5+'–'+(band+1)*5+'%',samples:0,predicted:0,won:0,windows:new Set()};c.samples++;c.predicted+=confidence;c.won+=Number((s.yes>=.5?'yes':'no')===r.outcome.result);c.windows.add(base.close);checks.set(key,c);}
      const watchVersions=[...new Set([MatchdayFifteen.WATCH_VERSION||'price-watch-2',...rows.flatMap(r=>(r.priceWatches||[]).map(w=>w.version||'unknown'))])];
      const watchResults=watchVersions.flatMap(version=>['red','orange'].map(color=>{const samples=rows.flatMap(r=>(r.priceWatches||[]).filter(w=>w.color===color&&(w.version||'unknown')===version).map(w=>({...w,result:r.outcome?.result}))),settled=samples.filter(w=>w.result);return {version,color,recorded:samples.length,settled:settled.length,pricedSideWon:settled.filter(w=>w.side===w.result).length,oppositeSideWon:settled.filter(w=>w.side!==w.result).length};}));
      const summary={quoteReturns:quoteReturns(rows,now()),blueResults:blueResults(rows,now()),watchResults,mode:'research',liveOrders:false,scope:'15m forecasts',windows:new Set(rows.map(r=>r.close)).size,probabilityChecks:[...checks.values()].map(c=>({...c,windows:c.windows.size,predicted:c.predicted/c.samples,observed:c.won/c.samples})),lastAt,error,rounds:rows.length,settled:settled.length,cohorts:Object.values(cohorts).map(c=>({...c,brier:c.brier/c.rounds,meanYes:c.meanYes/c.rounds,yesRate:c.yesRate/c.rounds})),notice:'Forecast research only. No orders or simulated exits.'};
      if(!exportData)return summary;
      return {schema:1,kind:'matchday-fifteen-paper',exportedAt:now(),summary,records:rows.map(r=>({...r,paper:r.paper?{...r.paper,fingerprint:undefined}:null,paperExits:(r.paperExits||[]).map(e=>({...e,fingerprint:undefined}))}))};}
    return {observe,resolve,report,recordWatches,recordBlue,blueRecords:async (ids,options)=>{await queue;return store?.blueRecords?store.blueRecords(ids,options):[];},researchRecords:async()=>{await queue;return store?store.records():[];},comparisonRecords:async()=>{await queue;return store?(store.researchRecords?store.researchRecords():store.records()):[];},comparisonEvidence:store?.comparison&&store?.saveComparison?{get:store.comparison,put:store.saveComparison}:undefined};
  }
  globalThis.MatchdayFifteenHistory=Object.freeze({create,archive,phase,blueResults,quoteReturns,BLUE_VERSION});
})();
