(() => {
  'use strict';
  const KEY='matchdayScoreRecovery',TTL=10*60000,MAX_BYTES=1500000;
  const fields=['id','sport','title','homeIndex','league','start','url','live','paused','pauseLabel','future','awaitingStart','extended','elapsedMinutes','remaining','stage','score','homeScore','awayScore','total','receivedAt','scoreSource','scoreUpdatedAt','redCards','stoppage','soccerPeriod','announcedAdded','projectionEndMinutes','scoreNote','scoreConflict','delayed','feedTimeUnknown','mainMarketOpen','marketKinds','marketLinks','comboEligible','comparisonAvailable','kalshiBroadcast','broadcast','polyBroadcast','timBroadcast','liveTvBroadcast','atpBroadcast','extraBroadcast','extraBroadcasts','soccerEvents','soccerStats'];
  function valid(data,now){
    return data?.schema===1&&Number.isFinite(data.fetchedAt)&&data.fetchedAt<=now&&now-data.fetchedAt<=TTL&&Array.isArray(data.games)&&data.games.length<=300&&data.games.every(g=>
      typeof g.id==='string'&&/^[a-z0-9-]+$/i.test(g.id)&&['soccer','hockey','nfl','ncaaf','tennis','basketball'].includes(g.sport)&&typeof g.title==='string'&&Number.isFinite(Date.parse(g.start))&&/^https:\/\/kalshi\.com\/markets\/[a-z0-9/-]+$/i.test(g.url||'')&&Number.isFinite(g.receivedAt)&&g.receivedAt<=now);
  }
  function reason(error){
    const text=String(error?.message||'');
    if(/rate.limit/i.test(text))return 'Kalshi is rate-limiting data.';
    if(/timeout|timed out|abort/i.test(text)||error?.name==='TimeoutError')return 'Score request timed out.';
    const status=/Kalshi data unavailable \((\d{3})\)/.exec(text);
    return status?'Kalshi data unavailable ('+status[1]+').':'Score feed temporarily unavailable.';
  }
  function create({storage,now=Date.now}){
    let saved,queue=Promise.resolve();
    const ready=storage.get(KEY).then(v=>{const d=v[KEY];if(valid(d,now())&&JSON.stringify(d).length*2<=MAX_BYTES)saved=d;}).catch(()=>{});
    function remember(data){
      const value={schema:1,fetchedAt:data.fetchedAt,games:data.games.map(g=>Object.fromEntries(fields.filter(k=>Object.hasOwn(g,k)).map(k=>[k,g[k]])))};
      if(!valid(value,now()))return;
      const json=JSON.stringify(value);if(json.length*2>MAX_BYTES)return;
      saved=JSON.parse(json);const write=saved;
      queue=queue.catch(()=>{}).then(()=>storage.set({[KEY]:write})).catch(()=>{});
    }
    async function recover(error,current){
      await ready;
      const data=current&&valid({...current,schema:1},now())?current:saved;
      if(!valid({...data,schema:1},now()))return null;
      return {games:data.games.map(g=>({...g,delayed:true,remaining:null,winEstimate:undefined,tennisBoard:undefined,tennisLive:undefined})),fetchedAt:data.fetchedAt,stale:true,error:reason(error)};
    }
    return {ready,remember,recover};
  }
  globalThis.MatchdayScoreCache=Object.freeze({create,valid,TTL,MAX_BYTES,KEY});
})();
