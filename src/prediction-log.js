(() => {
  'use strict';
  const KEY='matchdayPredictionLog',SCHEMA=1,INTERVAL=120000,DAY=86400000;
  const LIMITS={games:160,snapshots:72,bytes:1800000};
  const sports=['soccer','tennis','hockey','nfl','ncaaf','basketball'];
  const validId=id=>typeof id==='string'&&/^[a-z0-9_-]{1,100}$/i.test(id);
  const finite=n=>typeof n==='number'&&Number.isFinite(n);
  const count=n=>['number','string'].includes(typeof n)&&String(n).trim()!==''&&Number.isInteger(Number(n))&&Number(n)>=0&&Number(n)<=10000?Number(n):null;
  const label=(v,max=200)=>typeof v==='string'?v.slice(0,max):null;
  const pair=v=>v&&finite(v.home)&&finite(v.away)?{home:v.home,away:v.away}:null;
  const safeClone=v=>JSON.parse(JSON.stringify(v));
  function stagePhase(game,s) {
    if(game.sport==='tennis'){
      const sets=s.inputs?.board?.sets;if(!Array.isArray(sets)||sets.length!==2||!sets.every(Number.isInteger))return 'set-unknown';
      const target=s.forecast.format==='five'?3:2;return sets.every(n=>n===target-1)?'deciding-set':`set-${sets[0]+sets[1]+1}`;
    }
    const duration=game.sport==='soccer'?90:game.sport==='basketball'?48:60,elapsed=s.inputs?.elapsedMinutes??(finite(s.inputs?.remainingSeconds)?duration-s.inputs.remainingSeconds/60:null);
    return !finite(elapsed)?'clock-unknown':elapsed>=duration?'added-time':elapsed<duration/3?'early':elapsed<duration*2/3?'middle':'late';
  }
  function stageAnchor(game,s) {
    if(game.sport==='tennis'){
      const b=s.inputs?.board;if(!b||!Array.isArray(b.sets)||!Array.isArray(b.games)||b.sets.length!==2||b.games.length!==2||![...b.sets,...b.games].every(n=>Number.isInteger(n)&&n>=0))return null;
      const games=b.games[0]+b.games[1];return [0,4,8,12].includes(games)?`${stagePhase(game,s)} · ${games} games`:null;
    }
    const duration=game.sport==='soccer'?90:game.sport==='basketball'?48:60,elapsed=s.inputs?.elapsedMinutes??(finite(s.inputs?.remainingSeconds)?duration-s.inputs.remainingSeconds/60:null);
    const target=(game.sport==='soccer'?[5,15,30,45,60,75,85,90]:game.sport==='basketball'?[5,12,24,36,44]:[5,15,30,45,55]).find(n=>finite(elapsed)&&elapsed>=n&&elapsed<n+2);
    return target===undefined?null:`minute-${target}`;
  }
  function capture(g,now=Date.now()) {
    if(!g||!validId(g.id)||!sports.includes(g.sport)||!finite(Date.parse(g.start))||!g.live||g.paused||g.delayed||g.extended||g.scoreConflict||!finite(g.receivedAt)||now-g.receivedAt<0||now-g.receivedAt>65000)return null;
    const inputs={score:label(g.score),stage:label(g.stage),scheduledStart:g.start,receivedAt:g.receivedAt,providerUpdatedAt:finite(g.scoreUpdatedAt)?g.scoreUpdatedAt:null,providerTimeUnknown:g.feedTimeUnknown===true,scoreSource:label(g.scoreSource)||'Kalshi',remainingSeconds:finite(g.remaining)?g.remaining:null,elapsedMinutes:finite(g.elapsedMinutes)?g.elapsedMinutes:null};
    let forecast,modelVersion;
    if(g.sport==='tennis'){
      const e=g.winEstimate;
      if(!e||!finite(e.probability)||e.probability<0||e.probability>1||!finite(e.at)||now-e.at<0||now-e.at>65000||e.paused||e.transition||e.staleScore)return null;
      forecast={kind:'winner',scope:'completed-match',first:e.probability,displayedFirst:Math.max(1,Math.min(99,Math.round(e.probability*20)*5)),format:label(e.format)};
      inputs.serve=Array.isArray(e.serve)?e.serve.slice(0,2).map(p=>finite(p)?p:null):null;
      inputs.servicePointSample=finite(e.sample)?e.sample:0;inputs.limited=e.limited===true;inputs.serverUnknown=e.serverUnknown===true;
      inputs.historyBasis=label(e.historyBasis);inputs.historyUsed=e.historical===true;
      const b=g.tennisBoard;
      if(b){inputs.board={sets:b.sets?.slice(0,2),games:b.games?.slice(0,2),points:b.points?.slice(0,2),server:b.server,counts:b.counts?.slice(0,2).map(c=>({won:count(c.won),lost:count(c.lost),points:count(c.points),last10:count(c.last10)}))};inputs.historicalServe=g.tennisPrior?.serve?.slice(0,2);}
      modelVersion=e.version||'tennis-1';
      if(modelVersion!==(globalThis.MatchdayForecastControls?.version('tennis-1','tennis')||'tennis-1'))return null;
    }else{
      const p=globalThis.MatchdaySports.scoringPace(g,undefined,now);
      if(!p||!finite(p.projected))return null;
      const e=p.soccerEstimate;
      forecast={kind:'total',scope:'regulation',total:p.projected,displayedTotal:Number(p.projected.toFixed(1)),probabilities:e?{home:e.probabilities.home,draw:e.probabilities.draw,away:e.probabilities.away}:null};
      if(p.range)forecast.range=safeClone(p.range);
      inputs.homeScore=count(g.homeScore);inputs.awayScore=count(g.awayScore);inputs.total=count(g.total);
      inputs.history=pair(g.scoringPrior);inputs.historySources=Array.isArray(g.scoringPrior?.sources)?g.scoringPrior.sources.slice(0,5).map(s=>label(s)):[];
      inputs.announcedAdded=count(g.announcedAdded);inputs.forecastEnd=e?globalThis.MatchdaySports.soccerHorizon(g).end:p.forecastEnd;
      inputs.assumedAdded=e?.assumedAdded===true;inputs.rollingAdded=e?.rolling===true;
      inputs.used=Array.isArray(e?.used)?e.used.slice(0,10).map(s=>label(s)):[];
      if(p.hockeyEstimate){
        forecast.baselineTotal=p.hockeyEstimate.baseline;inputs.used=p.hockeyEstimate.used;
        inputs.hockeyAppliedState=safeClone(p.hockeyEstimate.state);
        const h=g.hockeyLive;inputs.hockey=Object.fromEntries(['ok','source','at','stale','live','remaining','intermission','homeScore','awayScore','shots','state','stateSource','stateAt'].filter(k=>h[k]!==undefined).map(k=>[k,safeClone(h[k])]));
      }
      if(g.sport==='soccer'){
        const data=(g.soccerLiveData||[g.soccerEvents,g.soccerStats]).filter(Boolean).flatMap(d=>Array.isArray(d.parts)?d.parts:[d]).filter(d=>!d.observation||d.observation.home===g.homeScore&&d.observation.away===g.awayScore),rows=globalThis.MatchdaySoccerEvents?.pickStats(data,now)||{};
        inputs.stats=Object.fromEntries(['onTarget','shots','xg','possession'].filter(k=>rows[k]).map(k=>[k,{...pair(rows[k]),at:finite(rows[k].at)?rows[k].at:null,stale:rows[k].stale===true}]));
        inputs.redCards=Object.fromEntries(['home','away'].map(side=>[side,(g.redCards?.[side]||[]).slice(0,5).map(c=>({player:label(c.player),time:label(c.time),affectsPlayers:c.affectsPlayers!==false}))]));
        inputs.personnel=e?.personnel?safeClone(e.personnel):null;
      }
      modelVersion=e?'soccer-1':p.hockeyEstimate?'hockey-1':'pace-1';
      const winner=globalThis.MatchdayWinnerResearch?.estimate(g,p);if(winner)forecast.winnerResearch=winner;
    }
    const controls=globalThis.MatchdayForecastControls;if(controls?.custom(g.sport)){if(g.sport!=='tennis')modelVersion=controls.version(modelVersion,g.sport);inputs.forecastSettings={...controls.get(g.sport)};}
    return {game:{id:g.id,start:g.start,title:label(g.title),sport:g.sport,league:label(g.league),homeIndex:[0,1].includes(g.homeIndex)?g.homeIndex:null},snapshot:{at:now,modelVersion,forecast,inputs}};
  }
  function result(record,live,now=Date.now()) {
    if(!live||live.milestone_id!==record.game.id)return null;
    const d=live.details||{},status=[d.status,d.widget_status,d.match_status,d.status_text].filter(v=>typeof v==='string').join(' ');
    if(d.result_pending===true||d.is_under_review===true||d.pending_try===true)return null;
    if(/\b(cancelled|canceled|abandoned|retired|walkover)\b/i.test(status))return {state:'excluded',reason:'Cancelled, abandoned, retired or walkover',at:now,source:'Kalshi',status:label(status)};
    if(!/\b(closed|finished|ended|complete|completed|final)\b/i.test(status)||/\b(live|inprogress|in_progress|in progress|halftime|postponed|suspended|delayed|interrupted|paused)\b/i.test(status))return null;
    const base={state:'verified',at:now,source:'Kalshi',status:label(status)};
    if(record.game.sport==='tennis'){
      const ids=record.competitors,order=ids?.map(id=>id===d.competitor1_id?1:id===d.competitor2_id?2:null);
      if(!order||order.includes(null)||order[0]===order[1])return null;
      const sets=order.map(i=>count(d[`competitor${i}_overall_score`])),format=record.snapshots[0]?.forecast.format,target=format==='five'?3:['three','major-three','match','doubles'].includes(format)?2:null;
      if(!target||sets.includes(null)||sets[0]+sets[1]!==count(d.completed_rounds))return null;
      const winner=sets[0]===target&&sets[1]<target?0:sets[1]===target&&sets[0]<target?1:null;
      if(winner===null||d.winner!==ids[winner])return null;
      // A retirement can be marked closed too: every credited set must have a
      // completed score, including a deciding match tiebreak where applicable.
      const rounds=order.map(i=>d[`competitor${i}_round_scores`]);
      if(rounds.some(r=>!Array.isArray(r)||r.length<d.completed_rounds))return null;
      const credited=[0,0];
      for(let i=0;i<d.completed_rounds;i++){
        const scores=rounds.map(r=>count(r[i]?.score));if(scores.includes(null))return null;
        const hi=Math.max(...scores),lo=Math.min(...scores),matchTB=['match','doubles'].includes(format)&&i===2;
        if(!(matchTB?hi>=10&&hi-lo>=2:hi===6&&lo<=4||hi===7&&(lo===5||lo===6)))return null;
        credited[scores[0]>scores[1]?0:1]++;
      }
      if(credited.some((v,i)=>v!==sets[i]))return null;
      return {...base,scope:'completed-match',winner,sets};
    }
    let home,away;
    if(record.game.sport==='soccer'){
      home=count(d.home_regulation_score);away=count(d.away_regulation_score);
      if(home===null||away===null){
        const periods=d.period_scores;
        if(Array.isArray(periods)&&[1,2].every(n=>periods.filter(p=>p.number===n&&p.type==='regular_period'&&count(p.home_score)!==null&&count(p.away_score)!==null).length===1)){
          const regular=periods.filter(p=>[1,2].includes(p.number)&&p.type==='regular_period');home=regular.reduce((s,p)=>s+count(p.home_score),0);away=regular.reduce((s,p)=>s+count(p.away_score),0);
        }else return null; // Do not confuse aggregate/extra-time goals with regulation.
      }
    }else{
      const period=count(record.game.sport==='hockey'?d.period??d.current_period:record.game.sport==='basketball'?d.period??d.quarter:d.quarter),end=record.game.sport==='hockey'?3:4;
      if(period===null||period<end)return null;
      home=count(d.home_points??d.home_score??d.home_goals);away=count(d.away_points??d.away_score??d.away_goals);
      if(period>end||/overtime|shootout|\bOT\b/i.test(status))return {...base,state:'excluded',reason:'Overtime final; regulation total not verified',...(home!==null&&away!==null?{researchWinner:{scope:'completed-match',winner:home>away?'home':home<away?'away':'draw'}}:{})};
    }
    if(home===null||away===null)return null;
    return {...base,scope:'regulation',home,away,total:home+away,winner:home>away?'home':home<away?'away':'draw',...(record.game.sport!=='soccer'?{researchWinner:{scope:'completed-match',winner:home>away?'home':home<away?'away':'draw'}}:{})};
  }
  function summary(log,error=null) {
    const records=log.records||[],rows=[];
    const groups=[...new Set(records.map(r=>r.game.sport+'|'+r.snapshots[0]?.modelVersion))];
    for(const group of groups){
      const [sport,modelVersion]=group.split('|'),matches=records.filter(r=>r.game.sport===sport&&r.snapshots[0]?.modelVersion===modelVersion&&r.outcome?.state==='verified'),totals=matches.filter(r=>finite(r.snapshots[0]?.forecast.total)&&finite(r.outcome.total));
      const forecasts=matches.map(r=>({forecast:r.snapshots[0]?.forecast,outcome:r.outcome})),winner=forecasts.filter(r=>r.forecast?.kind==='winner'),soccer=forecasts.filter(r=>r.forecast?.probabilities);
      const brier=winner.length?winner.reduce((s,r)=>s+(r.forecast.first-(r.outcome.winner===0?1:0))**2,0)/winner.length:soccer.length?soccer.reduce((s,r)=>s+['home','draw','away'].reduce((v,k)=>v+(r.forecast.probabilities[k]-(r.outcome.winner===k?1:0))**2,0),0)/soccer.length:null;
      if(matches.length)rows.push({sport,modelVersion,matches:matches.length,totalMatches:totals.length,totalMAE:totals.length?totals.reduce((s,r)=>s+Math.abs(r.snapshots[0].forecast.total-r.outcome.total),0)/totals.length:null,brier});
    }
    return {schema:SCHEMA,startedAt:log.startedAt,updatedAt:log.updatedAt,games:records.length,snapshots:records.reduce((n,r)=>n+r.snapshots.length,0),verified:records.filter(r=>r.outcome?.state==='verified').length,excluded:records.filter(r=>r.outcome?.state==='excluded').length,pending:records.filter(r=>!r.outcome).length,trimmedGames:log.trimmedGames||0,trimmedSnapshots:log.trimmedSnapshots||0,metrics:rows,stageMetrics:stageMetrics(records),error};
  }
  function stageMetrics(records){
    const groups=new Map(),labels={soccer:[30,45,60,75,85],hockey:[15,30,45,55],nfl:[15,30,45,55],ncaaf:[15,30,45,55],basketball:[12,24,36,44]};
    for(const r of records){const o=r.outcome,primary=o?.state==='verified'&&o.source==='Kalshi'&&o.scope===(r.game.sport==='tennis'?'completed-match':'regulation'),research=o?.source==='Kalshi'&&['verified','excluded'].includes(o.state)&&o.researchWinner?.scope==='completed-match'&&['home','draw','away'].includes(o.researchWinner.winner);if(!primary&&!research)continue;
      const seen=new Set();for(const s of [...r.snapshots].sort((a,b)=>a.at-b.at)){
        const stage=stageAnchor(r.game,s),wanted=r.game.sport==='tennis'?['set-1 · 4 games','set-2 · 4 games','deciding-set · 4 games'].includes(stage):(labels[r.game.sport]||[]).some(n=>stage==='minute-'+n);
        if(!wanted||!finite(s.at)||s.at>=o.at||s.at<Date.parse(r.game.start)||!finite(s.inputs?.receivedAt)||s.at-s.inputs.receivedAt<0||s.at-s.inputs.receivedAt>65000)continue;
        const tag=s.modelVersion+'|'+stage,key=r.game.sport+'|'+tag,g=groups.get(key)||{sport:r.game.sport,modelVersion:s.modelVersion,stage,matches:0,totalErrors:[],bias:[],winnerScores:[],researchScores:[],coverage:{stats:0,history:0,providerTimeUnknown:0}},f=s.forecast||{};
        const add=(p,arr,winner=r.game.sport==='tennis'?o.winner:['home','draw','away'].indexOf(o.winner))=>{if(!p||p.some(v=>!finite(v)||v<0||v>1)||Math.abs(p.reduce((a,b)=>a+b,0)-1)>1e-6||!Number.isInteger(winner)||winner<0||winner>=p.length)return;arr.push({won:Number(p.indexOf(Math.max(...p))===winner),confidence:Math.max(...p),brier:p.length===2?(p[0]-Number(winner===0))**2:p.reduce((sum,v,i)=>sum+(v-Number(winner===i))**2,0)});};
        if(primary&&!seen.has(tag)){seen.add(tag);g.matches++;
          if(f.scope===o.scope&&finite(f.total)&&finite(o.total)){g.totalErrors.push(Math.abs(f.total-o.total));g.bias.push(f.total-o.total);}
          if(f.scope===o.scope)add(r.game.sport==='tennis'?[f.first,1-f.first]:f.probabilities&&['home','draw','away'].map(k=>f.probabilities[k]),g.winnerScores);
          if(Object.keys(s.inputs.stats||{}).length||s.inputs.hockey)g.coverage.stats++;if(s.inputs.history||s.inputs.historyUsed)g.coverage.history++;if(s.inputs.providerTimeUnknown)g.coverage.providerTimeUnknown++;
        }
        const v=f.winnerResearch,winnerTag=v?.version+'|'+stage;if(research&&v?.researchOnly===true&&v.scope==='completed-match'&&!seen.has(winnerTag)&&(!g.researchVersion||g.researchVersion===v.version)){seen.add(winnerTag);g.researchVersion=v.version;add(['home','draw','away'].map(k=>v.probabilities?.[k]),g.researchScores,['home','draw','away'].indexOf(o.researchWinner.winner));}
        groups.set(key,g);
      }
    }
    const avg=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null,stats=a=>({matches:a.length,accuracy:avg(a.map(v=>v.won)),meanConfidence:avg(a.map(v=>v.confidence)),brier:avg(a.map(v=>v.brier))});
    return [...groups.values()].map(g=>({sport:g.sport,modelVersion:g.modelVersion,stage:g.stage,matches:g.matches,totalMatches:g.totalErrors.length,totalMAE:avg(g.totalErrors),totalBias:avg(g.bias),winner:stats(g.winnerScores),researchWinner:{...stats(g.researchScores),version:g.researchVersion||null,researchOnly:true},coverage:g.coverage}));
  }
  function create({storage,now=()=>Date.now(),version='unknown',onResultsUpdated,archive=globalThis.MatchdayPredictionArchive?.create({now})}={}) {
    let log,durableLog,queue=Promise.resolve(),lastError=null,reportCache;const pendingHistory=new Map(),knownFinals=new Set();
    const ready=storage.get(KEY).then(v=>{
      const saved=v[KEY];if(saved&&saved.schema!==SCHEMA)throw Error('Prediction log version is unsupported');
      log=saved||{schema:SCHEMA,startedAt:now(),updatedAt:null,records:[],trimmedGames:0,trimmedSnapshots:0};
      if(!Array.isArray(log.records))throw Error('Prediction log could not be read');
      durableLog=safeClone(log);
    });
    const archiveReady=ready.then(async()=>{if(archive)try{await archive.put(log.records);for(const id of await archive.closedIds?.()||[])knownFinals.add(id);for(const row of await archive.pending())if(!log.records.some(r=>r.game.id===row.game.id))pendingHistory.set(row.game.id,row);}catch{lastError='Couldn’t open the prediction archive. Export history to keep a copy.';}});archiveReady.catch(()=>{});
    const enqueue=fn=>{const task=queue.then(async()=>{
      await ready;await archiveReady;const pendingBefore=new Map([...pendingHistory].map(([id,r])=>[id,safeClone(r)]));
      try{return await fn();}catch(e){pendingHistory.clear();for(const [id,r] of pendingBefore)pendingHistory.set(id,r);throw e;}
    });queue=task.catch(()=>{});return task;};
    const prune=()=>{
      for(const r of log.records)if(r.snapshots.length>LIMITS.snapshots){log.trimmedSnapshots+=r.snapshots.length-LIMITS.snapshots;r.snapshots=[r.snapshots[0],...r.snapshots.slice(-(LIMITS.snapshots-1))];}
      const sort=()=>log.records.sort((a,b)=>Number(Boolean(b.outcome))-Number(Boolean(a.outcome))||a.snapshots.at(-1).at-b.snapshots.at(-1).at);
      sort();while(log.records.length>LIMITS.games){const row=log.records.shift();if(archive&&!row.outcome)pendingHistory.set(row.game.id,row);log.trimmedGames++;}
      // Shed repeated detail before entire matches; the archive already retains
      // originals and fixed-stage anchors independently of this small hot cache.
      if(archive)for(const r of [...log.records].sort((a,b)=>b.snapshots.length-a.snapshots.length)){
        if(JSON.stringify(log).length*2<=LIMITS.bytes)break;
        const compact=MatchdayPredictionArchive.compact(r);log.trimmedSnapshots+=r.snapshots.length-compact.snapshots.length;r.snapshots=compact.snapshots;
      }
      while(JSON.stringify(log).length*2>LIMITS.bytes&&log.records.length>1){const row=log.records.shift();if(archive&&!row.outcome)pendingHistory.set(row.game.id,row);log.trimmedGames++;}
    };
    async function save(changed){
      reportCache=undefined;
      if(archive)try{await archive.put(changed);}catch{log=safeClone(durableLog);lastError='Couldn’t save the prediction archive. Existing saved history was retained.';throw Error(lastError);}
      prune();log.updatedAt=now();try{await storage.set({[KEY]:safeClone(log)});durableLog=safeClone(log);lastError=null;}catch{log=safeClone(durableLog);lastError='Couldn’t save predictions. Export the log to keep a copy.';throw Error(lastError);}
    }
    function record(games,{origin='background',milestones=[]}={}){return enqueue(async()=>{
      const changed=new Map(),at=now();
      for(const g of games.slice(0,200)){
        if(knownFinals.has(g.id))continue;
        const observation=capture(g,at);if(!observation)continue;
        let row=log.records.find(r=>r.game.id===g.id);
        if(!row&&pendingHistory.has(g.id)){row=pendingHistory.get(g.id);pendingHistory.delete(g.id);log.records.push(row);}
        if(row?.outcome)continue;
        const last=row?.snapshots.at(-1);
        // Sidebar observations are kept separately: they may include freshly
        // loaded event/lineup data not present in a background observation.
        const previous=row?.snapshots.findLast(s=>s.origin===origin);
        const changedHockey=previous&&g.sport==='hockey'&&at-previous.at>=15000&&JSON.stringify(previous.inputs?.hockeyAppliedState||null)!==JSON.stringify(observation.snapshot.inputs.hockeyAppliedState||null);
        if(previous&&at-previous.at<INTERVAL&&previous.modelVersion===observation.snapshot.modelVersion&&!changedHockey)continue;
        if(!row){row={game:observation.game,snapshots:[],nextCheckAt:at+15*60000};log.records.push(row);}
        const m=milestones.find(m=>m.id===g.id);
        if(g.sport==='tennis'&&m?.details?.first_competitor_id&&m.details?.second_competitor_id)row.competitors=[m.details.first_competitor_id,m.details.second_competitor_id];
        // Identical worker/sidebar estimates in the same window need only one copy.
        if(last&&at-last.at<INTERVAL&&JSON.stringify(last.forecast)===JSON.stringify(observation.snapshot.forecast)&&JSON.stringify(last.inputs)===JSON.stringify(observation.snapshot.inputs))continue;
        row.snapshots.push({...observation.snapshot,origin,extensionVersion:version});changed.set(row.game.id,row);
      }
      if(changed.size)await save([...changed.values()]);return summary(log,lastError);
    });}
    function settle(lives,{checkedIds=[]}={}){return enqueue(async()=>{
      const changed=[],at=now(),checked=new Set(checkedIds);
      for(const r of [...log.records,...pendingHistory.values()].filter((r,i,all)=>all.findIndex(x=>x.game.id===r.game.id)===i)){
        if(r.outcome)continue;
        const outcome=result(r,lives.get(r.game.id),at);
        if(outcome)r.outcome=outcome;
        if(checked.has(r.game.id)){r.nextCheckAt=at+15*60000;r.lastCheckAt=at;}
        if(outcome||checked.has(r.game.id))changed.push(r);
      }
      if(changed.length)await save(changed);for(const r of changed)if(r.outcome){pendingHistory.delete(r.game.id);knownFinals.add(r.game.id);}
      if(changed.some(r=>r.outcome))Promise.resolve().then(()=>onResultsUpdated?.(changed.filter(r=>r.outcome).map(r=>r.game.id))).catch(()=>{});return summary(log,lastError);
    });}
    // Score polling may read the in-memory due list while a journal write is
    // pending; it must never queue behind slow/full browser storage.
    async function dueIds(){await ready;return [...new Map([...log.records,...pendingHistory.values()].map(r=>[r.game.id,r])).values()].filter(r=>!r.outcome&&now()-r.snapshots.at(-1).at<7*DAY&&now()>=(r.nextCheckAt||0)).sort((a,b)=>(a.lastCheckAt||0)-(b.lastCheckAt||0)).slice(0,20).map(r=>r.game.id);}
    function retryResults(){return enqueue(()=>{for(const r of [...log.records,...pendingHistory.values()])if(!r.outcome&&now()-r.snapshots.at(-1).at<7*DAY)r.nextCheckAt=0;});}
    function report(){return enqueue(async()=>{if(!reportCache){const records=await researchRecords();reportCache={...summary({...log,records},lastError),archive:archive?.status()||null};}return safeClone({...reportCache,error:lastError});});}
    async function researchRecords(ids){
      const records=new Map();if(typeof archive?.records==='function')for(const row of await archive.records(ids))records.set(row.game.id,row);
      for(const row of log.records.filter(r=>!Array.isArray(ids)||ids.includes(r.game.id)))records.set(row.game.id,archive?MatchdayPredictionArchive.merge(records.get(row.game.id),row,false):row);
      return safeClone([...records.values()]);
    }
    function exportData(){return enqueue(async()=>{
      const rows=await researchRecords();return {schema:SCHEMA,exportedAt:now(),summary:summary({...log,records:rows},lastError),archive:archive?.status()||null,sampling:{intervalSeconds:INTERVAL/1000,perGameLimit:LIMITS.snapshots,gameLimit:LIMITS.games,byteBudget:LIMITS.bytes,automaticResultRetryDays:7,evaluation:'First retained forecast per match plus fixed-stage anchors. Archive preserves original first forecasts; detailed polls may be compacted.',scope:'Sport outcomes only; not market settlement or trading returns.'},records:rows};
    });}
    return {record,settle,dueIds,retryResults,report,exportData,researchRecords:ids=>enqueue(()=>researchRecords(ids))};
  }
  globalThis.MatchdayPredictionLog=Object.freeze({capture,result,summary,stageMetrics,create,stageAnchor,stagePhase,LIMITS});
})();
