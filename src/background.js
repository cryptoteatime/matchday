importScripts('panel-launcher.js','soccer-caution.js','score-cache.js','updates.js','forecast-controls.js','sidebar-check.js','sports-research-plan.js','sports-research.js','research-candidate.js','research-math.js','research-review.js','blue-review.js','fifteen-indicators.js','fifteen-research.js','fifteen-history.js','blue-indicator-plan.js','blue-indicator-math.js','blue-indicator-review.js','paper-export.js','fifteen.js','fifteen-view.js','blue-observer.js','fifteen-wire.js','fifteen-stream.js','fifteen-bridge.js','soccer-events.js','soccer-coverage.js','sports.js','soccer-model.js','hockey-model.js','winner-research.js','prediction-log.js','prediction-archive.js','forecast.js','feed-checks.js','settings.js','tennis.js','markets.js','tracking.js','tennis-context.js','context.js','live-backup.js','league-ranks.js','additional-feeds.js','hockey-feed.js','comparison.js','nba-availability.js','streams.js','polymarket-streams.js','portfolio.js','tim-streams.js','livetv.js','atp-streams.js','watch-catalog.js','sofascore.js','sofascore-standings.js','sofa-window.js','gemini-clubs.js');
const updates=MatchdayUpdates.create({storage:chrome.storage.local,fetch:(...args)=>fetch(...args),version:chrome.runtime.getManifest?.().version||'1.76.0'});
const sidebarCheck=typeof chrome.runtime.getContexts==='function'?MatchdaySidebarCheck.broker(chrome.runtime,{sources:async()=>({collector:await sofaHost.status(),...await sofaPages.inspect()})}):null;
const fifteen=MatchdayFifteen.create({fetch:(url,options)=>portfolio.marketData?portfolio.marketData(url,options):fetch(url,options),storage:chrome.storage.local});
let researchReview,blueReview,blueIndicatorReview;
const fifteenHistory=MatchdayFifteenHistory.create({onResultsUpdated:changedIds=>{researchReview?.check();blueReview?.check({changedIds});blueIndicatorReview?.check({changedIds});},onBlueUpdated:changedIds=>{blueReview?.check({changedIds});blueIndicatorReview?.check({changedIds});},storage:chrome.storage.local});
researchReview=MatchdayResearchReview.create({storage:chrome.storage.local,records:()=>fifteenHistory.comparisonRecords(),candidate:MatchdayResearchCandidate,evidence:fifteenHistory.comparisonEvidence});
researchReview.check().catch(()=>{});
blueReview=MatchdayBlueReview.create({storage:chrome.storage.local,records:ids=>fifteenHistory.blueRecords(ids),evidence:fifteenHistory.comparisonEvidence});
blueReview.check().catch(()=>{});
blueIndicatorReview=MatchdayBlueIndicatorReview.create({storage:chrome.storage.local,records:ids=>fifteenHistory.blueRecords(ids,{openAtOrAfter:MatchdayBlueIndicatorPlan.futureOpenAtOrAfter}),evidence:fifteenHistory.comparisonEvidence});
blueIndicatorReview.check().catch(()=>{});
const blueObserver=MatchdayBlueObserver.create({storage:chrome.storage.local,record:rows=>fifteenHistory.recordBlue(rows,{observer:'background'})});
let blueFlight,blueAttempt=0,sharedBoardFlight,sharedBoard,sharedBoardAt=0;
function readBlueBoard(){if(sharedBoard&&Date.now()>=sharedBoardAt&&Date.now()-sharedBoardAt<=1000)return Promise.resolve(fifteen.snapshot?.()||sharedBoard);if(!sharedBoardFlight)sharedBoardFlight=Promise.resolve().then(()=>fifteen.read()).then(data=>{sharedBoard=data;sharedBoardAt=Date.now();return data;}).finally(()=>{sharedBoardFlight=undefined;});return sharedBoardFlight;}
async function blueTick(){if(blueFlight)return blueFlight;if(Date.now()-blueAttempt<4500)return;blueAttempt=Date.now();blueFlight=(async()=>{await MatchdayForecastControls.ready;const data=await readBlueBoard();fifteenStream.watch(data.rows,{until:Date.now()+45000}).catch(()=>{});await blueObserver.observe(data);return data;})().catch(()=>{}).finally(()=>{blueFlight=undefined;});return blueFlight;}

let historyFlight,lastFullScan=0,monitorFlight,priceLease=0;
async function ensureMonitor(prices=false){if(prices)priceLease=Date.now()+45000;if(!chrome.offscreen?.createDocument||!chrome.runtime.getContexts)return;if(monitorFlight)return monitorFlight;monitorFlight=(async()=>{const url=chrome.runtime.getURL('monitor.html'),contexts=await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[url]});if(!contexts.length)await chrome.offscreen.createDocument({url:'monitor.html',reasons:['WORKERS'],justification:'Run shared read-only price streaming and forecast collection without a visible sidebar.'});})().catch(()=>{}).finally(()=>monitorFlight=undefined);return monitorFlight;}
function historyTick(){if(historyFlight)return historyFlight;historyFlight=(async()=>{await MatchdayForecastControls.ready;blueReview?.retryDue().catch(()=>{});blueIndicatorReview?.retryDue().catch(()=>{});if(Date.now()-lastFullScan<30000)return;lastFullScan=Date.now();const board=await readBlueBoard();await fifteenHistory.observe(fifteen.researchBoard(board));fifteenHistory.resolve(t=>fifteen.result(t),typeof fifteen.results==='function'?ids=>fifteen.results(ids):undefined).catch(()=>{});})().catch(()=>{}).finally(()=>historyFlight=undefined);return historyFlight;}
let sportsResearch;
const predictionLog=MatchdayPredictionLog.create({onResultsUpdated:changedIds=>sportsResearch?.check({changedIds}),storage:chrome.storage.local,version:chrome.runtime.getManifest?.().version||'unknown'});
sportsResearch=MatchdaySportsResearch.create({storage:chrome.storage.local,records:ids=>predictionLog.researchRecords(ids)});
sportsResearch.check().catch(()=>{});
const comparisons = MatchdayContext.create({fetch:(...args)=>fetch(...args),storage:chrome.storage.local});
const forecasts=MatchdayForecast.create({storage:chrome.storage.local});
const feedChecks=MatchdayFeedChecks.create({fetch:(...args)=>fetch(...args),storage:chrome.storage.local});
const leagueRanks=MatchdayLeagueRanks.create({resource:comparisons.resource,fallback:m=>sofaPages.ranksForGame(m)});
const liveBackup = MatchdayLiveBackup.create({fetch:(...args)=>fetch(...args),storage:chrome.storage.local,historyResource:comparisons.resource});
const hockeyFeed=MatchdayHockeyFeed.create({resource:comparisons.resource,liveBackup,storage:chrome.storage.local});
const soccerCoverage=MatchdaySoccerCoverage.create({storage:chrome.storage.local,keyless:async m=>{
  const parts=[];try{const r=await liveBackup.timeline(m);if(r)parts.push(r);}catch{}
  if(!MatchdaySoccerCoverage.complete(MatchdaySoccerCoverage.merge(parts,Date.now()),Date.now()))try{
    const r=await comparisons.resource('kalshi-events',m.id,BASE+'/live_data/milestone/'+m.id+'/game_stats',{ttl:120000,maxStale:360000,parse:text=>MatchdaySoccerEvents.kalshi(m,{},JSON.parse(text),Date.now())});
    if(r.data)parts.push({...r.data,at:r.at,stale:Boolean(r.stale)});
  }catch{}
  return parts;
},backup:m=>comparisons.soccerMatchStats(m),publish:async(entry,data)=>{
  const current=cache?.games.find(g=>g.id===entry.game.id&&g.start===entry.game.start&&g.live&&!g.extended);if(!current)return;
  const merged=MatchdaySoccerCoverage.merge([data,current.soccerStats],Date.now());if(merged)publishSupplements([{...entry,game:{...entry.game,soccerStats:merged}}],['soccerStats']);
}});
const nbaAvailability=MatchdayNBAAvailability.create({resource:comparisons.resource});
const additionalFeeds=MatchdayAdditionalFeeds.create({storage:chrome.storage.local,resource:comparisons.resource,liveBackup});
const broadcasts = MatchdayStreams.create({fetch:(...args)=>fetch(...args),storage:chrome.storage.local});
const polymarketStreams=MatchdayPolymarketStreams.create({fetch:(...args)=>fetch(...args),storage:chrome.storage.local});
const timStreams=MatchdayTimStreams.create({fetch:(...args)=>fetch(...args),storage:chrome.storage.local});
const atpStreams=MatchdayATPStreams.create({storage:chrome.storage.local});
const watchCatalog=MatchdayWatchCatalog.create({fetch:(...args)=>fetch(...args),storage:chrome.storage.local});
const liveTv=MatchdayLiveTV.create({fetch:(...args)=>fetch(...args),storage:chrome.storage.local});
const sofaHost=MatchdaySofaWindow.create({storage:chrome.storage.local,tabs:chrome.tabs,windows:chrome.windows,runtime:chrome.runtime});
const sofaPages=MatchdaySofascore.create({storage:chrome.storage.local,tabs:sofaHost,runtime:chrome.runtime,publish:()=>{
  const entries=[];let scoreChanged=false;for(const m of discovery){const game=cache?.games.find(g=>g.id===m.id&&g.start===m.start_date);if(!game)continue;const before=JSON.stringify([game.score,game.elapsedMinutes,game.delayed,game.scoreSourceAt]);if(attachSofascore(m,game))entries.push({milestone:m,game});if(before!==JSON.stringify([game.score,game.elapsedMinutes,game.delayed,game.scoreSourceAt]))scoreChanged=true;}
  if(entries.length)publishSupplements(entries,['soccerStats','soccerPage','leagueRanks']);
  if(scoreChanged&&cache){cache={...cache,fetchedAt:Math.max(Date.now(),cache.fetchedAt+1)};scoreRecovery.remember(cache);chrome.runtime.sendMessage?.({type:'matchday:scores-updated',...cache}).catch(()=>{});updateBadge(cache).catch(()=>{});}
}});
const geminiClubs=MatchdayGeminiClubs.create({storage:chrome.storage.local,fetch:(...args)=>fetch(...args),remember:(m,refs)=>sofaPages.rememberClubs(m,refs)});
function attachSofascore(m,game){if(game.sport!=='soccer')return false;const beforeRanks=JSON.stringify(game.leagueRanks),ranks=sofaPages.ranksForGame(m)||sofaPages.validateRanks(m,game.leagueRanks);if(ranks)game.leagueRanks=ranks;else delete game.leagueRanks;const ranksChanged=beforeRanks!==JSON.stringify(game.leagueRanks);const score=sofaPages.scoreForGame(m,game);if(score)Object.assign(game,score);const page=sofaPages.forGame(m,game);if(!page)return Boolean(score||ranks||ranksChanged);game.soccerPage=page;if(page.statsData){const merged=MatchdaySoccerCoverage.merge([game.soccerStats,page.statsData],Date.now());if(merged)game.soccerStats=merged;}return true;}
const portfolio=MatchdayPortfolio.create({fetch:(...args)=>fetch(...args),storage:chrome.storage.local,bootstrap:async()=>{
  const response=await fetch(chrome.runtime.getURL('portfolio.local.json'),{credentials:'omit',cache:'no-store'});
  return response.ok?response.json():null;
}});
let fifteenPush;
const fifteenWire=MatchdayFifteenWire.publisher();
function publishFifteen(data){blueObserver.observe(data).catch(()=>{});const frame=fifteenWire.encode({...data,checkedAt:Date.now()});chrome.runtime.sendMessage?.({type:'matchday:fifteen-wire',frame}).catch(()=>{});return frame;}
const PriceSocket=MatchdayFifteenBridge.background({chrome,ensure:()=>ensureMonitor(true)});
const fifteenStream=MatchdayFifteenStream.create({Socket:PriceSocket,auth:()=>portfolio.streamAuth?.(),rules:chrome.declarativeNetRequest,extensionId:chrome.runtime.id,storage:chrome.storage.local,onStatus:s=>fifteen.setStreaming?.(s.connected&&s.quotes),onData:message=>{
  const accepted=fifteen.ingest?.(message);if(!accepted)return false;
  if(!fifteenPush)fifteenPush=setTimeout(()=>{fifteenPush=undefined;const data=fifteen.snapshot?.();if(data)publishFifteen(data);},1000);
  return true;
}});
MatchdayPaperExport.listen({runtime:chrome.runtime,exportData:async mode=>{if(mode==='checks'){const data=MatchdayPaperExport.checks(await fifteenHistory.comparisonRecords());data.summary.blueIndicatorComparison=await blueIndicatorReview.status();return data;}const data=await fifteenHistory.report(true);data.summary.comparison=await researchReview.status({includeEvidence:true});data.summary.blueComparison=await blueReview.status({includeEvidence:true});data.summary.blueIndicatorComparison=await blueIndicatorReview.status({includeEvidence:true});data.summary.feed={...fifteen.status?.(),stream:{...fifteenStream.status(),bridge:PriceSocket.status?.()}};return data;}});
chrome.webRequest?.onSendHeaders.addListener(d=>fifteenStream.observeHandshake(d),{urls:['wss://external-api-ws.kalshi.com/trade-api/ws/v2'],types:['websocket']},['requestHeaders','extraHeaders']);
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(console.error);
const panelLauncher=MatchdayPanelLauncher.create({action:chrome.action,windows:chrome.windows,tabs:chrome.tabs,sidePanel:chrome.sidePanel,runtime:chrome.runtime,storage:chrome.storage.local});
const BASE = 'https://api.elections.kalshi.com/trade-api/v2';
let discovery = [];
let milestoneInventory = [];
let discoveryAt = 0;
const discoveryTimes=new Map();
let cache;
const scoreRecovery=MatchdayScoreCache.create({storage:chrome.storage.local});
let inFlight;
let forcedFlight;
let marketInventory=new Map(),comboEvents=new Set(),marketsAt=0;
let combosAt=0,comboSuccessAt=0,comboFlight;
let fifteenHoldings={enteredEvents:[],holdingsAt:0,portfolioReady:false,configured:false};
function displayFifteenHoldings(s){fifteenHoldings={enteredEvents:s.ok?s.eventTickers||[]:fifteenHoldings.enteredEvents,holdingsAt:s.ok?s.at:fifteenHoldings.holdingsAt,portfolioReady:s.ok===true,configured:s.configured===true};}
function fifteenMetadata(){return {...fifteenHoldings,comboEvents:Date.now()-comboSuccessAt<120000?[...comboEvents]:[],combosAt:comboSuccessAt};}
let rateLimitUntil=0;
// Retain public match metadata for followed games across partial lists and
// worker restarts. This never counts as evidence of an open position or a
// fresh score; portfolio reconciliation still owns entered/exited state.
const trackedGames=new Map();let trackedWrites=Promise.resolve();
const trackedReady=chrome.storage.local.get('matchdayTrackedGames').then(v=>{
  const saved=v.matchdayTrackedGames;if(saved?.schema!==1||!Array.isArray(saved.entries))return;
  for(const [id,row] of saved.entries.slice(0,160)){
    const m=row?.milestone,g=row?.game,base=m&&MatchdaySports.normalize(m,undefined);
    if(!MatchdayTracking.validId(id)||m?.id!==id||g?.id!==id||!base||g.start!==m.start_date||g.sport!==base.sport||g.url!==base.url||!Number.isFinite(g.receivedAt)||g.receivedAt>Date.now()+60000)continue;
    trackedGames.set(id,row);
  }
}).catch(()=>{});
function rememberTrackedGames(active,ids,lives){
  for(const [id] of trackedGames)if(!ids.has(id)||MatchdayTracking.confirmedFinished(lives.get(id)))trackedGames.delete(id);
  for(const {milestone:m,game} of active)if(ids.has(m.id)&&!game.retained){
    const details=Object.fromEntries(['league','tour','main_game_event_ticker','home_team_id','away_team_id','season','season_year','status'].filter(k=>m.details?.[k]!==undefined).map(k=>[k,m.details[k]]));
    trackedGames.set(m.id,{milestone:{id:m.id,title:m.title,type:m.type,start_date:m.start_date,details,primary_event_tickers:m.primary_event_tickers,related_event_tickers:m.related_event_tickers},game});
  }
  trackedWrites=trackedWrites.catch(()=>{}).then(()=>{
    const entries=[...trackedGames].sort((a,b)=>b[1].game.receivedAt-a[1].game.receivedAt).slice(0,160);
    while(entries.length&&JSON.stringify(entries).length*2>1500000)entries.pop();
    return chrome.storage.local.set({matchdayTrackedGames:{schema:1,entries}});
  }).catch(()=>{});
}
let trackingWork=Promise.resolve();
function changeTracking(operation) {
  const work=trackingWork.then(operation);trackingWork=work.catch(()=>{});return work;
}
async function applyApiHoldings(snapshot,active) {
  if(!snapshot?.ok)return;
  const held=new Set(snapshot.eventTickers);
  await changeTracking(async()=>{
    const stored=await chrome.storage.local.get(['matchdayTracking','matchdayPositionSeen','matchdayPositionSync']);
    if(stored.matchdayPositionSync?.source==='api'&&stored.matchdayPositionSync.at>snapshot.at)return;
    const previous=MatchdayTracking.normalize(stored.matchdayTracking),tracking=MatchdayTracking.normalize(previous),seen=stored.matchdayPositionSeen||{};
    for(const {milestone:m} of active){
      const owned=MatchdayMarkets.related(m).some(t=>held.has(t));
      if(owned){if(!tracking.entered.includes(m.id))tracking.entered.push(m.id);tracking.muted=tracking.muted.filter(id=>id!==m.id);tracking.exited=tracking.exited.filter(id=>id!==m.id);if(!tracking.confirmed.includes(m.id))tracking.confirmed.push(m.id);seen[m.id]=Math.max(seen[m.id]||0,snapshot.at);}
      else if((seen[m.id]||0)<=snapshot.at){
        const wasHeld=tracking.confirmed.includes(m.id)||MatchdayMarkets.related(m).some(t=>stored.matchdayPositionSync?.eventTickers?.includes(t));
        if(wasHeld&&!tracking.exited.includes(m.id))tracking.exited.push(m.id);
        tracking.entered=tracking.entered.filter(id=>id!==m.id);tracking.confirmed=tracking.confirmed.filter(id=>id!==m.id);delete seen[m.id];
      }
    }
    const changes={matchdayPositionSeen:seen,matchdayPositionSync:{source:'api',at:snapshot.at,eventTickers:snapshot.eventTickers}};
    if(JSON.stringify(previous)!==JSON.stringify(tracking))changes.matchdayTracking=tracking;
    await chrome.storage.local.set(changes);
  });
}
// Extra account reads affect sports markers only. Default portfolio snapshots,
// 15m metadata and the personal edition's execution account remain primary.
async function sportsHoldings(primary,options={}){
  if(typeof portfolio.syncAll==='function')return portfolio.syncAll({...options,primary});
  const saved=await chrome.storage.local.get('matchdaySportsSubaccount'),account=saved.matchdaySportsSubaccount;
  if(!Number.isInteger(account)||account<1||account>63||typeof portfolio.syncAccount!=='function')return primary;
  const extra=await portfolio.syncAccount(account,options);
  if(!primary?.ok||!extra?.ok)return {ok:false};
  return {ok:true,at:Math.min(primary.at,extra.at),eventTickers:[...new Set([...primary.eventTickers,...extra.eventTickers])],accounts:[0,account]};
}
async function clearFinished(lives,settledIds=[]) {
  const finished=new Set([...settledIds,...[...lives].filter(([,live])=>MatchdayTracking.confirmedFinished(live)).map(([id])=>id)]);
  if(!finished.size) return;
  for(const id of finished)trackedGames.delete(id);
  await changeTracking(async()=>{
    const stored=await chrome.storage.local.get(['matchdayFavorites','matchdayTracking','matchdayPositionSeen']);
    const favorites=Array.isArray(stored.matchdayFavorites)?stored.matchdayFavorites:[];
    const old=MatchdayTracking.normalize(stored.matchdayTracking);
    const tracking={entered:old.entered.filter(id=>!finished.has(id)),muted:old.muted.filter(id=>!finished.has(id)),exited:old.exited.filter(id=>!finished.has(id)),confirmed:old.confirmed.filter(id=>!finished.has(id))};
    const remaining=favorites.filter(id=>!finished.has(id)),changes={};
    if(remaining.length!==favorites.length) changes.matchdayFavorites=remaining;
    if(JSON.stringify(old)!==JSON.stringify(tracking)) changes.matchdayTracking=tracking;
    const seen=stored.matchdayPositionSeen||{};
    for(const id of finished)delete seen[id];
    if(stored.matchdayPositionSeen)changes.matchdayPositionSeen=seen;
    if(Object.keys(changes).length) await chrome.storage.local.set(changes);
  });
}
let tennisHistory={};
const historyReady=chrome.storage.local.get('matchdayTennisHistory').then(stored=>{
  if(stored.matchdayTennisHistory&&typeof stored.matchdayTennisHistory==='object') tennisHistory=stored.matchdayTennisHistory;
}).catch(()=>{});
async function get(path) {
  if(Date.now()<rateLimitUntil) throw new Error('Kalshi is rate-limiting data. Try again shortly.');
  for(let attempt=0;attempt<3;attempt++) {
    const response = await fetch(BASE + path, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if(response.status===429&&attempt<2) {
      const retry=response.headers?.get('Retry-After'),seconds=Number(retry);
      const delay=retry&&Number.isFinite(seconds)?seconds*1000:retry&&Number.isFinite(Date.parse(retry))?Date.parse(retry)-Date.now():1000*2**attempt;
      const wait=Math.max(1000,delay);
      rateLimitUntil=Date.now()+wait;
      if(wait>30000) throw new Error('Kalshi is rate-limiting data. Try again shortly.');
      await new Promise(resolve=>setTimeout(resolve,wait));
      continue;
    }
    if (!response.ok) throw new Error(`Kalshi data unavailable (${response.status}).`);
    return response.json();
  }
}
async function milestones(type) {
  const params = new URLSearchParams({ limit: '500', category: 'Sports', type,
    minimum_start_date: new Date(Date.now() - 12 * 3600000).toISOString() });
  const result = [];
  const cursors = new Set();
  for (let page = 0; page < 20; page++) {
    const data = await get('/milestones?' + params);
    result.push(...data.milestones);
    if (!data.cursor) return result;
    if (cursors.has(data.cursor)) throw new Error('Kalshi returned a repeated scores page. Try again shortly.');
    cursors.add(data.cursor);
    params.set('cursor', data.cursor);
  }
  throw new Error('Kalshi’s game list is too large to load completely. Try again shortly.');
}
async function marketAvailability(now,matches) {
  if(marketsAt&&now-marketsAt<60000) return;
  const ids=[...new Set(matches.flatMap(MatchdayMarkets.related))];
  const events=new Map();
  for(let i=0;i<ids.length;i+=50) {
    if(i>0) await new Promise(resolve=>setTimeout(resolve,200));
    const batch=new Set(ids.slice(i,i+50));
    // Include settled winner events in this existing read; open-only results
    // cannot retire stale live widgets retained for entered/exited games.
    const params=new URLSearchParams({tickers:[...batch].join(','),with_nested_markets:'true',limit:'200'});
    const cursors=new Set();
    for(let page=0;page<20;page++) {
      const data=await get('/events?'+params);
      if(!Array.isArray(data.events)||data.events.some(e=>!batch.has(e.event_ticker))) throw new Error('Kalshi returned an unreadable market list.');
      data.events.forEach(e=>events.set(e.event_ticker,e));
      if(!data.cursor) break;
      if(cursors.has(data.cursor)||page===19) throw new Error('Kalshi’s market list could not be loaded completely.');
      cursors.add(data.cursor);params.set('cursor',data.cursor);
    }
  }
  marketInventory=events;marketsAt=now;
  refreshCombos(now);
}
function refreshCombos(now){
  if(comboFlight||combosAt&&now-combosAt<60000)return;
  combosAt=now;
  comboFlight=(async()=>{
  const combos=new Set(),params=new URLSearchParams({status:'open',limit:'200'}),cursors=new Set();
  for(let page=0;page<20;page++) {
    const data=await get('/multivariate_event_collections?'+params);
    if(!Array.isArray(data.multivariate_contracts)) throw new Error('Kalshi returned an unreadable combo list.');
    for(const collection of data.multivariate_contracts) {
      if(Date.parse(collection.open_date)>now||Date.parse(collection.close_date)<=now) continue;
      const entries=Array.isArray(collection.associated_events)?collection.associated_events.map(e=>e.ticker):collection.associated_event_tickers||[];
      entries.forEach(t=>combos.add(t));
    }
    if(!data.cursor) break;
    if(cursors.has(data.cursor)||page===19) throw new Error('Kalshi’s combo list could not be loaded completely.');
    cursors.add(data.cursor);params.set('cursor',data.cursor);
  }
  comboEvents=combos;comboSuccessAt=Date.now();
  if(cache){
    const patches=[];
    for(const game of cache.games){const m=discovery.find(m=>m.id===game.id&&m.start_date===game.start);if(!m)continue;
      const eligible=MatchdayMarkets.summarize(m,marketInventory,comboEvents).comboEligible;
      if(game.comboEligible!==eligible){game.comboEligible=eligible;patches.push({id:game.id,start:game.start,values:{comboEligible:eligible}});}
    }
    if(patches.length&&chrome.runtime.sendMessage)await Promise.resolve(chrome.runtime.sendMessage({type:'matchday:enrichment',fetchedAt:cache.fetchedAt,patches})).catch(()=>{});
  }
  })().catch(()=>{}).finally(()=>{comboFlight=undefined;});
}
// Score polling never waits for optional history or stream discovery.
const extraFields=['leagueRanks','soccerScoringProfile','scoringPrior','redCardStrength','tennisPrior','broadcast','polyBroadcast','timBroadcast','liveTvBroadcast','atpBroadcast','extraBroadcast','extraBroadcasts','soccerStats','soccerPersonnel','soccerPage','hockeyLive','nbaAvailability'];
const priorFields=new Set(['soccerScoringProfile','scoringPrior','redCardStrength','tennisPrior']);
const supplements=new Map(),auxiliaryFlights=new Map();
const supplementTTL=field=>field==='leagueRanks'?6*3600000:field==='hockeyLive'?25000:priorFields.has(field)||field==='soccerPersonnel'?6*3600000:120000;
const supplementsReady=chrome.storage.local.get('matchdaySupplements').then(v=>{
  const saved=v.matchdaySupplements;if(saved?.schema!==1||!Array.isArray(saved.entries))return;
  for(const [id,row] of saved.entries.slice(0,160)){
    if(!MatchdayTracking.validId(id)||!row?.fields||!Number.isFinite(Date.parse(row.start)))continue;
    const fields={};for(const field of extraFields){const item=row.fields[field],age=Date.now()-item?.at;if(item&&Number.isFinite(age)&&age>=0&&age<supplementTTL(field))fields[field]=item;}
    if(Object.keys(fields).length)supplements.set(id,{start:row.start,fields});
  }
}).catch(()=>{});
let supplementWrites,supplementRevision=0,savedSupplementRevision=0;
function persistSupplements(){supplementRevision++;return flushSupplements();}
function flushSupplements(){
  let failed=false;
  if(supplementWrites)return supplementWrites;
  supplementWrites=Promise.resolve().then(async()=>{
    while(savedSupplementRevision!==supplementRevision){
      const revision=supplementRevision;
      const entries=[...supplements].map(([id,row])=>[id,{start:row.start,fields:Object.fromEntries(Object.entries(row.fields).filter(([field,item])=>Date.now()-item.at>=0&&Date.now()-item.at<supplementTTL(field)))}]).filter(([,row])=>Object.keys(row.fields).length).sort((a,b)=>Math.max(...Object.values(b[1].fields).map(i=>i.at))-Math.max(...Object.values(a[1].fields).map(i=>i.at))).slice(0,160);
      while(entries.length&&JSON.stringify(entries).length*2>1500000)entries.pop();
      await chrome.storage.local.set({matchdaySupplements:{schema:1,entries}});savedSupplementRevision=revision;
    }
  }).catch(()=>{failed=true;}).finally(()=>{supplementWrites=undefined;if(!failed&&savedSupplementRevision!==supplementRevision)flushSupplements();});return supplementWrites;
}
function applySupplements(game) {
  const saved=supplements.get(game.id);if(!saved||saved.start!==game.start)return;
  for(const field of extraFields){const item=saved.fields[field];if(item&&Date.now()-item.at>=0&&Date.now()-item.at<supplementTTL(field)){if(item.value===undefined)delete game[field];else game[field]=item.value;}}
  if(game.sport==='soccer'&&game.leagueRanks&&typeof sofaPages!=='undefined'&&typeof discovery!=='undefined'){
    const m=discovery.find(m=>m.id===game.id&&m.start_date===game.start)||{id:game.id,title:game.title,start_date:game.start,details:{league:game.league}};
    const checked=sofaPages.validateRanks(m,game.leagueRanks);if(JSON.stringify(checked)!==JSON.stringify(game.leagueRanks)){if(checked)game.leagueRanks=checked;else delete game.leagueRanks;saved.fields.leagueRanks={...saved.fields.leagueRanks,value:checked};persistSupplements();}
  }
}
function publishSupplements(entries,fields) {
  const patches=[];
  for(const {game} of entries){
    let saved=supplements.get(game.id);if(!saved||saved.start!==game.start)saved={start:game.start,fields:{}};
    for(const field of fields)saved.fields[field]={value:game[field],at:field==='leagueRanks'&&Number.isFinite(game[field]?.at)?game[field].at:Date.now()};supplements.set(game.id,saved);
    const current=cache?.games.find(g=>g.id===game.id&&g.start===game.start);if(!current)continue;
    applySupplements(current);patches.push({id:game.id,start:game.start,values:Object.fromEntries(fields.map(f=>[f,game[f]??null]))});
  }
  for(const [id,saved] of supplements)if(Date.now()-Math.max(...Object.values(saved.fields).map(v=>v.at))>6*3600000)supplements.delete(id);
  persistSupplements();
  if(patches.length&&chrome.runtime.sendMessage)Promise.resolve(chrome.runtime.sendMessage({type:'matchday:enrichment',fetchedAt:cache.fetchedAt,patches})).catch(()=>{});
}
function comparisonMilestone(m){return MatchdayTennisContext.withMarketPlayers(m,marketInventory.get(m.details?.main_game_event_ticker));}
function enrichInBackground(active,prefs,track,favorites,force) {
  const work=active.filter(({game})=>!prefs.hiddenSports.includes(game.sport)).map(x=>({...x,game:{...x.game}}));
  // Each source owns only its own fields. Missing successful results clear old links.
  const run=(fields,operation)=>{
    const key=fields[0];if(auxiliaryFlights.has(key))return auxiliaryFlights.get(key);
    const entries=work.filter(({game})=>{
      if(key==='nbaAvailability'&&game.sport!=='basketball')return false;
      const needed=fields[0]==='scoringPrior'?(game.sport==='tennis'?['tennisPrior']:game.sport==='soccer'?['scoringPrior','redCardStrength','soccerScoringProfile']:['scoringPrior']):fields;
      const saved=supplements.get(game.id);if(saved?.start!==game.start)return true;
      return !needed.every(field=>{const item=saved.fields[field];return item&&Date.now()-item.at>=0&&Date.now()-item.at<(item.value===undefined||field==='soccerScoringProfile'&&item.value===null?Math.min(120000,supplementTTL(field)):supplementTTL(field));});
    }).map(x=>({...x,game:{...x.game}}));
    if(!entries.length)return Promise.resolve();for(const {game} of entries)for(const f of fields)delete game[f];const task=Promise.resolve().then(()=>operation(entries)).then(()=>publishSupplements(entries,fields)).finally(()=>auxiliaryFlights.delete(key));auxiliaryFlights.set(key,task);return task;
  };
  const ordered=entries=>[...entries].sort((a,b)=>Number(track.entered.includes(b.game.id))-Number(track.entered.includes(a.game.id))||Number(favorites.includes(b.game.id))-Number(favorites.includes(a.game.id))||Number(b.game.live)-Number(a.game.live));
  Promise.allSettled([
    run(['scoringPrior','redCardStrength','tennisPrior','soccerScoringProfile'],entries=>forecasts.enrich(entries.filter(({game})=>game.sport!=='basketball'&&(game.live||MatchdaySoccerCaution.saudi(game)&&game.future&&Date.parse(game.start)-Date.now()<=86400000)&&!game.delayed&&!game.extended&&!game.scoreConflict),{priority:[...track.entered,...favorites],lookup:async(m,sport)=>{const primary=await comparisons.compare(comparisonMilestone(m),sport);if(primary.ok&&!primary.partial&&!primary.sources?.some(s=>s.stale))return primary;try{const backup=await liveBackup.compare(m);return backup?.ok?MatchdayComparison.compose(m,undefined,backup,primary):primary;}catch{return primary;}}})),
    run(['leagueRanks'],entries=>leagueRanks.enrich(ordered(entries))),
    run(['nbaAvailability'],entries=>nbaAvailability.enrich(entries)),
    run(['broadcast'],entries=>broadcasts.enrich(entries)),
    run(['polyBroadcast'],entries=>polymarketStreams.enrich(entries)),
    run(['timBroadcast'],entries=>timStreams.enrich(entries)),
    run(['liveTvBroadcast'],entries=>liveTv.enrich(ordered(entries),{force})),
    run(['atpBroadcast'],entries=>atpStreams.enrich(entries)),
    run(['extraBroadcast','extraBroadcasts'],entries=>watchCatalog.enrich(entries))
  ]);
}
const soccerStatFlights=new Map();
let hockeyFlight;const hockeyAttempts=new Map();
function updateHockeyInBackground(active,prefs,track,favorites){
  if(hockeyFlight||prefs.hiddenSports.includes('hockey'))return;
  const priority=new Set([...track.entered,...favorites]);
  const entries=active.filter(({milestone,game})=>game.sport==='hockey'&&milestone.details?.league==='NHL'&&game.live&&!game.delayed&&!game.extended&&!game.scoreConflict).sort((a,b)=>Number(priority.has(b.game.id))-Number(priority.has(a.game.id))||(hockeyAttempts.get(a.game.id)||0)-(hockeyAttempts.get(b.game.id)||0)).filter(({game})=>!game.hockeyLive||Date.now()-game.hockeyLive.at>=25000).slice(0,6);
  let index=0;hockeyFlight=Promise.all(Array.from({length:Math.min(2,entries.length)},async()=>{while(index<entries.length){const entry=entries[index++];hockeyAttempts.set(entry.game.id,Date.now());try{const data=await hockeyFeed.get(entry.milestone);if(data){entry.game={...entry.game,hockeyLive:data};publishSupplements([entry],['hockeyLive']);}}catch{}}})).finally(()=>{hockeyFlight=null;});
}
const soccerPersonnelFlights=new Map();
function fillSoccerStats(m,result) {
  if(result?.lineups&&!soccerPersonnelFlights.has(m.id)){
    const task=liveBackup.personnel(m,result).then(data=>{if(data?.ok)publishSupplements([{milestone:m,game:{id:m.id,start:m.start_date,soccerPersonnel:data}}],['soccerPersonnel']);}).catch(()=>{}).finally(()=>soccerPersonnelFlights.delete(m.id));
    soccerPersonnelFlights.set(m.id,task);
  }
  if(MatchdaySoccerEvents.completeStats(result)||soccerStatFlights.has(m.id))return;
  const task=comparisons.soccerMatchStats(m).then(data=>{if(data?.ok&&Object.keys(MatchdaySoccerEvents.pickStats([data])).length)publishSupplements([{milestone:m,game:{id:m.id,start:m.start_date,soccerStats:data}}],['soccerStats']);}).catch(()=>{}).finally(()=>soccerStatFlights.delete(m.id));
  soccerStatFlights.set(m.id,task);
}
let backupFlight;
function updateBackupInBackground(matches,options){
  if(backupFlight||!matches.length)return;
  const base=new Map(cache.games.map(g=>[g.id,g]));
  backupFlight=liveBackup.enrich(matches,base,options).then(async()=>{
    // Choose against the latest board, never the one captured before I/O.
    // A later Kalshi finish/removal cannot be resurrected by this response.
    if(!cache)return;
    const current=cache,currentIds=new Set(current.games.map(g=>g.id)),currentMilestones=matches.filter(m=>currentIds.has(m.id)&&current.games.some(g=>g.id===m.id&&g.start===m.start_date));
    const latest=new Map(current.games.map(g=>[g.id,g])),merged=await liveBackup.cached(currentMilestones,latest,options);
    if(cache!==current)return;
    let changed=false;
    const games=current.games.map(g=>{const next=merged.get(g.id);if(!next||JSON.stringify(next)===JSON.stringify(g))return g;const patched={...next};for(const field of extraFields){if(Object.hasOwn(g,field))patched[field]=g[field];else delete patched[field];}changed=true;return patched;});
    if(!changed)return;
    cache={...current,games,fetchedAt:Math.max(Date.now(),current.fetchedAt+1)};
    if(chrome.runtime.sendMessage)Promise.resolve(chrome.runtime.sendMessage({type:'matchday:scores-updated',...cache})).catch(()=>{});
    updateBadge(cache).catch(()=>{});
    predictionLog.record(games,{milestones:currentMilestones}).catch(()=>{});
  }).catch(()=>{}).finally(()=>{backupFlight=undefined;});
}
async function load(force=false) {
  await Promise.all([supplementsReady,trackedReady,MatchdayForecastControls.ready,sofaPages.ready]);
  const now = Date.now();
  if (!force && cache && now - cache.fetchedAt < 12000) return cache;
  const holdings=portfolio.sync({force});
  const followed=await chrome.storage.local.get(['matchdayFavorites','matchdayTracking','matchdayPreferences']);
  const track=MatchdayTracking.normalize(followed.matchdayTracking);
  const prefs=MatchdaySettings.normalize(followed.matchdayPreferences);
  const nbaEnabled=!prefs.hiddenSports.includes('basketball');
  if (now - discoveryAt > 180000 || !discoveryAt || nbaEnabled&&!discoveryTimes.has('basketball_game')) {
    try {
      const types=['football_game','soccer_tournament_multi_leg','hockey_match','hockey_tournament','tennis_tournament_singles','tennis_tournament_doubles',...(nbaEnabled?['basketball_game']:[])];
      const due=types.filter(type=>!discoveryTimes.has(type)||now-discoveryTimes.get(type)>=180000);
      const lists=await Promise.allSettled(due.map(milestones));
      for(const [i,result] of lists.entries())if(result.status==='fulfilled'){
        const type=due[i];milestoneInventory=milestoneInventory.filter(m=>m.type!==type);
        milestoneInventory.push(...result.value.filter(m=>m.type===type&&MatchdaySports.sportOf(m)));discoveryTimes.set(type,now);
      }
      milestoneInventory=[...new Map(milestoneInventory.map(m=>[m.id,m])).values()];
      if(!milestoneInventory.length&&!trackedGames.size&&lists.some(r=>r.status==='rejected'))throw lists.find(r=>r.status==='rejected').reason;
      // Retry only failed categories in 30 seconds, without refetching healthy lists.
      discoveryAt=lists.some(r=>r.status==='rejected')?now-150000:now;marketsAt=0;
    }catch(error){if(!milestoneInventory.length&&!trackedGames.size)throw error;}
  }
  const lives = new Map();
  const holdingsSnapshot=await sportsHoldings(await holdings,{force});
  const ownedEvents=new Set(holdingsSnapshot?.ok?holdingsSnapshot.eventTickers:[]),followedIds=new Set([...track.entered,...track.exited,...(followed.matchdayFavorites||[])]);
  // Keep the normal 24-hour shortlist, plus every held combo/direct game's milestone.
  const knownMilestones=new Map(milestoneInventory.map(m=>[m.id,m]));
  for(const [id,row] of trackedGames)if(!knownMilestones.has(id)&&(followedIds.has(id)||MatchdayMarkets.related(row.milestone).some(t=>ownedEvents.has(t))))knownMilestones.set(id,row.milestone);
  discovery=[...knownMilestones.values()].filter(m=>(nbaEnabled||MatchdaySports.sportOf(m)!=='basketball')&&(Date.parse(m.start_date)<=now+24*3600000||followedIds.has(m.id)||MatchdayMarkets.related(m).some(t=>ownedEvents.has(t))));

  let scoreError;
  const predictionChecks=await predictionLog.dueIds().catch(()=>[]);
  const ids=[...new Set([...discovery.map(m=>m.id),...(Array.isArray(followed.matchdayFavorites)?followed.matchdayFavorites.filter(MatchdayTracking.validId):[]),...track.entered,...track.muted,...track.exited,...predictionChecks])];
  for (let i = 0; i < ids.length; i += 100) {
    const params = new URLSearchParams();
    ids.slice(i, i + 100).forEach(id => params.append('milestone_ids', id));
    try {
      const data = await get('/live_data/batch?' + params);
      // Kalshi represents an empty batch (e.g. unmatched historical IDs) as null.
      // It is neither a failed feed nor evidence that a followed game finished.
      if (data?.live_datas!==null&&!Array.isArray(data?.live_datas)) throw new Error('Kalshi returned an unreadable scoreboard.');
      (data.live_datas||[]).forEach(l => lives.set(l.milestone_id, l));
    }catch(error){scoreError=error;}
  }
  await clearFinished(lives);
  let boards=new Map(discovery.map(m=>[m.id,MatchdaySports.normalize(m,lives.get(m.id),now)]));
  // Never resurrect a game which Kalshi explicitly confirms finished.
  const backupMatches=discovery.filter(m=>boards.get(m.id)!==null),backupOptions={force,hidden:prefs.hiddenSports,priority:[...track.entered,...(followed.matchdayFavorites||[])]};
  // Retain the established fallback on cold start, missing scores and explicit
  // Refresh. Normal healthy updates use cached source evidence immediately.
  const deferBackup=prefs.liveBackup&&!force&&!scoreError&&cache&&typeof liveBackup.cached==='function'&&backupMatches.every(m=>{const g=boards.get(m.id);return g&&(g.future||g.sport==='tennis'||(g.live||g.paused)&&g.score&&Number.isFinite(g.total));});
  if(prefs.liveBackup)boards=deferBackup?await liveBackup.cached(backupMatches,boards,backupOptions):await liveBackup.enrich(backupMatches,boards,backupOptions);
  for(const m of discovery){
    const current=boards.get(m.id);if(current===null||current&&(current.live||current.paused||current.future)&&(lives.has(m.id)||current.scoreSource==='ESPN'))continue;
    // Missing primary data must not hide a newly started soccer fixture before
    // the independent source collector has had a chance to verify it.
    const pendingSoccer=current?.sport==='soccer'&&!current.future&&Date.parse(m.start_date)>=now-6*3600000;
    if(!pendingSoccer&&!followedIds.has(m.id)&&!MatchdayMarkets.related(m).some(t=>ownedEvents.has(t)))continue;
    const previous=trackedGames.get(m.id)?.game;
    if(!previous||previous.start!==m.start_date){
      if(current&&!current.future)boards.set(m.id,{...current,paused:true,pauseLabel:'DATA DELAYED',delayed:true,remaining:null,score:'',total:null,homeScore:null,awayScore:null,stage:'Waiting for a live scoreboard'});
      continue;
    }
    const future=Date.parse(m.start_date)>now;
    boards.set(m.id,{...previous,retained:true,future,delayed:!future,remaining:null,paused:!future&&!previous.live,pauseLabel:!future&&!previous.live?'DATA DELAYED':previous.pauseLabel,scoreNote:'Last known score; current match update unavailable.'});
  }
  for(const m of discovery){const g=boards.get(m.id);if(g)attachSofascore(m,g);}
  const active=discovery.map(m=>({milestone:m,game:boards.get(m.id)})).filter(({game})=>game&&(game.live||game.paused||game.future));
  for(const {milestone:m,game} of active){const found=MatchdayStreams.kalshi(m,lives.get(m.id));if(found)game.kalshiBroadcast=found;}
  await applyApiHoldings(holdingsSnapshot,active);
  for(const {game} of active)applySupplements(game);
  if(scoreError&&!active.some(({game})=>game.scoreSource==='ESPN'||game.retained))throw scoreError;
  try{await marketAvailability(now,active.map(x=>x.milestone));}catch(error){if(!marketInventory.size&&!scoreError&&!active.some(({game})=>game.retained))throw error;}
  const settledIds=active.filter(({milestone})=>MatchdayMarkets.completed(milestone,marketInventory,now)).map(({milestone})=>milestone.id);
  if(settledIds.length){await clearFinished(lives,settledIds);const done=new Set(settledIds);for(let i=active.length-1;i>=0;i--)if(done.has(active[i].milestone.id))active.splice(i,1);}
  enrichInBackground(active,prefs,track,followed.matchdayFavorites||[],force);
  await historyReady;
  const stored=await chrome.storage.local.get(['matchdayPreferences','matchdayTracking']);
  const preferences=MatchdaySettings.normalize(stored.matchdayPreferences),hidden=preferences.hiddenSports;
  const entered=MatchdayTracking.normalize(stored.matchdayTracking).entered;
  const latestTracking=MatchdayTracking.normalize(stored.matchdayTracking);
  rememberTrackedGames(active,new Set([...latestTracking.entered,...latestTracking.exited,...(followed.matchdayFavorites||[])]),lives);
  const games = active.map(({milestone:m,game}) => {
    const data=lives.get(m.id);
    if(game)applySupplements(game);
    if(game) Object.assign(game,MatchdayMarkets.summarize(m,marketInventory,comboEvents,now));
    if(game) game.comparisonAvailable=MatchdayContext.supports(m,game.sport)||Boolean(MatchdayLiveBackup.plan(m));
    if(game?.sport==='soccer'&&data)game.soccerEvents=MatchdaySoccerEvents.kalshi(m,data.details||{},null,now);
    if(game?.sport==='tennis'&&(game.live||game.paused))game.tennisLive=MatchdayTennis.liveStats(m,data?.details||{},now);
    if(game?.sport==='tennis'&&(game.live||game.paused)&&!hidden.includes('tennis')){
      game.tennisBoard=MatchdayTennis.board(m,data?.details||{},game.tennisPrior);
      game.winEstimate=MatchdayTennis.track(tennisHistory,game,game.tennisBoard,null,now);
    }
    return game;
  }).filter(Boolean);
  const liveIds=new Set(games.filter(g=>g.sport==='tennis'&&(g.live||g.paused)&&!hidden.includes('tennis')).map(g=>g.id));
  for(const id of Object.keys(tennisHistory)) if(!liveIds.has(id)||now-tennisHistory[id].seenAt>1800000) delete tennisHistory[id];
  await chrome.storage.local.set({matchdayTennisHistory:tennisHistory}).catch(()=>{});
  games.forEach(applySupplements);
  for(const {milestone,game} of active)attachSofascore(milestone,game);
  cache = { games, fetchedAt: Date.now(),portfolioStatus:portfolio.status(),marketsCheckedAt:marketsAt, missing: discovery.filter(m => !lives.has(m.id) && Date.parse(m.start_date) < now).length };
  scoreRecovery.remember(cache);
  // Share completed score reads with the sidebar, including background-alarm reads.
  if(chrome.runtime.sendMessage)Promise.resolve(chrome.runtime.sendMessage({type:'matchday:scores-updated',...cache})).catch(()=>{});
  // Persist in an independent serialized queue; score refreshes never wait for
  // journal writes or result matching. Reuse the existing public scoreboard batch.
  const recordable=games.filter(g=>!hidden.includes(g.sport)&&(entered.includes(g.id)||MatchdayMarkets.include(g,preferences)));
  if(deferBackup)updateBackupInBackground(backupMatches,backupOptions);
  updateHockeyInBackground(active,prefs,track,followed.matchdayFavorites||[]);
  geminiClubs.tick(active.filter(e=>e.game.sport==='soccer').map(e=>({...e,missing:sofaPages.needsClubDiscovery(e.milestone)}))).catch(()=>{});
  sofaPages.tick(active.map(e=>({...e,game:{...e.game,needsStandings:e.game.sport==='soccer'&&e.game.future&&(!e.game.leagueRanks?.teams?.every(t=>t&&Number.isInteger(t.rank))||!sofaPages.known(e.milestone))}})),{hidden,priority:[...entered,...(followed.matchdayFavorites||[])]}).catch(()=>{});
  if(prefs.liveBackup)soccerCoverage.tick(active,{hidden,priority:[...entered,...(followed.matchdayFavorites||[])]});
  predictionLog.record(recordable,{milestones:discovery}).then(()=>predictionLog.settle(lives,{checkedIds:predictionChecks})).catch(()=>{});
  return cache;
}
async function updateBadge(data) {
  const stored = await chrome.storage.local.get(['matchdayPreferences','matchdayTracking']);
  const preferences = MatchdaySettings.normalize(stored.matchdayPreferences);
  const tracked=MatchdayTracking.normalize(stored.matchdayTracking);
  const count = data.games.filter(game => game.live && !preferences.hiddenSports.includes(game.sport)&&((tracked.entered.includes(game.id)||tracked.exited.includes(game.id))||MatchdayMarkets.include(game,preferences))).length;
  await chrome.action.setBadgeBackgroundColor({color:'#f5a623'});
  if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({color:'#080808'});
  await chrome.action.setBadgeText({text:count > 999 ? '999+' : String(count)});
  await chrome.action.setTitle({title:`Matchday · ${count} live ${count === 1 ? 'game' : 'games'} · Soccer, NFL, NCAA Football, Hockey & Tennis`});
}
function beginRead(force=false) {
  if (!inFlight) inFlight = load(force).then(async data => { await updateBadge(data).catch(()=>{}); return data; }).catch(async error => {
    const last=await scoreRecovery.recover(error,cache);if(!last)throw error;return {...last,portfolioStatus:portfolio.status()};
  }).finally(() => { inFlight = undefined; });
  return inFlight;
}
function readScores(force=false) {
  if(force) {
    if(!forcedFlight)forcedFlight=(async()=>{
      // A click made during an older background fetch must get a request started after that click.
      if(inFlight)await inFlight.catch(()=>{});
      return beginRead(true);
    })().finally(()=>{forcedFlight=undefined;});
    return forcedFlight;
  }
  return forcedFlight||beginRead();
}
async function refreshBadge() {
  try { await readScores(); }
  catch {
    await chrome.action.setBadgeText({text:'?'});
    await chrome.action.setTitle({title:'Matchday · Live scores temporarily unavailable'});
  }
}
let sportsFlight,lastSportsAttempt=-Infinity;
function sportsTick(){
  if(sportsFlight)return sportsFlight;
  const now=Date.now();if(now-lastSportsAttempt<15000||cache&&now-cache.fetchedAt>=0&&now-cache.fetchedAt<15000)return Promise.resolve();
  lastSportsAttempt=now;
  sportsFlight=refreshBadge().catch(()=>{}).finally(()=>{sportsFlight=undefined;});
  return sportsFlight;
}
// A 30-second browser alarm keeps tennis observations across sidebar/worker restarts.
chrome.alarms.create('matchday:live-count', {periodInMinutes:.5});
chrome.alarms.create('matchday:updates',{periodInMinutes:720});
chrome.alarms.onAlarm.addListener(alarm => {if(alarm.name==='matchday:updates')updates.check().catch(()=>{}); if(alarm.name === 'matchday:live-count'){refreshBadge();sportsResearch.retryDue().catch(()=>{});}if(alarm.name==='matchday:fifteen-history'){ensureMonitor();historyTick();blueTick();} });
chrome.alarms.clear?.('matchday:paper-exits');
chrome.alarms.create('matchday:fifteen-history',{periodInMinutes:.5});
chrome.runtime.onInstalled.addListener(()=>{refreshBadge();ensureMonitor();historyTick();updates.check().catch(()=>{});});
chrome.runtime.onStartup.addListener(()=>{refreshBadge();ensureMonitor();historyTick();updates.check().catch(()=>{});});
chrome.storage.onChanged.addListener((changes,area) => {
  if(area==='local'&&changes.matchdayForecastSettings)MatchdayForecastControls.set(changes.matchdayForecastSettings.newValue);
  if(area === 'local' && changes.matchdayPreferences) {cache=undefined;refreshBadge();}
  if(area === 'local' && changes.matchdayTracking) refreshBadge();
  if(area==='local'&&changes.matchdayDataKeys){cache=undefined;const change=changes.matchdayDataKeys;comparisons.resetKeys(['footballData','apiFootball','cfbd'].filter(k=>change.oldValue?.[k]!==change.newValue?.[k])).catch(()=>{});forecasts.retryMissing().catch(()=>{});chrome.storage.local.remove('matchdayFeedChecks').catch(()=>{});}
});
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if(sidebarCheck?.handle(message,sender,respond))return true;
  if(sender.id===chrome.runtime.id&&sender.url===chrome.runtime.getURL('monitor.html')&&message?.type==='matchday:monitor-tick'){sportsTick();Promise.allSettled([historyTick(),blueTick()]).then(()=>respond({ok:true}));return true;}
  const ownSidebar = sender.id === chrome.runtime.id && sender.url === chrome.runtime.getURL('sidebar.html');
  if(ownSidebar&&message?.type==='matchday:companion-view'){panelLauncher.isCompanion(sender).then(companion=>respond({ok:true,companion})).catch(()=>respond({ok:false}));return true;}
  if(ownSidebar&&message?.type==='matchday:companion-navigate'){panelLauncher.navigate(sender,message.url).then(opened=>respond({ok:true,opened})).catch(()=>respond({ok:false}));return true;}
  if(ownSidebar&&message?.type==='matchday:updates'){(message.check===true?updates.check({force:true}):updates.read()).then(data=>respond({ok:true,...data})).catch(()=>respond({ok:false}));return true;}
  if(ownSidebar&&message?.type==='matchday:fifteen-watch'){
    if(message.visible===false){priceLease=0;ensureMonitor();respond({ok:true});return;}
    ensureMonitor(true);
    fifteenStream.watch(fifteen.snapshot()?.rows||[],{until:priceLease}).then(()=>respond({ok:true})).catch(()=>respond({ok:false}));return true;
  }
  if(ownSidebar&&(!sender.tab||panelLauncher.owns(sender))&&message?.type==='matchday:fifteen-snapshot'){respond({ok:true,frame:fifteenWire.snapshot()});return;}
  if(ownSidebar&&(!sender.tab||panelLauncher.owns(sender))&&message?.type==='matchday:blue-observations'&&Array.isArray(message.rows)&&message.rows.length<=80){fifteenHistory.recordBlue(message.rows).then(recorded=>respond({ok:true,recorded})).catch(()=>respond({ok:false}));return true;}
  if(ownSidebar&&message?.type==='matchday:price-watches'&&Array.isArray(message.rows)&&message.rows.length<=80){fifteenHistory.recordWatches(message.rows).then(recorded=>respond({ok:true,recorded})).catch(()=>respond({ok:false}));return true;}
  if(ownSidebar&&message?.type==='matchday:fifteen-quotes'){
    ensureMonitor(true);
    fifteen.refreshQuotes().then(data=>{if(data&&Date.now()<priceLease)fifteenStream.watch(data.rows,{until:priceLease}).catch(()=>{});respond(message.wire===1&&data?{ok:true,frame:publishFifteen(data)}:{ok:true,...data});}).catch(()=>respond({ok:false}));return true;
  }
  if(ownSidebar&&message?.type==='matchday:fifteen'){
    ensureMonitor(true);
    if(message.combos===true)refreshCombos(Date.now());
    const holdings=portfolio.sync({maxAge:5000}).then(s=>{
      if(typeof portfolio.syncAll==='function')sportsHoldings(s,{maxAge:25000}).then(display=>{displayFifteenHoldings(display);chrome.runtime.sendMessage?.({type:'matchday:fifteen-meta',...fifteenMetadata()}).catch(()=>{});}).catch(()=>{fifteenHoldings.portfolioReady=false;});
      else displayFifteenHoldings(s);
      return s;
    }).catch(()=>{fifteenHoldings.portfolioReady=false;return {ok:false};});
    Promise.allSettled([holdings,comboFlight]).then(()=>chrome.runtime.sendMessage?.({type:'matchday:fifteen-meta',...fifteenMetadata()})).catch(()=>{});
    fifteen.read().then(data=>{if(Date.now()<priceLease)fifteenStream.watch(data.rows,{until:priceLease}).catch(()=>{});respond(message.wire===1?{ok:true,frame:publishFifteen(data),meta:fifteenMetadata()}:{ok:true,...data,meta:fifteenMetadata()});fifteenHistory.observe(fifteen.researchBoard(data)).catch(()=>{});}).catch(e=>respond({ok:false,message:/^(Price feed|Matchday scan|Quotes delayed|Incomplete market)/.test(e.message)?e.message:'Couldn’t update 15m prices. Waiting for fresh data.'}));return true;
  }
  if(ownSidebar&&message?.type==='matchday:paper-report'){fifteenHistory.report(message.export===true).then(async data=>{const target=message.export?data.summary:data;target.comparison=await researchReview.status({includeEvidence:message.export===true});target.blueComparison=await blueReview.status({includeEvidence:message.export===true});target.blueIndicatorComparison=await blueIndicatorReview.status({includeEvidence:message.export===true});if(message.export&&data.summary)data.summary.feed={...fifteen.status?.(),stream:{...fifteenStream.status(),bridge:PriceSocket.status?.()}};respond({ok:true,data});}).catch(()=>respond({ok:false}));return true;}
  if(ownSidebar&&message?.type==='matchday:prediction-report'){
    (async()=>{if(message.check===true){await predictionLog.retryResults();await readScores(true);}const data=await (message.export===true?predictionLog.exportData():predictionLog.report());data.sportsComparisons=await sportsResearch.status();return data;})().then(data=>respond({ok:true,data})).catch(()=>respond({ok:false,message:'Prediction history could not be read. Existing data has been kept.'}));return true;
  }
  if(ownSidebar&&message?.type==='matchday:prediction-observations'&&Array.isArray(message.games)&&message.games.length<=200){
    const observed=message.games.filter(g=>g&&cache?.games.some(current=>current.id===g.id&&current.start===g.start));
    predictionLog.record(observed,{origin:'sidebar',milestones:discovery}).then(()=>respond({ok:true})).catch(()=>respond({ok:false}));return true;
  }
  if(ownSidebar&&message?.type==='matchday:feed-checks'){feedChecks.run(message.force===true).then(respond).catch(()=>respond({results:[]}));return true;}
  if(ownSidebar&&message?.type==='matchday:portfolio-connect'&&typeof message.keyId==='string'&&typeof message.privateKeyPem==='string'&&message.privateKeyPem.length<=32000){
    fifteenStream.stop();
    portfolio.connect({id:message.keyId,privateKeyPem:message.privateKeyPem}).then(async result=>{cache=undefined;await readScores(true);respond({ok:result.ok,status:portfolio.status()});}).catch(()=>respond({ok:false,status:{configured:portfolio.configured(),message:'Couldn’t connect. Check the key ID, private-key file and read-only permissions.'}}));return true;
  }
  if(ownSidebar&&message?.type==='matchday:portfolio-disconnect'){
    fifteenStream.stop();
    portfolio.disconnect().then(status=>{cache=undefined;respond({ok:true,status});}).catch(()=>respond({ok:false,status:{message:'Couldn’t disconnect. Try again.'}}));return true;
  }
  if(message?.type==='matchday:sofa-club'){sofaPages.receiveClub(message.data,sender,message.nonce).then(ok=>respond({ok})).catch(()=>respond({ok:false}));return true;}
  if(message?.type==='matchday:sofa-progress'){sofaPages.progress(sender,message.nonce,message.stage).then(ok=>respond({ok})).catch(()=>respond({ok:false}));return true;}
  if(message?.type==='matchday:sofa-ready'){sofaPages.readerReady(sender).then(job=>respond({job})).catch(()=>respond({job:null}));return true;}
  if(message?.type==='matchday:sofa-permit'){sofaPages.permit(sender,message.nonce,message.wait===true).then(ok=>respond({ok})).catch(()=>respond({ok:false}));return true;}
  if(message?.type==='matchday:sofa-standings'){sofaPages.receiveStandings(message.data,sender).then(ok=>respond({ok})).catch(()=>respond({ok:false}));return true;}
  if(message?.type==='matchday:sofa-page'){sofaPages.receive(message.data,sender,message.nonce).then(ok=>respond({ok})).catch(()=>respond({ok:false}));return true;}
  if(message?.type==='matchday:sofa-lookup'){sofaPages.lookup(message.data,sender,message.nonce).then(ok=>respond({ok})).catch(()=>respond({ok:false}));return true;}
  if(message?.type==='matchday:sofa-done'){sofaPages.done(sender,message.nonce).then(ok=>respond({ok})).catch(()=>respond({ok:false}));return true;}
  if(message?.type==='matchday:watch-listings'){
    let u;try{u=new URL(sender.url||'');}catch{return;}
    if(sender.id!==chrome.runtime.id||sender.frameId!==0||u.protocol!=='https:'||!MatchdayWatchCatalog.source(u.hostname))return;
    watchCatalog.remember(u.hostname,message.entries).then(ok=>{if(ok)cache=undefined;respond({ok});}).catch(()=>respond({ok:false}));return true;
  }
  if(message?.type==='matchday:atp-listings'){
    let u;try{u=new URL(sender.url||'');}catch{return;}
    if(sender.id!==chrome.runtime.id||sender.frameId!==0||u.origin!=='https://www.atptour.com'||!/^\/en\/atp-challenger-tour\/challenger-tv(?:\/|$)/.test(u.pathname))return;
    atpStreams.remember(message.entries).then(ok=>{if(ok)cache=undefined;respond({ok});}).catch(()=>respond({ok:false}));return true;
  }
  if(message?.type==='matchday:page-ranks'){
    let u;try{u=new URL(sender.url||'');}catch{return;}
    if(sender.id!==chrome.runtime.id||sender.frameId!==0||u.protocol!=='https:'||!/^(?:www\.|pro\.|trade\.)?kalshi\.com$/.test(u.hostname))return;
    const ticker=MatchdayTracking.eventTicker(u.href);if(!ticker)return;
    readScores().then(async()=>{
      const matches=discovery.filter(m=>MatchdayMarkets.related(m).includes(ticker));if(matches.length!==1)return {ok:false};
      const m=matches[0],ranks=await leagueRanks.get(m);return {ok:!!ranks,ranks};
    }).then(respond).catch(()=>respond({ok:false}));return true;
  }
  if(message?.type==='matchday:soccer-events'&&ownSidebar&&MatchdayTracking.validId(message.gameId)) {
    (async()=>{
      if(!discovery.some(m=>m.id===message.gameId))await readScores();
      const m=discovery.find(m=>m.id===message.gameId);
      if(!m||MatchdaySports.sportOf(m)!=='soccer')return {ok:false,message:'Match events unavailable.'};
      let primary;try{primary=await liveBackup.timeline(m);}catch{}
      if(primary?.ok&&!primary.stale){
        if(Object.keys(MatchdaySoccerEvents.pickStats([primary])).length)publishSupplements([{milestone:m,game:{id:m.id,start:m.start_date,soccerStats:primary}}],['soccerStats']);
        fillSoccerStats(m,primary);if(primary.coverage)return primary;
      }
      let kalshi;try{const r=await comparisons.resource('kalshi-events',m.id,BASE+'/live_data/milestone/'+m.id+'/game_stats',{ttl:25000,maxStale:120000,parse:text=>{const value=MatchdaySoccerEvents.kalshi(m,{},JSON.parse(text),Date.now());return value.coverage?value:null;}});if(r.data)kalshi={...r.data,at:r.at,stale:Boolean(r.stale)};}catch{}
      if(kalshi?.ok&&!kalshi.stale){fillSoccerStats(m,MatchdaySoccerEvents.completeStats(primary)?primary:kalshi);return kalshi;}
      try{const backup=await comparisons.soccerTimeline(m);if(backup?.ok&&!backup.stale){fillSoccerStats(m,MatchdaySoccerEvents.completeStats(primary)?primary:backup);return backup;}if(!primary?.ok)primary=backup;}catch{}
      const basic=cache?.games.find(g=>g.id===m.id)?.soccerEvents;
      const result=kalshi||(basic?.ok?basic:null)||primary||{ok:false,message:'No event coverage is available for this match yet.'};fillSoccerStats(m,MatchdaySoccerEvents.completeStats(primary)?primary:result);return result;
    })().then(respond).catch(()=>respond({ok:false,message:'Couldn’t update match events.'}));return true;
  }
  if(message?.type==='matchday:compare'&&ownSidebar&&MatchdayTracking.validId(message.gameId)) {
    readScores().catch(()=>cache).then(async()=>{
      const milestone=discovery.find(m=>m.id===message.gameId)||trackedGames.get(message.gameId)?.milestone;
      const cached=cache?.games.find(g=>g.id===message.gameId)||trackedGames.get(message.gameId)?.game;
      if(!milestone)return {ok:false,message:'This game is no longer available. Refresh the list.'};
      const game={...(cached||MatchdaySports.normalize(milestone,undefined))},sport=MatchdaySports.sportOf(milestone),fragments=[];
      const availability=sport==='basketball'?nbaAvailability.get(milestone).then(value=>{if(value){game.nbaAvailability=value;publishSupplements([{milestone,game}],['nbaAvailability']);}}).catch(()=>{}):Promise.resolve();
      let primary;try{primary=await comparisons.compare(comparisonMilestone(milestone),sport,{details:true});}catch{}if(primary)fragments.push(primary);
      if(!primary?.ok||primary.partial||primary.sources?.every(s=>s.stale))try{const history=await liveBackup.compare(milestone);if(history)fragments.push(history);}catch{}
      if(sport==='soccer')try{const timeline=await liveBackup.timeline(milestone);if(timeline?.ok){game.soccerStats=timeline;if(!timeline.stale)fillSoccerStats(milestone,timeline);}}catch{}
      if(sport==='hockey')try{const data=await hockeyFeed.get(milestone,{details:true});if(data){game.hockeyLive=data;if(!data.stale&&game.live)publishSupplements([{milestone,game}],['hockeyLive']);}}catch{}
      await availability;
      attachSofascore(milestone,game);
      if(sport==='soccer'){
        const profile=fragments.map(data=>MatchdaySoccerCaution.profile(milestone,game,data)).find(Boolean);
        if(profile){game.soccerScoringProfile=profile;publishSupplements([{milestone,game}],['soccerScoringProfile']);}
      }
      if(sport==='soccer'||sport==='hockey')try{game.leagueRanks=await leagueRanks.get(milestone)||undefined;if(game.leagueRanks)publishSupplements([{milestone,game}],['leagueRanks']);}catch{}
      let combined=MatchdayComparison.compose(milestone,game,...fragments);
      try{combined=await additionalFeeds.enrich(milestone,sport,combined);}catch{}
      const result=MatchdayComparison.compose(milestone,game,combined,...fragments);
      return result;
    }).then(respond).catch(()=>respond({ok:false,message:'Comparison data is temporarily unavailable.'}));return true;
  }
  if(message?.type==='matchday:tracking'&&ownSidebar&&MatchdayTracking.validId(message.gameId)&&typeof message.entered==='boolean') {
    changeTracking(async()=>{
      const stored=await chrome.storage.local.get(['matchdayTracking','matchdayPositionSeen']),tracking=MatchdayTracking.normalize(stored.matchdayTracking),id=message.gameId;
      tracking.entered=tracking.entered.filter(x=>x!==id);tracking.muted=tracking.muted.filter(x=>x!==id);
      (message.entered?tracking.entered:tracking.muted).push(id);
      if(message.entered)tracking.exited=tracking.exited.filter(x=>x!==id);else tracking.confirmed=tracking.confirmed.filter(x=>x!==id);
      const seen=stored.matchdayPositionSeen||{};
      if(message.entered)seen[id]=Date.now();else delete seen[id];
      await chrome.storage.local.set({matchdayTracking:tracking,matchdayPositionSeen:seen});return tracking;
    }).then(tracking=>respond({ok:true,tracking})).catch(()=>respond({ok:false}));return true;
  }
  if(message?.type==='matchday:positions') {
    let source;try{source=new URL(sender.url||sender.tab?.url);}catch{return;}
    if(sender.id!==chrome.runtime.id||sender.frameId!==0||source.protocol!=='https:'||!/^(?:www\.|pro\.|trade\.)?kalshi\.com$/i.test(source.hostname)||!/^\/portfolio\/?$/.test(source.pathname)||typeof message.account!=='string'||!/^(?:[0-9]|[1-5][0-9]|6[0-3])$/.test(message.account)||message.evidence!=='portfolio-contracts'||!Array.isArray(message.eventTickers))return;
    // Old content scripts and a game URL with leftover holdings DOM are never entry evidence.
    if(sender.tab?.url){try{const tabSource=new URL(sender.tab.url);if(tabSource.origin!==source.origin||!/^\/portfolio\/?$/.test(tabSource.pathname))return;}catch{return;}}
    const account=Number(message.account);
    if(typeof portfolio.syncAccount==='function'){
      portfolio.ready.then(async()=>{
        if(!portfolio.configured())return false;
        const previous=(await chrome.storage.local.get('matchdaySportsSubaccount')).matchdaySportsSubaccount;
        if(account>0&&previous!==account)await chrome.storage.local.set({matchdaySportsSubaccount:account});
        const data=await readScores(),snapshot=await sportsHoldings(await portfolio.sync());
        await applyApiHoldings(snapshot,data.games.map(game=>({game,milestone:discovery.find(m=>m.id===game.id)})).filter(e=>e.milestone));
        return true;
      }).then(handled=>{
        if(handled||account!==0){respond({ok:handled});return;}
        legacyPositionSnapshot();
      }).catch(()=>respond({ok:false}));return true;
    }
    if(account!==0)return;
    legacyPositionSnapshot();return true;
    function legacyPositionSnapshot(){
    const validTicker=t=>typeof t==='string'&&/^KX[A-Z0-9]+-[A-Z0-9-]+$/.test(t);
    const tickers=new Set(message.eventTickers.slice(0,200).filter(validTicker));
    const observedAt=Number.isFinite(message.observedAt)&&message.observedAt>0&&message.observedAt<=Date.now()+5000?message.observedAt:0;
    const complete=message.complete===true&&/^\/portfolio\/?$/.test(source.pathname)&&!source.search&&message.account==='0'&&observedAt>0&&message.eventTickers.length<=200&&message.eventTickers.every(validTicker);
    portfolio.ready.then(()=>portfolio.configured()?null:readScores().then(data=>changeTracking(async()=>{
      const stored=await chrome.storage.local.get(['matchdayTracking','matchdayPositionSync','matchdayPositionSeen']),tracking=MatchdayTracking.normalize(stored.matchdayTracking);
      const sync=stored.matchdayPositionSync,seen=stored.matchdayPositionSeen||{};
      const active=new Set(data.games.map(g=>g.id));
      for(const m of discovery) if(active.has(m.id)) {
        const related=MatchdayMarkets.related(m);
        // A delayed portfolio observation must not undo a newer snapshot.
        const held=related.some(t=>tickers.has(t)&&(!sync||observedAt>sync.at||sync.eventTickers?.includes(t)));
        if(held){
          tracking.muted=tracking.muted.filter(id=>id!==m.id);
          if(!tracking.entered.includes(m.id))tracking.entered.push(m.id);
          if(!tracking.confirmed.includes(m.id))tracking.confirmed.push(m.id);tracking.exited=tracking.exited.filter(id=>id!==m.id);
          seen[m.id]=Math.max(seen[m.id]||0,observedAt||Date.now());
        }else if(complete&&(!sync||observedAt>=sync.at)&&(seen[m.id]||0)<=observedAt&&!related.some(t=>tickers.has(t))){
          const wasHeld=tracking.confirmed.includes(m.id)||related.some(t=>sync?.eventTickers?.includes(t));
          if(wasHeld&&!tracking.exited.includes(m.id))tracking.exited.push(m.id);
          tracking.entered=tracking.entered.filter(id=>id!==m.id);tracking.confirmed=tracking.confirmed.filter(id=>id!==m.id);delete seen[m.id];
        }
      }
      for(const id of Object.keys(seen))if(!tracking.entered.includes(id))delete seen[id];
      const changes={matchdayPositionSeen:seen};
      if(complete&&(!sync||observedAt>=sync.at))changes.matchdayPositionSync={at:observedAt,eventTickers:[...tickers]};
      if(JSON.stringify(tracking)!==JSON.stringify(MatchdayTracking.normalize(stored.matchdayTracking)))changes.matchdayTracking=tracking;
      await chrome.storage.local.set(changes);
    }))).then(()=>respond({ok:true})).catch(()=>respond({ok:false}));
    }
  }
  if (message?.type !== 'matchday:scores') return;
  if (!ownSidebar) return;
  readScores(message.force===true).then(data => respond({ ok: true, ...data })).catch(error => respond({ ok: false, error: error.message }));
  return true;
});

ensureMonitor();
