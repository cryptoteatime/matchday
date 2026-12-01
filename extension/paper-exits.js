(() => {
  'use strict';
  const DEFAULTS=Object.freeze({enabled:true,minProfit:.01,confidence:.8,drop:.1,reservePerContract:.02});
  const finite=n=>typeof n==='number'&&Number.isFinite(n),clone=v=>JSON.parse(JSON.stringify(v));
  function settings(v={}){return {enabled:v.enabled!==false,minProfit:finite(v.minProfit)&&v.minProfit>=0&&v.minProfit<=10000?v.minProfit:DEFAULTS.minProfit,confidence:finite(v.confidence)&&v.confidence>=.5&&v.confidence<=.99?v.confidence:DEFAULTS.confidence,drop:finite(v.drop)&&v.drop>=.01&&v.drop<=.5?v.drop:DEFAULTS.drop,reservePerContract:finite(v.reservePerContract)&&v.reservePerContract>=0&&v.reservePerContract<=1?v.reservePerContract:DEFAULTS.reservePerContract};}
  function archive(indexedDB){
    if(!indexedDB)return null;let db,queue=Promise.resolve();
    const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    const pendingRow=r=>!r.outcome&&finite(r.nextResultAt)?{id:r.id,at:r.nextResultAt}:null;
    const ready=new Promise((resolve,reject)=>{let blocked=false;const r=indexedDB.open('matchday-fifteen-research-v1',2);r.onupgradeneeded=()=>{
      const s=r.result.objectStoreNames.contains('rounds')?r.transaction.objectStore('rounds'):r.result.createObjectStore('rounds',{keyPath:'id'});
      if(!s.indexNames.contains('close'))s.createIndex('close','close');
      const pending=r.result.createObjectStore('pending',{keyPath:'id'});pending.createIndex('at','at');
      // One upgrade cursor; leave every original research record untouched.
      const cursor=s.openCursor();cursor.onsuccess=()=>{const c=cursor.result;if(!c)return;const row=pendingRow(c.value);if(row)pending.put(row);c.continue();};
    };r.onsuccess=()=>{db=r.result;if(blocked){db.close();return;}db.onversionchange=()=>db.close();resolve();};r.onerror=()=>reject(r.error);r.onblocked=()=>{blocked=true;reject(Error('Paper archive blocked'));};});
    const serial=fn=>{const p=queue.then(async()=>{await ready;return fn();});queue=p.catch(()=>{});return p;};
    function update(ids,fn){return serial(async()=>{const tx=db.transaction(['rounds','pending'],'readwrite'),s=tx.objectStore('rounds'),pending=tx.objectStore('pending');const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Paper write aborted'));tx.onerror=()=>{};});done.catch(()=>{});try{const old=await Promise.all(ids.map(id=>request(s.get(id)))),rows=fn(old);for(const r of rows){s.put(r);const row=pendingRow(r);if(row)pending.put(row);else pending.delete(r.id);}await done;return rows;}catch(e){try{tx.abort();}catch{}await done.catch(()=>{});throw e;}});}
    const records=()=>serial(()=>request(db.transaction('rounds').objectStore('rounds').getAll()));
    const due=(at,limit=50)=>serial(async()=>{
      limit=Math.max(1,Math.min(50,Math.floor(limit)||50));
      const tx=db.transaction(['rounds','pending']),pending=tx.objectStore('pending'),s=tx.objectStore('rounds');
      const ids=await new Promise((resolve,reject)=>{const ids=[],r=pending.index('at').openCursor();r.onerror=()=>reject(r.error);r.onsuccess=()=>{const c=r.result;if(!c||c.key>at||ids.length>=limit)return resolve(ids);ids.push(c.primaryKey);if(ids.length>=limit)return resolve(ids);c.continue();};});
      return (await Promise.all(ids.map(id=>request(s.get(id))))).filter(r=>r&&!r.outcome&&r.nextResultAt<=at);
    });
    // Prune only completed rounds, preserving pending outcomes and all atomic writes.
    const prune=now=>serial(async()=>{const tx=db.transaction(['rounds','pending'],'readwrite'),s=tx.objectStore('rounds'),pending=tx.objectStore('pending'),count=await request(s.count());let excess=Math.max(0,count-5000);await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);const r=s.index('close').openCursor();r.onsuccess=()=>{const c=r.result;if(!c)return;const v=c.value;if(v.close>=now-90*86400000&&!excess)return;if(v.outcome){c.delete();pending.delete(v.id);excess=Math.max(0,excess-1);}c.continue();};r.onerror=()=>reject(r.error);});});
    return {update,records,due,prune,close:()=>serial(()=>db.close())};
  }
  function phase(seconds){return [30,60,120,300,600].find(n=>seconds<=n)||900;}
  function create({storage,indexedDB=globalThis.indexedDB,store=archive(indexedDB),now=Date.now,getBook,onExitCandidate,onResultsUpdated}={}){
    let queue=Promise.resolve(),error='',lastAt=0,lastPrune=0;
    const serial=fn=>{const p=queue.then(fn);queue=p.catch(()=>{});return p;};
    async function observe(board,holdings){return serial(async()=>{
      if(!store){error='Local paper archive unavailable';return;}
      let at=now();const config=settings((await storage.get('matchdayPaperExitSettings')).matchdayPaperExitSettings),positions=new Map((holdings?.ok&&at>=holdings.at&&at-holdings.at<=65000?holdings.positions||[]:[]).map(p=>[p.ticker,p]));
      let eligible=(board?.rows||[]).filter(r=>r.market?.open<=at&&r.market.close>at&&!r.market.raceCoin);
      if(getBook){let index=0;const updated=new Array(eligible.length);async function worker(){while(index<eligible.length){const i=index++,row=eligible[i];if(!config.enabled||!positions.has(row.market.id)){updated[i]=row;continue;}let book;try{book=await getBook(row.market.id);}catch{}updated[i]={...row,market:{...row.market,yesBid:book?.yesBid??null,noBid:book?.noBid??null,yesBidSize:book?.yesBidSize??null,noBidSize:book?.noBidSize??null,bookAt:book?.ticker===row.market.id?book.at:0}};}}await Promise.all(Array.from({length:Math.min(4,eligible.length)},worker));eligible=updated;at=now();if(!holdings?.ok||at<holdings.at||at-holdings.at>65000)positions.clear();}
      const candidates=[];try{await store.update(eligible.map(r=>r.market.id),old=>eligible.map((row,i)=>{
        const m=row.market,e=MatchdayFifteen.estimate(m,row.chart,at),seconds=(m.close-at)/1000,anchor=[30,60,120,300,600].find(n=>seconds<=n&&seconds>=n-35);
        const motion=globalThis.MatchdayFifteenResearch?.capture(m,row.chart,at,row.rawIndex,row.btcReference);
        if(!e.ok){
          const r=old[i]|| (motion?{id:m.id,asset:m.asset,open:m.open,close:m.close,modelVersion:e.version,anchors:{},paperExits:[],nextResultAt:m.close+120000}:null);
          if(r&&r.close!==m.close)throw Error('Forecast identity changed');
          if(r&&motion)MatchdayFifteenResearch.record(r,motion,{quoteAt:m.quoteAt,yesAsk:m.yesAsk,noAsk:m.noAsk,yesBid:m.yesBid,noBid:m.noBid});
          if(r?.paper){r.paper.streak=0;r.paperStatus=e.reason;}return r;
        }
        const r=old[i]||{id:m.id,asset:m.asset,open:m.open,close:m.close,modelVersion:e.version,anchors:{},paperExits:[],nextResultAt:m.close+120000};
        if(r.close!==m.close)throw Error('Forecast identity changed');
        const sample={at,sourceAt:e.at,quoteAt:m.quoteAt,bookAt:m.bookAt??null,seconds,yes:e.yes,value:e.value,strike:m.strike,sigma:e.sigma,horizon:e.horizon,baselineYes:e.baselineYes??null,effective:e.effective??null,df:e.df??null,yesBid:m.yesBid??null,noBid:m.noBid??null,yesAsk:m.yesAsk??null,noAsk:m.noAsk??null};
        sample.research={schema:1,method:m.method??null,comparison:m.comparison??null,digits:m.digits??null,predictiveSigma:e.predictiveSigma??null};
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
        const p=positions.get(m.id);
        if(!p){if(r.paper)r.paper.streak=0;return r;}
        if(!['yes','no'].includes(p.side)||!finite(p.quantity)||p.quantity<=0||!finite(p.cost)||p.cost<0||p.cost>p.quantity){if(r.paper)r.paper.streak=0;r.paperStatus='Cost basis unavailable';return r;}
        const fingerprint=JSON.stringify([holdings.keyId||'primary',p.side,p.quantity,p.cost]);
        if(r.paper?.fingerprint!==fingerprint)r.paper={fingerprint,side:p.side,quantity:p.quantity,cost:p.cost,peak:0,streak:0,exited:r.paperExits.some(x=>x.fingerprint===fingerprint)};
        const paper=r.paper;if(paper.modelVersion!==e.version){paper.peak=0;paper.streak=0;paper.modelVersion=e.version;}const probability=p.side==='yes'?e.yes:1-e.yes,bid=m[p.side+'Bid'],size=m[p.side+'BidSize'];paper.peak=Math.max(paper.peak,probability);
        r.paperStatus=paper.exited?'Paper exited':!config.enabled?'Paper paused':'Watching';
        if(!config.enabled){paper.streak=0;return r;}
        const fresh=at>=m.quoteAt&&at-m.quoteAt<=12000&&(!getBook||at>=m.bookAt&&at-m.bookAt<=12000),weak=probability<config.confidence||paper.peak-probability>=config.drop,profit=finite(bid)?p.quantity*(bid-config.reservePerContract)-p.cost:null;
        if(!fresh||!finite(bid)||bid<=0||bid>=1||!finite(size)||size<p.quantity||profit===null||profit<config.minProfit||!weak){paper.streak=0;r.paperStatus=!fresh?'Quotes delayed':!finite(size)||size<p.quantity?'Bid depth unavailable':weak?'No paper profit after allowance':'Watching';return r;}
        if(paper.lastSourceAt===e.at||paper.lastQuoteAt===(getBook?m.bookAt:m.quoteAt))return r;
        paper.streak=paper.lastConfirmAt&&at-paper.lastConfirmAt<=65000?paper.streak+1:1;paper.lastSourceAt=e.at;paper.lastQuoteAt=getBook?m.bookAt:m.quoteAt;paper.lastConfirmAt=at;
        if(paper.streak<2){r.paperStatus='Confirming weakness';return r;}
        candidates.push({ticker:m.id,fingerprint,side:p.side,quantity:p.quantity,cost:p.cost,peak:paper.peak,probability,modelVersion:e.version});
        if(paper.exited)return r;
        // Paper accounting remains separate from the user-controlled exit adapter.
        paper.exited=true;r.paperStatus='Paper exited';r.paperExits.push({at,fingerprint,side:p.side,quantity:p.quantity,cost:p.cost,bid,bidSize:size,probability,peak:paper.peak,seconds,assumedCosts:config.reservePerContract*p.quantity,estimatedProfit:profit,reason:probability<config.confidence?'Below paper confidence threshold':'Probability fell from observed peak',rules:config,simulation:true});
        return r;
      }).filter(Boolean));lastAt=at;error='';for(const candidate of candidates)await onExitCandidate?.(candidate);if(at-lastPrune>3600000){await store.prune?.(at);lastPrune=at;}}
      catch(e){error='Couldn’t save paper research; existing records kept';throw e;}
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
        const r=old[i]||{id:m.id,asset:m.asset,open:m.open,close:m.close,modelVersion:e.version,anchors:{},paperExits:[],nextResultAt:m.close+120000};
        if(r.close!==m.close)throw Error('Forecast identity changed');
        r.priceWatches||=[];
        for(const row of matches){const {market:m,model:e,priceSignal:s}=row,w=MatchdayFifteen.priceWatch(m,null,at,e);
          if(!r.priceWatches.some(x=>x.side===w.side&&x.color===w.color&&x.version===w.version))r.priceWatches.push({...w,origin:'sidebar',at:s.at,sourceAt:e.at,quoteAt:m.quoteAt,modelVersion:e.version,yes:e.yes,value:e.value,strike:m.strike,seconds:(m.close-at)/1000,method:m.method,comparison:m.comparison,digits:m.digits});
        }
        return r;
      }));
      return valid.map(r=>[r.market.id,r.priceSignal.version,r.priceSignal.side,r.priceSignal.color].join('|'));
    });}
    let resultFlight;
    async function resolve(getResult,getResults){if(resultFlight)return resultFlight;resultFlight=(async()=>{if(!store)return;const at=now(),limit=getResults?50:4,pending=store.due?await store.due(at,limit):(await store.records()).filter(r=>!r.outcome&&r.nextResultAt<=at).sort((a,b)=>a.nextResultAt-b.nextResultAt).slice(0,limit);if(!pending.length)return;let found=[];try{found=getResults?await getResults(pending.map(r=>r.id)):await Promise.all(pending.map(r=>getResult(r.id).catch(()=>null)));}catch{}const map=new Map((found||[]).filter(Boolean).map(r=>[r.ticker,r]));let updated=0;await store.update(pending.map(r=>r.id),rows=>rows.filter(Boolean).map(r=>{if(r.outcome)return r;r.nextResultAt=at+300000;const result=map.get(r.id),terminal=result?.status==='settled'||result?.status==='finalized'&&finite(result.settledAt)&&result.settledAt<=now();if(terminal&&['yes','no'].includes(result.result)){r.outcome={at:result.at,result:result.result,source:'Kalshi confirmed settlement',nativeStatus:result.status,settledAt:result.settledAt??null,...(finite(result.expirationValue)?{expirationValue:result.expirationValue}:{})};updated++;}return r;}));if(updated)Promise.resolve().then(()=>onResultsUpdated?.()).catch(()=>{});})().finally(()=>resultFlight=undefined);return resultFlight;}
    async function report(exportData=false){await queue;const rows=store?await store.records():[],exits=rows.flatMap(r=>r.paperExits||[]),settled=rows.filter(r=>r.outcome&&r.first);const cohorts={};for(const base of settled)for(const r of [base,...Object.entries(base.models||{}).map(([modelVersion,m])=>({...m,modelVersion,outcome:base.outcome}))])for(const [stage,s]of Object.entries({first:r.first,...r.anchors})){const k=r.modelVersion+'|'+stage,c=cohorts[k]||={model:r.modelVersion,stage,rounds:0,brier:0,meanYes:0,yesRate:0};c.rounds++;c.brier+=(s.yes-Number(r.outcome.result==='yes'))**2;c.meanYes+=s.yes;c.yesRate+=Number(r.outcome.result==='yes');}
      const checks=new Map();for(const base of settled)for(const r of [base,...Object.entries(base.models||{}).map(([modelVersion,m])=>({...m,modelVersion,outcome:base.outcome}))]){const s=r.first,confidence=Math.max(s.yes,1-s.yes),band=Math.min(19,Math.floor(confidence*20)),key=r.modelVersion+'|'+band,c=checks.get(key)||{model:r.modelVersion,band:band*5+'–'+(band+1)*5+'%',samples:0,predicted:0,won:0,windows:new Set()};c.samples++;c.predicted+=confidence;c.won+=Number((s.yes>=.5?'yes':'no')===r.outcome.result);c.windows.add(base.close);checks.set(key,c);}
      const watchVersions=[...new Set([MatchdayFifteen.WATCH_VERSION||'price-watch-2',...rows.flatMap(r=>(r.priceWatches||[]).map(w=>w.version||'unknown'))])];
      const watchResults=watchVersions.flatMap(version=>['red','orange'].map(color=>{const samples=rows.flatMap(r=>(r.priceWatches||[]).filter(w=>w.color===color&&(w.version||'unknown')===version).map(w=>({...w,result:r.outcome?.result}))),settled=samples.filter(w=>w.result);return {version,color,recorded:samples.length,settled:settled.length,pricedSideWon:settled.filter(w=>w.side===w.result).length,oppositeSideWon:settled.filter(w=>w.side!==w.result).length};}));
      const summary={watchResults,mode:'paper',exitsOnly:true,liveOrders:false,scope:'15m direct positions',windows:new Set(rows.map(r=>r.close)).size,probabilityChecks:[...checks.values()].map(c=>({...c,windows:c.windows.size,predicted:c.predicted/c.samples,observed:c.won/c.samples})),lastAt,error,rounds:rows.length,settled:settled.length,exits:exits.length,estimatedProfit:exits.reduce((s,e)=>s+e.estimatedProfit,0),cohorts:Object.values(cohorts).map(c=>({...c,brier:c.brier/c.rounds,meanYes:c.meanYes/c.rounds,yesRate:c.yesRate/c.rounds})),notice:'Simulated exits at displayed bid and size; configured allowance is not a verified fee. No fills or live trades.'};
      if(!exportData)return summary;
      return {schema:1,kind:'matchday-fifteen-paper',exportedAt:now(),summary,records:rows.map(r=>({...r,paper:r.paper?{...r.paper,fingerprint:undefined}:null,paperExits:r.paperExits.map(e=>({...e,fingerprint:undefined}))}))};}
    return {observe,resolve,report,recordWatches,researchRecords:async()=>{await queue;return store?store.records():[];}};
  }
  globalThis.MatchdayPaperExits=Object.freeze({create,settings,DEFAULTS,archive,phase});
})();
