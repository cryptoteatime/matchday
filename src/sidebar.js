(() => {
  'use strict';
  const { SPORTS, sortGames, scoringPace, paceDisplay } = MatchdaySports;
  const { categories, normalize } = MatchdaySettings;
  const $ = id => document.getElementById(id);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let comparison=null,comparisonRequest=0,dataKeys={};
  let tracking=MatchdayTracking.normalize();
  let favorites = [], preferences = normalize(), sport = 'all', view = 'games', settingsOpen = false, settingsTab = 'general';
  let games = [], busy = false, fetchedAt = 0, error = '', errorDetail = '', staleTimer;
  let companionView=false,companionScroll=null,companionSaved='';
  function saveCompanionView(){
    if(!companionView||companionScroll!==null)return;
    const value=JSON.stringify({schema:1,sport,view,fifteen:fifteenMode,sort:$('sort').value,query:$('fifteen-search').value.slice(0,100),scroll:Math.round($('games').scrollTop)});
    if(value===companionSaved)return;try{localStorage.setItem('matchdayCompanionView',value);companionSaved=value;}catch{}
  }
  function restoreCompanionScroll(){if(companionScroll!==null&&($('games').querySelector('article')||(fifteenMode?fifteenData?.checkedAt:fetchedAt))){$('games').scrollTop=companionScroll;companionScroll=null;}saveCompanionView();}
  async function restoreCompanionView(){
    try{if(!await chrome.tabs?.getCurrent?.())return;const r=await chrome.runtime.sendMessage({type:'matchday:companion-view'});if(r?.companion!==true)return;companionView=true;const v=JSON.parse(localStorage.getItem('matchdayCompanionView'));if(v?.schema!==1)return;
      if(['all',...SPORTS.map(s=>s.id)].includes(v.sport))sport=v.sport;if(['games','favorites','entered','combos'].includes(v.view))view=v.view;fifteenMode=v.fifteen===true;
      if([...$('sort').options].some(o=>o.value===v.sort))$('sort').value=v.sort;if(typeof v.query==='string')$('fifteen-search').value=v.query.slice(0,100);if(Number.isFinite(v.scroll)&&v.scroll>=0)companionScroll=Math.min(100000,v.scroll);
    }catch{}
  }
  window.addEventListener('pagehide',saveCompanionView);

  let fifteenData=null,fifteenBusy=false,fifteenError='',fifteenAttempt=0,fifteenTimer,fifteenMode=false,fifteenMeta={},fifteenFavorites=[],fifteenFavoriteMigration=false,fifteenPaintAt=0,fifteenChartViews={},chartSave=Promise.resolve();
  let fifteenReadingOrder=null,fifteenOrderScope='',fifteenPointerCard=null,fifteenForceOrder=false,fifteenWasScrolled=false;
  const fifteenState=globalThis.MatchdayFifteenView?.createState?.();
  globalThis.MatchdaySidebarCheck?.attach({runtime:chrome.runtime,document,state:()=>({soccer:!document.hidden&&!fifteenMode&&!settingsOpen&&view==='games'&&(comparison?games.find(g=>g.id===comparison.id)?.sport==='soccer':['all','soccer'].includes(sport)),hockey:!document.hidden&&!fifteenMode&&!settingsOpen&&view==='games'&&(comparison?games.find(g=>g.id===comparison.id)?.sport==='hockey':['all','hockey'].includes(sport)),forecasts:!document.hidden&&settingsOpen&&settingsTab==='forecasts',active:!document.hidden&&fifteenMode&&!settingsOpen&&!comparison&&view==='games'&&!MatchdayFifteenView.searchKey($('fifteen-search').value),ready:!!fifteenData&&!fifteenError&&Date.now()>=fifteenData.checkedAt&&Date.now()-fifteenData.checkedAt<=30000,rows:fifteenState?.inspect?.()||[]})});
  const fifteenWire=MatchdayFifteenWire.receiver();let wireRecovery,wireRecoveryAt=0;
  function receiveFifteenWire(frame){if(fifteenWire.seen(frame))return true;const data=fifteenWire.accept(frame);if(!data)return false;acceptFifteen(data);if(fifteenMode&&!settingsOpen)scheduleRender();return true;}
  function recoverFifteenWire(){
    if(wireRecovery)return wireRecovery;if(Date.now()-wireRecoveryAt<1000)return Promise.resolve(false);wireRecoveryAt=Date.now();
    wireRecovery=Promise.resolve(chrome.runtime.sendMessage({type:'matchday:fifteen-snapshot'})).then(r=>!!(r?.ok&&r.frame&&receiveFifteenWire(r.frame))).catch(()=>false).finally(()=>wireRecovery=undefined);return wireRecovery;
  }
  let quoteBusy=false,quoteAttempt=0;
  let streamWatchBusy=false,streamWatchAt=0;
  function renewFifteenStream(){
    const now=Date.now();if(document.hidden||streamWatchBusy||now-streamWatchAt<10000)return;
    streamWatchAt=now;streamWatchBusy=true;
    Promise.resolve(chrome.runtime.sendMessage({type:'matchday:fifteen-watch',visible:true})).catch(()=>{}).finally(()=>streamWatchBusy=false);
  }
  async function refreshFifteenQuotes(){
    if(quoteBusy||document.hidden||!fifteenData?.rows?.length)return;
    quoteBusy=true;quoteAttempt=Date.now();
    try{const data=await chrome.runtime.sendMessage({type:'matchday:fifteen-quotes',wire:1});if(data?.ok&&data.frame){if(!receiveFifteenWire(data.frame))recoverFifteenWire();}else if(data?.ok&&Array.isArray(data.rows)){acceptFifteen(data);if(fifteenMode&&!settingsOpen)render();}}catch{}finally{quoteBusy=false;}
  }
  function prepareFifteen(at=Date.now()){return fifteenState?.prepare(fifteenData,at)||fifteenData;}
  function updateFifteenBadge(){
    const button=document.querySelector('#sports [data-view="fifteen"]');if(!button)return;
    const at=Date.now(),board=prepareFifteen(at);recordBlue(board,at);
    const count=globalThis.MatchdayFifteenView?.readyCount?.(board,at)||0;
    let badge=button.querySelector('.fifteen-badge');if(count&&!badge){badge=document.createElement('span');badge.className='fifteen-badge';badge.setAttribute('aria-hidden','true');button.append(badge);}
    if(badge){badge.hidden=!count;badge.textContent=count>99?'99+':String(count);}
    button.setAttribute('aria-label',count?`15m · ${count} ready ${count===1?'opportunity':'opportunities'}`:'15m');
  }
  const recordedBlue=new Set(),pendingBlue=new Map();let blueRecording=false,blueRetryAt=0;
  function recordBlue(board,at=Date.now()){
    if(document.hidden||!globalThis.MatchdayFifteenView?.blueObservation)return;
    for(const row of board?.rows||[]){const observation=MatchdayFifteenView.blueObservation(row,at);if(!observation)continue;
      let indicators,captured=false;
      for(const stage of [...(observation.mode==='ready'?['first']:[]),...(observation.market.close-at<=120000?['final2m']:[])]){const key=[row.market.id,'blue-observation-1',observation.model.version,stage].join('|');if(!recordedBlue.has(key)&&!pendingBlue.has(key)){if(!captured){captured=true;try{indicators=MatchdayFifteenResearch.blueIndicators(row.market,row.chart,at,observation.model);}catch{indicators=null;}}pendingBlue.set(key,{...observation,indicators,stage});}}
    }
    const live=new Set((board?.rows||[]).map(r=>r.market.id));
    for(const key of recordedBlue)if(!live.has(key.split('|')[0]))recordedBlue.delete(key);
    for(const [key,o] of pendingBlue)if(at-o.at>300000)pendingBlue.delete(key);
    if(blueRecording||at<blueRetryAt||!pendingBlue.size)return;blueRecording=true;const batch=[...pendingBlue.entries()].slice(0,80),keys=new Set(batch.map(([key])=>key));
    chrome.runtime.sendMessage({type:'matchday:blue-observations',rows:batch.map(([,o])=>o)}).then(r=>{if(r?.ok){for(const key of r.recorded||[])if(keys.has(key)){recordedBlue.add(key);pendingBlue.delete(key);}if(batch.some(([key])=>pendingBlue.has(key)))blueRetryAt=Date.now()+5000;}else blueRetryAt=Date.now()+1000;}).catch(()=>{blueRetryAt=Date.now()+1000;}).finally(()=>blueRecording=false);
  }
  const recordedPriceWatches=new Set(),recordingPriceWatches=new Set();
  function recordPriceWatches(board){
    const rows=[],keys=[];
    for(const row of board?.rows||[]){
      const s=row.priceSignal;if(s?.count!==2||s.quoteAt!==row.market.quoteAt||s.sourceAt!==row.lastModel?.at||Date.now()-s.at>12000)continue;
      const key=[row.market.id,s.version,s.side,s.color].join('|');if(recordedPriceWatches.has(key)||recordingPriceWatches.has(key))continue;
      const w=MatchdayFifteen.priceWatch(row.market,row.chart,Date.now());if(!w||w.side!==s.side||w.color!==s.color)continue;
      keys.push(key);recordingPriceWatches.add(key);rows.push({market:row.market,model:row.lastModel,priceSignal:s});
    }
    if(rows.length)chrome.runtime.sendMessage({type:'matchday:price-watches',rows}).then(r=>{if(r?.ok)for(const key of r.recorded||[])if(keys.includes(key))recordedPriceWatches.add(key);}).catch(()=>{}).finally(()=>{for(const key of keys)recordingPriceWatches.delete(key);});
    if(recordedPriceWatches.size>320)for(const k of recordedPriceWatches)if(!board.rows.some(r=>k.startsWith(r.market.id+'|')))recordedPriceWatches.delete(k);
  }
  function acceptFifteen(data){
    if(!data||!Array.isArray(data.rows)||fifteenData?.checkedAt>data.checkedAt)return;
    fifteenData=data;fifteenMeta={...fifteenMeta,...data.meta};fifteenError='';recordPriceWatches(prepareFifteen());updateFifteenBadge();
  }
  let savedFifteenView,viewWrite,viewDirty=false;
  async function persistFifteen(){
    if(!fifteenState)return;viewDirty=true;if(viewWrite)return viewWrite;let failed=false;
    viewWrite=Promise.resolve().then(async()=>{while(viewDirty){viewDirty=false;const saved=fifteenState.snapshot(),encoded=JSON.stringify(saved);if(encoded.length*2>MatchdayFifteenView.SNAPSHOT_BYTES)throw Error('Restart cache exceeds its size limit');if(encoded!==savedFifteenView){await chrome.storage.local.set({matchdayFifteenView:saved});savedFifteenView=encoded;}}}).catch(e=>{failed=true;throw e;}).finally(()=>{viewWrite=undefined;if(viewDirty&&!failed)persistFifteen().catch(()=>{});});return viewWrite;
  }

  async function migrateFifteenFavorites(){
    if(fifteenFavoriteMigration)return;
    for(const row of fifteenData?.rows||[])if(favorites.includes(row.market.id)){const key=MatchdayFifteen.favoriteKey(row.market);if(key&&!fifteenFavorites.includes(key))fifteenFavorites.push(key);}
    fifteenFavoriteMigration=true;await chrome.storage.local.set({matchdayFifteenFavorites:{schema:1,keys:fifteenFavorites}});
  }
  function tickFifteen(){
    if(document.hidden)return;
    renewFifteenStream();
    const now=Date.now(),crossed=t=>t>fifteenPaintAt&&t<=now;
    const changed=(fifteenData?.rows||[]).some(({market:m,chart:c})=>[m.close,m.close-120000,m.quoteAt+12001,c?.receivedAt+15001,c?.points?.at(-1)?.[0]+12001].some(crossed));
    if(changed&&fifteenMode&&!settingsOpen)render();
    else if(fifteenMode&&!settingsOpen)for(const time of $('games').querySelectorAll('.fifteen-countdown'))time.textContent=MatchdayFifteenView.countdown(Date.parse(time.dateTime)-now);
    updateFifteenBadge();
    const fresh=t=>Number.isFinite(t)&&t<=now&&now-t<6000;
    const streamed=fifteenData?.streaming===true&&fifteenData.rows?.length>0;
    const quotesFresh=streamed&&fifteenData.rows.every(r=>r.market.close>now&&fresh(r.market.quoteAt));
    const assetsFresh=quotesFresh&&fifteenData.rows.every(r=>r.market.method==='average60'&&r.chart?.source==='Kalshi live CF average'&&fresh(r.chart.receivedAt)&&fresh(r.chart.points?.at(-1)?.[0]));
    if(now-fifteenAttempt>=(assetsFresh?15000:5000))refreshFifteen();
    if(!quotesFresh&&now-quoteAttempt>=2000)refreshFifteenQuotes();
  }
  function watchFifteen(){
    clearInterval(fifteenTimer);
    fifteenTimer=setInterval(tickFifteen,1000);
  }
  async function refreshFifteen(){
    if(fifteenBusy||document.hidden)return;
    fifteenBusy=true;fifteenAttempt=Date.now();if(fifteenMode)$('refresh').disabled=true;
    try{const data=await chrome.runtime.sendMessage({type:'matchday:fifteen',wire:1,combos:fifteenMode&&view==='combos'});if(!data?.ok)throw Error(data?.message||'Couldn’t update 15m prices. Waiting for fresh data.');if(data.meta&&(data.frame?.data?.checkedAt??data.frame?.top?.checkedAt??data.checkedAt)>=(fifteenData?.checkedAt||0))fifteenMeta={...fifteenMeta,...data.meta};if(data.frame){if(!receiveFifteenWire(data.frame)&&!await recoverFifteenWire())throw Error('Waiting for cached price sync');}else acceptFifteen(data);await Promise.allSettled([migrateFifteenFavorites(),persistFifteen()]);}
    catch(e){fifteenError=e.message||'Couldn’t update 15m prices. Waiting for fresh data.';}
    finally{fifteenBusy=false;if(fifteenMode&&!settingsOpen)render();else updateFifteenBadge();}
  }
  const painted = new Map();
  const eventViews=new Map(),openEvents=new Set(),eventFlights=new Set(),eventAttempts=new Map(),eventQueue=new Set();
  let eventScrollTimer;
  const recordedViews=new Map();
  function predictionMetrics(metrics){
    const groups=new Map();
    for(const row of metrics||[]){if(!(row.totalMatches>0))continue;if(!groups.has(row.sport))groups.set(row.sport,[]);groups.get(row.sport).push(row);}
    return [...groups].map(([sport,rows])=>{
      const label=escape(SPORTS.find(s=>s.id===sport)?.label||sport),unit=sport==='soccer'||sport==='hockey'?'goals':'pts';
      const metric=r=>`<strong>${Number(r.totalMAE).toFixed(1)} ${unit}</strong><small>${r.totalMatches} ${r.totalMatches===1?'match':'matches'} · avg. total error</small>`;
      if(rows.length===1)return `<div class="prediction-metric"><span>${label}</span>${metric(rows[0])}</div>`;
      const model=r=>{const v=r.modelVersion||'Unknown model',base=v.startsWith('pace-')?'Pace only':/^(?:hockey|soccer)-/.test(v)?'Stats + pace':v;return base+(v.includes('-custom-')?' · custom':'');};
      return `<section class="prediction-sport"><h3>${label}</h3>${rows.map(r=>`<div class="prediction-metric" title="${escape(r.modelVersion||'Unknown model')}"><span>${escape(model(r))}</span>${metric(r)}</div>`).join('')}</section>`;
    }).join('');
  }
  function stageMetricsMarkup(metrics){
    const groups=new Map();for(const r of metrics||[]){if(!groups.has(r.sport))groups.set(r.sport,[]);groups.get(r.sport).push(r);}
    const number=n=>Number.isFinite(n)?n.toFixed(1):'—',percent=n=>Number.isFinite(n)?Math.round(n*100)+'%':'—';
    return [...groups].map(([sport,rows])=>{const unit=['soccer','hockey'].includes(sport)?'goals':'pts',label=escape(SPORTS.find(s=>s.id===sport)?.label||sport),models=new Set(rows.map(r=>r.modelVersion));
      return `<details class="stage-history"><summary>${label}</summary><table><thead><tr><th>Checkpoint</th><th>Total error</th><th>Winner</th></tr></thead><tbody>${rows.sort((a,b)=>a.modelVersion.localeCompare(b.modelVersion)||a.stage.localeCompare(b.stage,undefined,{numeric:true})).map(r=>{const w=r.winner?.matches?r.winner:r.researchWinner,shadow=!r.winner?.matches&&w?.matches,stage=r.stage.replace('minute-','')+(r.stage.startsWith('minute-')?'m':''),model=models.size>1?`<small>${escape(r.modelVersion)}</small>`:'';return `<tr><td>${escape(stage)}${model}</td><td title="Average absolute miss in the final regulation total. Signed bias: ${number(r.totalBias)} ${unit}.">${r.totalMatches?`${number(r.totalMAE)} ${unit}<small>n=${r.totalMatches}</small>`:'—'}</td><td title="${shadow?'Research model; not used by live forecasts. ':''}Mean confidence ${percent(w?.meanConfidence)}. Brier ${Number.isFinite(w?.brier)?w.brier.toFixed(3):'—'}. Winner accuracy uses confirmed results.">${w?.matches?`${percent(w.accuracy)}${shadow?' · research':''}<small>n=${w.matches}</small>`:'—'}</td></tr>`;}).join('')}</tbody></table></details>`;}).join('');
  }
  async function predictionReport(check=false,download=false){
    $('prediction-check').disabled=true;$('prediction-export').disabled=true;
    try{
      const response=await chrome.runtime.sendMessage({type:'matchday:prediction-report',check,export:download});
      if(!response?.ok||!response.data)throw Error(response?.message||'Couldn’t read prediction history.');
      const data=download?{...response.data.summary,archive:response.data.archive||response.data.summary.archive,sportsComparisons:response.data.sportsComparisons}:response.data;
      $('prediction-status').textContent=data.error||`Recording locally · ${data.games} games · ${data.snapshots} samples · ${data.verified} results matched${data.archive?` · ${data.archive.games} archived`:""}${Object.values(data.sportsComparisons?.protocols||{}).some(s=>s.status==='ready')?` · ${Object.values(data.sportsComparisons.protocols).filter(s=>s.status==='ready').map(s=>SPORTS.find(p=>p.id===s.sport)?.label||s.sport).join(', ')} comparison ready`:data.sportsComparisons?.error?' · comparison unavailable':''}`;
      $('prediction-results').innerHTML=data.stageMetrics?.length?stageMetricsMarkup(data.stageMetrics):predictionMetrics(data.metrics)+(data.verified?'<p class="context-through" title="Uses each match’s first saved forecast; observation times vary. These results do not establish calibrated win probabilities.">First saved forecasts · early results</p>':'<p class="context-through">Accuracy will appear as final scores are verified.</p>');
      if(data.archive?.removed)$('prediction-results').insertAdjacentHTML('beforeend','<p class="context-through">Archive retention removed older matches.</p>');
      if(download){const blob=new Blob([JSON.stringify(response.data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`matchday-predictions-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
    }catch(e){$('prediction-status').textContent=e.message||'Couldn’t read prediction history.';}
    finally{$('prediction-check').disabled=false;$('prediction-export').disabled=false;}
  }
  function updateStatus(data){
    if(!data?.ok||!/^\d+(?:\.\d+){2,3}$/.test(data.current||''))return;
    $('update-version').textContent='v'+data.current;
    const link=$('update-available');link.hidden=!data.available;
    if(data.available){link.href=data.url;link.textContent='Update '+data.version;}
    $('update-status').textContent=data.available?'Update available':data.error?'Check unavailable':data.checkedAt?'Up to date':'';
  }
  async function checkUpdates(check=false){
    if(check)$('update-check').disabled=true;
    try{updateStatus(await chrome.runtime.sendMessage({type:'matchday:updates',check}));}
    catch{if(check)$('update-status').textContent='Check unavailable';}
    finally{if(check)$('update-check').disabled=false;}
  }
  function blueTimingMarkup(d){
    const b=d.blueComparison;if(!b)return (d.blueResults||[]).map(c=>`<p>${escape(c.model)} · Blue ${c.stage==='first'?'first':'final 2m'}: ${c.settled?Math.round(c.winRate*100)+'% · '+c.wins+'/'+c.settled+(c.pending?' · '+c.pending+' pending':''):c.pending+' pending'}${c.settled?' · '+c.settledWindows+' windows':''}</p>`).join('');
    if(b.status==='error')return '<p>Blue timing unavailable · saved data kept</p>';
    if(b.status==='ready')return `<p>Blue timing · ready</p><p>First blue before 2m: ${b.result.early.wins}/${b.result.early.markets} · ${Math.round(b.result.early.winRate*100)}%</p><p>First blue inside 2m: ${b.result.late.wins}/${b.result.late.markets} · ${Math.round(b.result.late.winRate*100)}%</p>`;
    if(b.status==='resolving')return `<p>Blue timing · ${b.pendingResults} settlements pending</p>`;
    const c=b.counts,q=b.plan?.requirements;return c&&q?`<p>Blue timing · Early ${c.early.markets}/${q.marketsPerGroup} · Late ${c.late.markets}/${q.marketsPerGroup} · Rounds ${c.windows}/${q.windows}</p>`:'<p>Blue timing · collecting</p>';
  }
  function indicatorReviewMarkup(data){
    const d=data.blueIndicatorComparison;if(!d)return '';
    if(d.status==='error')return '<details class="stage-history"><summary>Signal indicators · unavailable</summary><p>Saved data kept</p></details>';
    const labels={'first-early':'First >2m','first-late':'First ≤2m',final2m:'Again ≤2m'},rules={emaNotAligned:'EMA alignment',emaSlopesAgainst:'EMA slopes',stochAgainst:'Stoch K/D',stochAdverseCross:'Stoch cross',stochExtremeTurn:'Stoch turn',lowContractVolumeRate:'Volume rate',lowContractActivity:'Activity'},groups=Object.entries(d.cohorts||{}),done=groups.filter(([,g])=>g.status==='ready').length;
    const pct=v=>Number.isFinite(v)?Math.round(v*100)+'%':'—';
    return `<details class="stage-history"><summary>Signal indicators · ${done?done+' complete':'collecting'}</summary>${groups.map(([key,g])=>{const title=labels[key]||key;if(g.status==='collecting')return `<p>${escape(title)} · ${g.counts?.windows||0}/${d.plan?.requirements?.windows||100} rounds</p>`;if(g.status==='resolving')return `<p>${escape(title)} · ${g.pendingResults} settlements pending</p>`;const r=g.result;if(!r)return '';return `<details><summary>${escape(title)} · ${r.status==='reviewable'?'ready':'limited losses'}</summary><table><thead><tr><th>Warning</th><th>Losses caught</th><th>Winners flagged</th></tr></thead><tbody>${(r.warnings||[]).map(w=>`<tr><td title="${escape(w.missing+' unavailable; '+w.known?.markets+' known. '+(w.enoughForReview?'Coverage met.':'Limited sample.'))}">${escape(rules[w.rule]||w.rule)}</td><td>${pct(w.lossRecall)}<small>${w.flagged.losses}/${w.known.losses}</small></td><td>${pct(w.falseAlarmRate)}<small>${w.flagged.wins}/${w.known.wins}</small></td></tr>`).join('')}</tbody></table></details>`;}).join('')}</details>`;
  }
  function quoteReturnsMarkup(data){
    const groups=data?.groups?.filter(g=>g.isEntrySignal&&g.settled)||[];if(!groups.length)return '';
    const roi=n=>Number.isFinite(n)?(n>=0?'+':'')+(n*100).toFixed(1)+'%':'—',price=n=>Number.isFinite(n)?(n*100).toFixed(1)+'¢':'—';
    return `<details class="stage-history"><summary>Blue quote returns</summary><table><thead><tr><th>Signal</th><th>Ask / n</th><th>Gross return</th></tr></thead><tbody>${groups.map(g=>`<tr><td title="${escape(g.model)}; ${g.windows} settlement rounds; ${g.meanSeconds?.toFixed(0)||'—'} seconds remaining on average.">${g.timing==='early-first'?'First >2m':g.timing==='late-first'?'First ≤2m':'Again ≤2m'}</td><td>${price(g.meanSettledAsk)}<small>n=${g.settled}</small></td><td title="One contract per signal at its recorded ask, held to confirmed settlement. Before fees/slippage; quotes are not fills. Overlapping signal groups must not be added.">${roi(g.grossQuoteReturnOnCost)}</td></tr>`).join('')}</tbody></table>${groups.map(g=>`<details><summary>${g.timing==='early-first'?'First >2m':g.timing==='late-first'?'First ≤2m':'Again ≤2m'} · assets / prices</summary><table><tbody>${(g.assets||[]).map(a=>`<tr><td>${escape(a.asset)}</td><td>${price(a.meanAsk)} · n=${a.settled}</td><td>${roi(a.grossQuoteReturnOnCost)}</td></tr>`).join('')}${(g.priceBands||[]).filter(a=>a.settled).map(a=>`<tr><td>${Math.round(a.minimum*100)}–&lt;${Math.round(a.maximumExclusive*100)}¢</td><td>n=${a.settled}</td><td>${roi(a.grossQuoteReturnOnCost)}</td></tr>`).join('')}</tbody></table></details>`).join('')}<small>Quoted asks · before fees · overlapping groups</small></details>`;
  }
  async function exportForecastChecks(){
    const button=$('paper-checks-export');button.disabled=true;
    try{const {parts}=await MatchdayPaperExport.read(chrome.runtime,'checks'),url=URL.createObjectURL(new Blob(parts,{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='matchday-checks-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
    catch{$('paper-status').textContent='Check export unavailable · saved data kept';}
    finally{button.disabled=false;}
  }
  async function paperReport(download=false){
    try{$('paper-export').disabled=true;let parts,d;if(download){$('paper-status').textContent='Exporting…';const result=await MatchdayPaperExport.read(chrome.runtime);parts=result.parts;d=result.summary;}else{const r=await chrome.runtime.sendMessage({type:'matchday:paper-report',export:false});if(!r?.ok)throw Error();d=r.data;}$('paper-status').textContent=d.error||`Forecasts · ${d.settled}/${d.rounds} markets settled${d.lastAt?' · checked '+new Date(d.lastAt).toLocaleTimeString():''}${d.comparison?.status==='ready'?' · comparison ready':d.comparison?.status==='error'?' · comparison unavailable':''}`;
      $('paper-calibration').innerHTML=blueTimingMarkup(d)+indicatorReviewMarkup(d)+quoteReturnsMarkup(d.quoteReturns)+(d.probabilityChecks||[]).map(c=>`<p>${escape(c.model)} · ${escape(c.band)}: predicted ${Math.round(c.predicted*100)}%, observed ${Math.round(c.observed*100)}% · ${c.samples} markets / ${c.windows} time windows</p>`).join('')||'Waiting for confirmed outcomes. Recent, overlapping markets do not validate a win percentage.';
      if(download){const url=URL.createObjectURL(new Blob(parts,{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='matchday-paper-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
    }catch{$('paper-status').textContent='Forecast history unavailable · saved data kept';}finally{$('paper-export').disabled=false;}
  }

  function recordDisplayed(sorted){
    if(!globalThis.MatchdayPredictionLog||error||settingsOpen||comparison||document.hidden)return;
    const visible=new Set([...document.querySelectorAll('article [data-entered]')].map(el=>el.dataset.entered)),at=Date.now(),observations=[];
    for(const g of sorted){
      if(!visible.has(g.id)||at-(recordedViews.get(g.id)||0)<120000)continue;
      const observed={...g,soccerLiveData:[g.soccerEvents,eventViews.get(g.id),g.soccerStats]};
      if(!MatchdayPredictionLog.capture(observed,at))continue;
      recordedViews.set(g.id,at);observations.push(observed);
    }
    if(observations.length)chrome.runtime.sendMessage({type:'matchday:prediction-observations',games:observations}).catch(()=>{});
    for(const id of recordedViews.keys())if(!games.some(g=>g.id===id))recordedViews.delete(id);
  }
  const openStreams=new Set(),streamsAbove=new Set(),selectedStreams=new Map();
  function paint(id, markup) {
    if(painted.get(id)===markup)return;
    $(id).innerHTML=markup;painted.set(id,markup);
  }
  function patch(current,next){
      if(current.nodeType!==next.nodeType||current.nodeName!==next.nodeName){current.replaceWith(next);return;}
      if(current.nodeType===3){if(current.nodeValue!==next.nodeValue)current.nodeValue=next.nodeValue;return;}
      if(current.nodeType!==1)return;
      for(const attr of [...current.attributes])if(!next.hasAttribute(attr.name))current.removeAttribute(attr.name);
      for(const attr of [...next.attributes])if(current.getAttribute(attr.name)!==attr.value)current.setAttribute(attr.name,attr.value);
      for(let i=0;i<next.childNodes.length;i++){
        const fresh=next.childNodes[i],old=current.childNodes[i];
        if(old)patch(old,fresh.cloneNode(true));else current.append(fresh.cloneNode(true));
      }
      while(current.childNodes.length>next.childNodes.length)current.lastChild.remove();
  }
  function viewport(pane,selector){
    const rows=[...pane.querySelectorAll(selector)],frame=pane.getBoundingClientRect(),scroll=pane.scrollTop;
    return {scroll,rows,visible:scroll>0?rows.map(node=>{const {top,bottom}=node.getBoundingClientRect();return {node,top,bottom};}).filter(r=>r.bottom>frame.top&&r.top<frame.bottom):[],focus:pane.contains(document.activeElement)?document.activeElement:null};
  }
  function restoreViewport(pane,saved,selector){
    // Follow a stationary visible row, never a row that just got promoted.
    const rows=[...pane.querySelectorAll(selector)],indices=new Map(saved.rows.map((node,i)=>[node,i])),tails=[],links=new Map();
    for(const node of rows){const index=indices.get(node);if(index===undefined)continue;let lo=0,hi=tails.length;while(lo<hi){const mid=(lo+hi)>>1;if(indices.get(tails[mid])<index)lo=mid+1;else hi=mid;}links.set(node,lo?tails[lo-1]:null);tails[lo]=node;}
    const stationary=new Set();for(let node=tails.at(-1);node;node=links.get(node))stationary.add(node);
    if(saved.focus?.isConnected&&document.activeElement!==saved.focus)saved.focus.focus({preventScroll:true});
    pane.scrollTop=saved.scroll;
    const anchor=saved.visible.find(r=>r.node.isConnected&&stationary.has(r.node));
    if(anchor)pane.scrollTop+=anchor.node.getBoundingClientRect().top-anchor.top;
  }
  function paintFifteen(markup){
    const pane=$('games'),scope='15m:'+view+':'+MatchdayFifteenView.searchKey($('fifteen-search').value),scopeChanged=fifteenOrderScope!==scope;
    if(scopeChanged){fifteenReadingOrder=null;fifteenPointerCard=null;fifteenOrderScope=scope;pane.scrollTop=0;}
    const inspecting=!!(fifteenPointerCard?.isConnected||pane.contains(document.activeElement)&&document.activeElement?.closest?.('[data-fifteen-card]'));
    const hold=!scopeChanged&&!fifteenForceOrder&&(pane.scrollTop>8||inspecting),released=!!fifteenReadingOrder&&!hold;
    const asset=node=>node.querySelector('[data-fifteen-key]')?.dataset.fifteenKey||node.dataset.fifteenCard;
    if(hold&&!fifteenReadingOrder)fifteenReadingOrder=[...new Set([...pane.querySelectorAll('[data-fifteen-card]')].map(asset))];
    if(!hold)fifteenReadingOrder=null;
    const force=fifteenForceOrder;fifteenForceOrder=false;
    if(painted.get('games')===markup&&!released&&!force&&!scopeChanged)return;
    const saved=viewport(pane,'[data-fifteen-card]');
    const template=document.createElement('template');template.innerHTML=markup;
    const desired=[...template.content.querySelectorAll('[data-fifteen-card]')],desiredKeys=desired.map(asset);
    if(hold){
      const available=new Map();for(const node of desired){const id=asset(node);if(!available.has(id))available.set(id,[]);available.get(id).push(node);}
      for(const id of desiredKeys)if(!fifteenReadingOrder.includes(id))fifteenReadingOrder.push(id);
      const stable=fifteenReadingOrder.flatMap(id=>available.get(id)||[]);
      for(const node of stable)template.content.append(node);
    }
    const key=node=>node.dataset?.fifteenCard?'card:'+node.dataset.fifteenCard:node.dataset?.fifteenPart?'part:'+node.dataset.fifteenPart:null;
    const existing=new Map([...pane.children].map(node=>[key(node),node]).filter(([k])=>k)),used=new Set();let cursor=pane.firstChild;
    for(const fresh of [...template.content.children]){
      const id=key(fresh),old=existing.get(id),node=old||fresh;
      if(old)patch(old,fresh);if(node!==cursor)pane.insertBefore(node,cursor);used.add(node);cursor=node.nextSibling;
    }
    for(const node of [...pane.childNodes])if(!used.has(node))node.remove();
    restoreViewport(pane,saved,'[data-fifteen-card]');
    fifteenWasScrolled=pane.scrollTop>8;
    painted.set('games',markup);
  }
  function paintSports(markup){
    const pane=$('games');if(painted.get('games')===markup)return pane.scrollTop;
    const saved=viewport(pane,'[data-game-id]');
    const template=document.createElement('template');template.innerHTML=markup;
    const cards=new Map([...pane.querySelectorAll('[data-game-id]')].map(n=>[n.dataset.gameId,n]));
    const groupKey=n=>n.getAttribute('aria-label')||n.className||n.nodeName;
    const groups=new Map([...pane.children].map(n=>[groupKey(n),n]));
    const place=(parent,nodes)=>{const keep=new Set(nodes);let cursor=parent.firstChild;for(const n of nodes){if(n!==cursor)parent.insertBefore(n,cursor);cursor=n.nextSibling;}for(const n of [...parent.childNodes])if(!keep.has(n))n.remove();};
    const nodes=[];
    for(const fresh of template.content.children){
      const old=groups.get(groupKey(fresh));
      if(fresh.nodeName!=='SECTION'){if(old)patch(old,fresh);nodes.push(old||fresh);continue;}
      const group=old||fresh.cloneNode(false),children=[];
      for(const child of fresh.children){const card=child.dataset.gameId&&cards.get(child.dataset.gameId);if(card){patch(card,child);children.push(card);}else children.push(child);}
      place(group,children);nodes.push(group);
    }
    place(pane,nodes);painted.set('games',markup);
    restoreViewport(pane,saved,'[data-game-id]');
    return pane.scrollTop;
  }
  let renderRequest;
  function scheduleRender(){
    if(renderRequest)return;const token={};renderRequest=token;
    const flush=()=>{if(renderRequest!==token)return;renderRequest=null;render();};
    if(typeof requestAnimationFrame==='function')requestAnimationFrame(flush);else queueMicrotask(flush);
  }
  function refreshState() {
    $('refresh').disabled=busy;
    $('refresh').textContent=busy?'Updating…':'Refresh';
  }
  let portfolioConfigured;
  function portfolioState(status) {
    if(!status)return;
    const checked=status.at?` · checked ${new Date(status.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}`:'';
    $('portfolio-status').textContent=(status.message||(status.configured?'Connected · read-only':'Not connected'))+checked;
    $('portfolio-disconnect').disabled=!status.configured;
    if(portfolioConfigured!==Boolean(status.configured))$('portfolio-credentials').open=!status.configured;
    portfolioConfigured=Boolean(status.configured);
    $('portfolio-credentials-label').textContent=status.configured?'Change key':'Connect a key';
  }
  function renderForecastControls(draft){
    const controls=MatchdayForecastControls,sport=$('forecast-sport').value,config=draft||controls.get(sport),schema=controls.schemas[sport];
    $('forecast-fields').innerHTML=Object.entries(schema).map(([key,f])=>`<label class="setting-row forecast-field"><span>${escape(f.label)}</span><input aria-label="${escape(f.label)}" aria-describedby="forecast-help-${key}" data-forecast-field="${key}" type="number" min="${f.min}" max="${f.max}" step="${f.step}" value="${config[key]}"><span id="forecast-help-${key}" class="field-tooltip" role="tooltip">${escape(f.help)}</span></label>`).join('');
    const same=name=>JSON.stringify(config)===JSON.stringify(controls.preset(sport,name));
    $('forecast-profile').querySelector('[value="cautious"]').disabled=!('temperature'in config);
    $('forecast-profile').value=same('default')?'default':same('cautious')?'cautious':'custom';
    $('forecast-status').textContent='';
  }
  async function saveForecastControls(){
    const controls=MatchdayForecastControls,inputs=[...document.querySelectorAll('[data-forecast-field]')];
    if(inputs.some(el=>el.value===''||!el.checkValidity())){$('forecast-status').textContent='Check the values';return;}
    const draft=controls.normalize(Object.fromEntries(Object.keys(controls.schemas).map(s=>[s,{...controls.get(s)}])));
    draft[$('forecast-sport').value]=Object.fromEntries(inputs.map(el=>[el.dataset.forecastField,Number(el.value)]));
    $('forecast-apply').disabled=true;
    try{await chrome.storage.local.set({[controls.KEY]:draft});controls.set(draft);$('forecast-status').textContent='Saved';render();}
    catch{$('forecast-status').textContent='Couldn’t save';}finally{$('forecast-apply').disabled=false;}
  }
  const settingsTabs=['general','data','forecasts','portfolio','history'];
  function selectSettingsTab(tab,{focus=false,load=false}={}) {
    if(tab==='trading')tab='portfolio';settingsTab=settingsTabs.includes(tab)?tab:'general';
    for(const key of settingsTabs){
      const active=key===settingsTab,button=$('settings-tab-'+key);
      button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;
      $('settings-panel-'+key).hidden=!active;
    }
    $('settings').scrollTop=0;
    if(focus)$('settings-tab-'+settingsTab).focus();
    if(load){if(settingsTab==='history'){predictionReport();paperReport();}else if(settingsTab==='forecasts')renderForecastControls();}
  }
  $('settings').addEventListener('keydown',event=>{
    const tab=event.target.closest('[data-settings-tab]');if(!tab)return;
    const index=settingsTabs.indexOf(tab.dataset.settingsTab);
    const next=event.key==='Home'?0:event.key==='End'?settingsTabs.length-1:event.key==='ArrowRight'?(index+1)%settingsTabs.length:event.key==='ArrowLeft'?(index+settingsTabs.length-1)%settingsTabs.length:null;
    if(next===null)return;event.preventDefault();selectSettingsTab(settingsTabs[next],{focus:true,load:true});
    chrome.storage.local.set({matchdaySettingsTab:settingsTab}).catch(()=>{});
  });
  async function checkFeeds(force=false){
    $('test-feeds').disabled=true;$('feed-checks').textContent='Checking saved keys…';
    try{const data=await chrome.runtime.sendMessage({type:'matchday:feed-checks',force});
      $('feed-checks').innerHTML=(data?.results||[]).map(r=>`<p class="feed-${escape(r.state)}"><strong>${escape(r.label)}</strong><br>${escape(r.message)}</p>`).join('')||'Reload Matchday to enable feed checks.';
    }catch{$('feed-checks').textContent='Couldn’t check feeds. Try again.';}
    finally{$('test-feeds').disabled=false;}
  }
  async function connectPortfolio() {
    const file=$('portfolio-private-key').files[0],keyId=$('portfolio-key-id').value.trim();
    if(!file||!keyId){$('portfolio-status').textContent='Enter a key ID and choose its private-key file.';return;}
    if(file.size>32000){$('portfolio-status').textContent='Choose the private-key PEM file.';return;}
    $('portfolio-connect').disabled=true;$('portfolio-status').textContent='Checking read-only access…';
    try{const result=await chrome.runtime.sendMessage({type:'matchday:portfolio-connect',keyId,privateKeyPem:await file.text()});portfolioState(result?.status);if(result?.ok){$('portfolio-key-id').value='';$('portfolio-private-key').value='';await refresh(true);}}
    catch{$('portfolio-status').textContent='Couldn’t connect to Kalshi. Try again.';}
    finally{$('portfolio-connect').disabled=false;}
  }
  $('hidden-sports').innerHTML = categories.map(c=>`<label class="setting-row"><span>${c.label}</span><input type="checkbox" data-hide="${c.id}"></label>`).join('');

  function startTime(start) {
    const date = new Date(start), today = new Date(), tomorrow = new Date();
    tomorrow.setDate(today.getDate()+1);
    const day = date.toDateString() === today.toDateString() ? 'Today' : date.toDateString() === tomorrow.toDateString() ? 'Tomorrow' : date.toLocaleDateString([], {weekday:'short'});
    return `${day} · ${date.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}`;
  }
  const eventData=g=>eventViews.get(g.id)?.ok?eventViews.get(g.id):g.soccerEvents?.ok?g.soccerEvents:eventViews.get(g.id);
  const displayGame=g=>MatchdaySports.withAddedTime(g,eventData(g)?.announcedAdded);
  function gameRow(g) {
    g=displayGame(g);
    const saved = favorites.includes(g.id), upcoming = !g.live&&!g.paused,entered=tracking.entered.includes(g.id),exited=!entered&&tracking.exited.includes(g.id);
    const clock = upcoming ? `<time datetime="${escape(g.start)}">${escape(startTime(g.start))}</time>` : escape(g.stage);
    const remaining = remainingLabel(g);
    return `<article data-game-id="${escape(g.id)}" class="${saved ? 'favorite ' : ''}${entered?'entered ':exited?'exited ':''}${upcoming ? 'upcoming' : g.paused?'paused':''}"><div class="row-actions"><button class="star ${saved ? 'saved' : ''}" data-favorite="${escape(g.id)}" aria-pressed="${saved}" aria-label="${saved ? 'Unfavorite' : 'Favorite'} ${escape(g.title)}">${saved ? '★' : '☆'}</button><button class="entered-toggle" data-entered="${escape(g.id)}" aria-pressed="${entered}" aria-label="${entered?'Stop tracking':'Mark as entered'} ${escape(g.title)}" title="${entered?'Stop tracking':'Mark as entered'}">✓</button></div><div class="game-body"><div class="meta"><div class="meta-left"><span class="sport-${g.sport}">${escape(SPORTS.find(s=>s.id===g.sport).label)}</span>${entered?'<b class="entered-label">ENTERED</b>':exited?'<b class="exited-label" title="Previously held; no open position in the last complete portfolio check">EXITED</b>':''}</div><b class="live-label">${g.paused?escape(g.pauseLabel||'PAUSED'):upcoming ? (g.awaitingStart?'PREGAME':'UPCOMING') : 'LIVE'}</b></div><a href="${escape(g.url)}"><div class="match-heading"><h2>${matchTitle(g)}</h2>${upcoming ? '' : `<span class="score" title="${escape(g.scoreNote||g.scoreSource||'Kalshi')}">${escape(g.score)}${g.scoreSource==='ESPN'||g.scoreConflict?`<small class="score-source">${escape(g.scoreSource||'Kalshi')}</small>`:''}</span>`}</div></a><div class="clock"><span class="stage">${clock}</span>${cardLinks(g)}<span class="remaining">${remaining}</span></div>${g.delayed && g.live ? '<div class="delay">Score update delayed</div>' : ''}${soccerCaution(g)}${redCardRow(g)}${yellowCardRow(g)}${matchStatsRow(g)}${hockeyRow(g)}${paceRow(g)}${soccerTimeline(g)}</div></article>`;
  }
  function remainingLabel(g) {
    if(!g.live)return '';
    if(g.sport==='tennis')return '';
    const added=g.sport==='soccer'&&Number.isInteger(g.announcedAdded);
    if(added&&g.stoppage){
      return `<span class="late" title="The announced +${g.announcedAdded} minutes is a minimum; play may continue">+${g.announcedAdded}′ added</span>`;
    }
    if(g.stoppage)return '<span title="The feed has not supplied the announced minimum added time">Added time · unreported</span>';
    return Number.isFinite(g.remaining)?`<span class="${g.remaining<=300?'late':''}">~${Math.ceil(g.remaining/60)} min left${added?` · +${g.announcedAdded}′ added`:''}</span>`:'';
  }
  function matchStatsRow(g) {
    if(g.sport!=='soccer'||!g.live||typeof MatchdaySoccerEvents==='undefined')return '';
    const rows=MatchdaySoccerEvents.pickStats([g.soccerEvents,eventViews.get(g.id),g.soccerStats]);if(!['onTarget','shots','possession'].some(k=>rows[k]))return '';
    const order=/\s(?:at|@)\s/i.test(g.title)?['away','home']:['home','away'];
    const item=(key,label)=>{const row=rows[key];const values=order.map(side=>row?.[side]===null||row?.[side]===undefined?'—':`${row[side]}${key==='possession'?'%':''}`).join('–');const note=row?`${row.source} · ${new Date(row.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}${row.stale?' · older update':''} · in matchup order`:'Not reported';return `<span class="${row?.stale?'stats-stale':''}" title="${escape(note)}"><small>${label}</small><strong>${escape(values)}</strong></span>`;};
    return `<div class="match-stats" aria-label="Live team stats in matchup order">${item('onTarget','On target')}${item('shots','Total shots')}${item('possession','Possession')}</div>`;
  }
  function soccerCaution(g){
    const info=globalThis.MatchdaySoccerCaution?.summary(g);if(!info||(!info.saudi&&!info.high.length&&!info.open.length))return '';
    const teams=info.saudi?info.teams:info.high.length?info.high:info.open;
    const stats=teams.map(t=>{const label=t.scored>=2?'⚠ High scoring: ':t.allowed!==null&&t.scored+t.allowed>=3.5?'Goal-heavy: ':'';const opponent=t.scored>=2?t.opponent:null,matchup=opponent?` · vs ${opponent.name} #${opponent.rank}/${opponent.leagueSize}`:'';const details=`${t.scope}; ${t.played} ${t.includesLive?'league games; table checked '+new Date(t.at).toLocaleTimeString():'completed games; through '+t.through}. Season goals/game: ${t.scored.toFixed(2)} scored / ${t.allowed?.toFixed(2)??'—'} allowed. ${t.recentScored!==null?'Last 5: '+t.recentScored.toFixed(2)+' scored / '+t.recentAllowed.toFixed(2)+' allowed.':''}${opponent?'Opponent is in the bottom quarter of '+opponent.league+': #'+opponent.rank+' of '+opponent.leagueSize+'.':''}`;return `<span title="${escape(details)}">${escape(label+t.name)} · ${t.scored.toFixed(1)} scored / ${t.allowed?.toFixed(1)??'—'} allowed${escape(matchup)}</span>`;}).join('');
    return `<div class="soccer-caution">${info.saudi?'<strong>⚠ Saudi league · Keep stakes small</strong>':''}${stats||'<span>Scoring history unavailable</span>'}</div>`;
  }
  function rankBadge(rank,league,source='ESPN'){
    return rank&&Number.isInteger(rank.rank)&&rank.rank>0?`<small class="league-rank" title="${escape(rank.league||league||'League')}${rank.conference?' · '+escape(rank.conference.name)+' conference #'+escape(rank.conference.rank):''}${rank.division?' · '+escape(rank.division.name)+' division #'+escape(rank.division.rank):''} · ${escape(rank.points)} pts · ${escape(rank.played)} played · ${escape(rank.source||source)}">#${rank.rank}</small>`:'';
  }
  function matchTitle(g) {
    const parts=String(g.title).split(/(\s+(?:at|vs\.?|@)\s+)/i);
    if(g.sport==='soccer'&&globalThis.MatchdaySoccerCaution&&parts.length===3){parts[0]=MatchdaySoccerCaution.name(parts[0]);parts[2]=MatchdaySoccerCaution.name(parts[2]);}
    if(g.sport==='tennis'||g.homeIndex===null||parts.length!==3)return escape(g.title);
    const home=Number.isInteger(g.homeIndex)?g.homeIndex:/\s(?:at|@)\s/i.test(g.title)?1:0;
    const icon=name=>`<span class="home-team-icon" role="img" aria-label="Home team: ${escape(name)}" title="Home team"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2 7 8 2l6 5M4 6v8h3v-4h2v4h3V6"/></svg></span>`;
    const ranks=globalThis.MatchdayLeagueRanks?.usable(g.leagueRanks)?g.leagueRanks:null;
    return `<span class="team-name">${escape(parts[0])}${rankBadge(ranks?.teams[0],ranks?.league,ranks?.source)}${home===0?icon(parts[0]):''}</span>${escape(parts[1])}<span class="team-name">${escape(parts[2])}${rankBadge(ranks?.teams[1],ranks?.league,ranks?.source)}${home===1?icon(parts[2]):''}</span>`;
  }
  function yellowCardRow(g) {
    const data=eventData(g);if(g.sport!=='soccer'||!data?.ok)return '';
    const booked=globalThis.MatchdaySoccerEvents?.bookings(data)||{home:[],away:[]};
    return ['home','away'].map(side=>{
      const rows=booked[side],total=data.totals?.[side]?.yellow,reported=data.events.filter(e=>e.side===side&&e.kind==='yellow').length;
      if(!reported&&!(total>0))return '';
      const label=Number.isInteger(total)?`${total} YELLOW${total===1?'':'S'}`:`YELLOW CARD${reported===1?'':'S'}`;
      const players=rows.map(p=>`<span class="yellow-card-player${p.substituted?' substituted':''}"><span>${escape(p.player)}</span><time>${escape(p.times.join(', '))}</time>${p.substituted?`<span class="booked-sub" role="img" aria-label="Substituted off at ${escape(p.offAt)}" title="Substituted off at ${escape(p.offAt)}">⇄ ${escape(p.offAt)}</span>`:''}</span>`).join('');
      return `<div class="yellow-card-alert" role="note" title="${escape(data.source)}${data.stale?' · older update':''}"><div><i aria-hidden="true"></i><strong>${escape(data.teams?.[side]||side)}</strong><span>${label}${data.stale?' · older update':''}</span></div>${players?`<div class="yellow-players">${players}</div>`:''}</div>`;
    }).join('');
  }
  function soccerTimeline(g) {
    if(g.sport!=='soccer'||!g.live)return '';
    const data=eventData(g),order=/\s(?:at|@)\s/i.test(g.title)?['away','home']:['home','away'];
    const total=key=>order.map(side=>{
      const reported=data?.totals?.[side]?.[key];
      if(key!=='red')return reported??'—';
      const known=Math.max(g.redCards?.[side]?.length||0,(data?.events||[]).filter(e=>e.side===side&&e.kind==='red').length);
      return Number.isInteger(reported)&&reported>=0?Math.max(reported,known):known||'—';
    }).join('–');
    const labels={yellow:'Yellow card',red:'Red card',sub:'Substitution',corner:'Corner',goal:'Goal',penalty:'Penalty missed',var:'VAR',stoppage:'Stoppage'};
    const icons={yellow:'▮',red:'▮',sub:'⇄',corner:'⚑',goal:'●',penalty:'○',var:'▣',stoppage:'+'};
    const events=(data?.events||[]).map(e=>{
      const team=data.teams?.[e.side]||'',label=labels[e.kind]||'Event';
      const people=e.kind==='sub'&&(e.playerIn||e.playerOut)?`${e.playerIn?`<span class="sub-in">↑ ${escape(e.playerIn)}</span>`:''}${e.playerOut?`<span class="sub-out">↓ ${escape(e.playerOut)}</span>`:''}`:escape((e.players||[]).join(' · '));
      const description=e.kind==='sub'&&e.playerIn?(e.text?.match(/because of .+?(?:\.|$)/i)?.[0]||''):['yellow','red'].includes(e.kind)?'':e.text;
      return `<li class="event-${escape(e.kind)}" title="${escape(e.text)}"><time>${escape(e.minute)}</time><i aria-hidden="true">${icons[e.kind]||'·'}</i><div><strong>${escape(label)}${team?` <span>· ${escape(team)}</span>`:''}</strong>${people?`<p>${people}</p>`:''}${description?`<p class="event-description">${escape(description)}</p>`:''}</div></li>`;
    }).join('');
    const status=!data?eventFlights.has(g.id)?'Getting match events…':'Open for cards, corners and substitutions.':!data.ok?openEvents.has(g.id)?data.message||'Events unavailable for this match.':'Open for cards, corners and substitutions.':!events?data.coverage?'No reported events yet.':'Only reported cards and goals are available.':'';
    const stamp=data?.ok?`${escape(data.source)} · ${escape(new Date(data.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))}${data.partial?' · partial events':''}${data.stale||Date.now()-data.at>360000?' · older update':''}`:'';
    return `<details class="soccer-events" data-soccer-events="${escape(g.id)}"${openEvents.has(g.id)?' open':''}><summary><span>Match events</span><span class="event-counts" title="Totals in matchup order: ${escape(g.title)}"><span class="red-count" aria-label="Red cards: ${total('red')}" title="Red cards in matchup order">▮ ${total('red')}</span><span class="yellow-count" aria-label="Yellow cards: ${total('yellow')}" title="Yellow cards in matchup order">▮ ${total('yellow')}</span><span aria-label="Corners: ${total('corners')}" title="Corners in matchup order">⚑ ${total('corners')}</span></span></summary><div class="event-list">${status?`<p class="events-status" role="status">${escape(status)}</p>`:''}${events?`<ol aria-label="Match events, newest first">${events}</ol>`:''}${stamp?`<p class="events-source">${stamp}</p>`:''}</div></details>`;
  }
  async function loadEvents(id) {
    if(eventFlights.has(id)||Date.now()-(eventAttempts.get(id)??-Infinity)<25000||!games.some(g=>g.id===id&&g.live&&g.sport==='soccer'))return;
    eventFlights.add(id);eventAttempts.set(id,Date.now());
    try {
      const result=await chrome.runtime.sendMessage({type:'matchday:soccer-events',gameId:id});
      if(!result?.ok||!Array.isArray(result.events))throw new Error(result?.message||'Events unavailable for this match.');
      eventViews.set(id,result);
    }catch(e){const old=eventViews.get(id);eventViews.set(id,old?.ok?{...old,stale:true}:{ok:false,message:e.message||'Couldn’t load match events.'});}
    finally{eventFlights.delete(id);if(!busy&&(eventViews.has(id)||openEvents.has(id)))render();drainEventQueue();}
  }
  function onScreenEventIds() {
    if(busy||settingsOpen||comparison||document.hidden)return [];
    const root=$('games').getBoundingClientRect();
    return [...document.querySelectorAll('[data-soccer-events]')].filter(el=>{const rect=el.getBoundingClientRect();return !root.height||rect.bottom>=root.top-120&&rect.top<=root.bottom+120;}).map(el=>el.dataset.soccerEvents);
  }
  function drainEventQueue() {
    const visible=new Set(onScreenEventIds());
    for(const id of eventQueue){
      if(eventFlights.size>=2)break;
      eventQueue.delete(id);if(visible.has(id))loadEvents(id);
    }
  }
  function preloadEvents() {
    for(const id of onScreenEventIds())if(Date.now()-(eventAttempts.get(id)??-Infinity)>=25000&&!eventFlights.has(id))eventQueue.add(id);
    drainEventQueue();
  }
  $('games').addEventListener('scroll',()=>{
    clearTimeout(eventScrollTimer);eventScrollTimer=setTimeout(()=>{preloadEvents();saveCompanionView();},120);
    if(fifteenMode){const scrolled=$('games').scrollTop>8;if(fifteenWasScrolled&&!scrolled){fifteenForceOrder=true;scheduleRender();}fifteenWasScrolled=scrolled;}
  },{passive:true});
  $('games').addEventListener('pointerover',event=>{fifteenPointerCard=event.target.closest?.('[data-fifteen-card]')||null;});
  $('games').addEventListener('pointerout',event=>{fifteenPointerCard=event.relatedTarget?.closest?.('[data-fifteen-card]')||null;if(fifteenMode&&!fifteenPointerCard&&$('games').scrollTop<=8)scheduleRender();});
  $('games').addEventListener('focusout',()=>{if(fifteenMode&&$('games').scrollTop<=8)queueMicrotask(scheduleRender);});
  document.addEventListener('toggle',event=>{
    const node=event.target;if(!node.matches?.('[data-soccer-events]')||!node.isConnected)return;
    const id=node.dataset.soccerEvents;
    if(node.open){if(openEvents.has(id))return;openEvents.add(id);loadEvents(id);render();}
    else openEvents.delete(id);
  },true);
  function redCardRow(g) {
    if(g.sport!=='soccer')return '';
    const names=g.title.split(/\s+(?:at|vs\.?|@)\s+/i),homeFirst=!/\s(?:at|@)\s/i.test(g.title);
    return ['home','away'].map((side,index)=>{
      const cards=g.redCards?.[side]||[];if(!cards.length)return '';
      const team=names[homeFirst?index:1-index]||side;
      const details=cards.map(c=>[c.player,c.time,c.source].filter(Boolean).join(' · ')).join('; ');
      const times=cards.map(c=>c.time).filter(Boolean).join(', ');
      return `<div class="red-card-alert" role="note" aria-label="${escape(team)}: ${cards.length} red ${cards.length===1?'card':'cards'}${times?' at '+escape(times):''}" title="${escape(details)}. Reported dismissals; on-field player count unverified."><i aria-hidden="true"></i><strong>${escape(team)}</strong><span>${cards.length>1?cards.length+' ':''}RED ${cards.length===1?'CARD':'CARDS'}${times?' · '+escape(times):''}</span></div>`;
    }).join('');
  }
  function cardLinks(g) {
    const options=MatchdayStreams.alternatives(g),automatic=MatchdayStreams.link(g),choice=selectedStreams.get(g.id),watch=[...options.matched,...options.directories].find(item=>item.label===choice)||automatic;
    const sourceLinks=(entries,matched)=>entries.map(item=>`<a href="${escape(item.url)}" data-stream-game="${escape(g.id)}" data-stream-provider="${escape(item.label)}" target="_blank" rel="noopener noreferrer" title="${escape(item.title)}" class="${item.url===watch.url?'current-provider':''}"><span>${escape(item.label)}</span><small>${matched?'Match link':'Schedule'} ↗</small></a>`).join('');
    return `<div class="card-links">${compareButton(g)}<div class="stream-picker"><a class="watch-link" href="${escape(watch.url)}" target="_blank" rel="noopener noreferrer" title="${escape(watch.title)}" aria-label="${escape(watch.label)} for ${escape(g.title)}"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="m4 2 6 4-6 4Z"/></svg>${escape(watch.label)}</a><details class="stream-options${streamsAbove.has(g.id)?' above':''}" data-stream-options="${escape(g.id)}"${openStreams.has(g.id)?' open':''}><summary title="Choose another stream provider" aria-label="Choose another stream provider for ${escape(g.title)}"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="m3 4 3 3 3-3"/></svg></summary><div class="stream-menu">${choice?`<button class="stream-auto" data-stream-auto="${escape(g.id)}">Use automatic choice</button>`:''}${options.matched.length?`<div class="stream-menu-heading">Match links</div>${sourceLinks(options.matched,true)}`:''}<div class="stream-menu-heading">Browse schedules</div>${sourceLinks(options.directories,false)}</div></details></div></div>`;
  }
  function closeStreams() {
    for(const node of document.querySelectorAll('[data-stream-options][open]'))node.open=false;
    openStreams.clear();
  }
  document.addEventListener('toggle',event=>{
    const node=event.target;if(!node.matches?.('[data-stream-options]')||!node.isConnected)return;
    const id=node.dataset.streamOptions;
    if(node.open){
      for(const other of document.querySelectorAll('[data-stream-options][open]'))if(other!==node)other.open=false;
      openStreams.clear();openStreams.add(id);
      const bounds=$('games').getBoundingClientRect(),rect=node.getBoundingClientRect(),above=bounds.bottom-rect.bottom<250&&rect.top-bounds.top>250;
      node.classList.toggle('above',above);if(above)streamsAbove.add(id);else streamsAbove.delete(id);
    }else openStreams.delete(id);
  },true);
  document.addEventListener('click',event=>{if(!event.target.closest('.stream-picker'))closeStreams();});
  function compareButton(g) {
    return `<button class="compare-button" data-compare="${escape(g.id)}" aria-label="Compare ${g.sport==='tennis'?'players':'teams'} in ${escape(g.title)}" title="Compare ${g.sport==='tennis'?'players':'teams'}">Compare</button>`;
  }
  function paceRow(g) {
    if (!g.live&&!g.paused) return '';
    if (g.sport === 'tennis') return winRow(g);
    const p = scoringPace({...g,soccerLiveData:[g.soccerEvents,eventViews.get(g.id),g.soccerStats]});
    if(g.scoreConflict)return `<div class="score-conflict" title="${escape(g.scoreNote)}">${g.backupScore?'ESPN '+escape(g.backupScore):'Check score'} · estimates paused</div>`;
    if (!p) return `<div class="pace-unavailable">${g.sport==='soccer'&&g.extended?'Extra time · outside 90-min total':'Pace unavailable'}</div>`;
    const {label:metric,value:rate}=paceDisplay(g.sport,p);
    const adjustment=p.redCardAdjustment;
    const note=p.hockeyEstimate?`Hockey scenario using ${p.hockeyEstimate.used.join(', ')}. Shot-volume effects are bounded; current strength affects only the next ${p.hockeyEstimate.stateWindowSeconds} game-clock seconds. Uncalibrated model; not shot-quality xG or trade odds.`:p.soccerEstimate?`Estimated regulation result from ${p.soccerEstimate.historical?'season scoring rates':'neutral team priors'}, live score/clock${adjustment?', red card':''}${p.soccerEstimate.used.length?', '+p.soccerEstimate.used.join(', '):''}. Bounded, unvalidated assumptions; not calibrated trade odds.${p.soccerEstimate.assumedAdded?' Assumes 5 minutes of second-half added time until an allowance is reported; the countdown does not use this assumption.':''}${p.soccerEstimate.rolling?' Announced or assumed allowance has elapsed; forecasts a rolling one-minute tail while play remains live.':p.soccerEstimate.minimumEnd?' To the announced minimum only; more time may be played.':''}`:adjustment?(adjustment.unavailable||`Rough red-card scenario using ${adjustment.basis}. Remaining expected goals: home ${adjustment.homeRemaining.toFixed(2)}, away ${adjustment.awayRemaining.toFixed(2)}. Unvalidated model; not a win probability.`):p.historical?`Season scoring rates + live pace · ${(p.historySources||[]).join(', ')}. Unvalidated estimate; injury and lineup effects are not quantified.`:p.stoppage?'Pace continues through added time. A reported minimum is not a final-whistle prediction.':'Whole-game scoring pace projection';
    const projected=Number.isFinite(p.projected)?'~'+p.projected.toFixed(1):'—';
    return `<div class="pace-strip" aria-label="Scoring pace estimate"><span title="Combined scoring by both teams so far."><small>Total ${p.unit}</small><strong>${p.total}</strong></span><span title="${g.sport==='soccer'||g.sport==='hockey'?'Elapsed game minutes divided by goals. A lower number means faster scoring; zero goals shows a dash.':'Points scored per elapsed game-clock minute.'}"><small>${metric}</small><strong>${rate}</strong></span><span class="projection ${adjustment?'card-adjusted':''}" title="${escape(note)}"><small>${p.stoppage?(p.minimumEnd?'Min. total':'Est. total'):adjustment?'Adj. total':p.hockeyEstimate||p.soccerEstimate?.used.length?'Stats + pace':p.historical?'Stats + pace':'Projected total'}</small><strong>${projected}</strong>${p.range?`<small class="projection-range" title="Central 80% remaining-goals Poisson model range. Uncalibrated; does not include model, feed or added-time uncertainty. Not trade odds.">Range ${p.range.lower}–${p.range.upper}</small>`:''}</span></div>${soccerResultRow(g,p.soccerEstimate,note)}`;
  }
  function soccerResultRow(g,e,note) {
    if(!e)return '';
    const parts=g.title.split(/\s+(?:at|vs\.?|@)\s+/i),awayFirst=/\s(?:at|@)\s/i.test(g.title),order=awayFirst?['away','draw','home']:['home','draw','away'];
    const names={home:parts[awayFirst?1:0]||'Home',draw:'Draw',away:parts[awayFirst?0:1]||'Away'},percent=order.map(k=>Math.max(1,Math.min(98,Math.round(e.probabilities[k]*100))));
    const largest=percent.indexOf(Math.max(...percent));percent[largest]+=100-percent.reduce((a,b)=>a+b,0);
    const teamSides=order.filter(side=>side!=='draw');
    const squad=teamSides.some(side=>e.personnel[side])?`<div class="squad-summary">${teamSides.map(side=>{
      const detail=e.personnel[side],count=detail?.regulars,off=detail?.scorersOff||[],top=detail?.topScorersOff||[],rosterNote=Number.isInteger(count)?`${names[side]}: ${count} of today's starters are among the team's eleven most-used starters in the available competition history${Number.isInteger(detail.regularsSample)?` (up to ${detail.regularsSample} appearances per player)`:''}${detail.regularsLimited?'. Limited history; no numerical lineup adjustment from this short sample.':''}`:`${names[side]}: ${g.soccerPage?.lineups?.[side]?.starters?.length&&Number.isFinite(g.soccerPage.lineupsAt)&&Date.now()-g.soccerPage.lineupsAt>=0&&Date.now()-g.soccerPage.lineupsAt<=6*3600000?'Confirmed lineup in Compare; season starter comparison unavailable':detail?.regularsUnavailable||'Confirmed lineup or season starter comparison unavailable'}`,players=[...new Set([...off,...top.map(p=>p.name)])];
      return `<div class="squad-side"><span class="xi-count" title="${escape(rosterNote)}" aria-label="${escape(rosterNote)}">XI ${Number.isInteger(count)?count+'/11':'—'}</span>${players.map(name=>{
        const leader=top.find(p=>p.name===name),scored=off.includes(name),note=`${names[side]}: ${name} substituted off. ${leader?`Season top scorer #${leader.rank}: ${leader.goals} goals in ${leader.appearances} appearances. `:''}${scored?'Scored in this match.':'Has not scored in this match.'}`;
        return `<span class="scorer-off${leader?' top-scorer-off':''}" tabindex="0" title="${escape(note)}" aria-label="${escape(note)}">⇄ ${leader?'TOP ':''}${escape(name)}</span>`;
      }).join('')}</div>`;
    }).join('')}</div>`:'';
    return `<div class="soccer-result" title="${escape(note)}" aria-label="Estimated regulation result"><div class="result-sides">${order.map((side,i)=>`<span class="result-${side}${i===largest?' likely':''}" aria-label="${escape(names[side])} estimated ${percent[i]} percent"><small>${escape(names[side])}</small><strong>~${percent[i]}%</strong></span>`).join('')}</div><div class="result-bar" role="img" aria-label="${escape(order.map((s,i)=>names[s]+': approximately '+percent[i]+'%').join(', '))}">${order.map((s,i)=>`<span class="result-${s}" style="width:${percent[i]}%"></span>`).join('')}</div>${squad}</div>`;
  }
  function winRow(g) {
    const e=g.winEstimate;
    const fresh=!error&&!g.delayed&&e&&Number.isFinite(e.at)&&Date.now()-e.at<65000&&Number.isFinite(e.probability);
    const labels=e?.names||g.title.split(/\s+vs\.?\s+/i);
    const first=labels[0]||'First player',second=labels[1]||'Second player';
    const percent=fresh?Math.max(1,Math.min(99,Math.round(e.probability*20)*5)):null;
    const unavailable=error?'Waiting for fresh scores':e?.unavailable||(e?'Waiting for score refresh':'Waiting for a complete score');
    if(!fresh) return `<div class="tennis-model"><div class="pace-unavailable">${escape(unavailable)}</div></div>`;
    const status=e.paused?'Paused · last score':e.transition?'Updating score':e.staleScore?'Last score':'Est. win';
    const note=`${e.paused?'Provider reports a paused match; conditional on the displayed score. ':e.transition?'Retained last valid estimate during a score transition. ':e.staleScore?'No score change for at least three minutes; conditional on the last score. ':''}${e.serverUnknown?'Server unreported; averages both service possibilities. ':''}${first}: approximately ${percent}%; ${second}: approximately ${100-percent}%. ${e.historical?'Live score/available serve stats + '+e.historyBasis:e.sample===0?'Live score only; serve statistics unreported':e.limited?'Live score + limited serve statistics':'Live serve and score only'}. Unvalidated estimate; injury effects are not quantified.`;
    return `<div class="tennis-model${e.paused||e.staleScore||e.transition?' last-score':''}" title="${escape(note)}"><div class="win-sides"><strong aria-label="${escape(first)} estimated win ${percent}%">~${percent}%</strong><span>${status}</span><strong aria-label="${escape(second)} estimated win ${100-percent}%">~${100-percent}%</strong></div><div class="win-bar" role="img" aria-label="${escape(note)}"><span style="width:${percent}%"></span></div></div>`;
  }


  const shortDate=value=>{if(!value)return 'Unknown';const d=new Date(value);return Number.isFinite(d.getTime())?d.toLocaleDateString([],{month:'short',day:'numeric',...(/^\d{4}-\d{2}-\d{2}$/.test(String(value))?{timeZone:'UTC'}:{})}):'Unknown';};
  const decimal=value=>Number.isFinite(value)?value.toFixed(1):'—';
  function comparisonInfo(data){
    const start=Date.parse(data.start),info=[data.league,data.matchStage,Number.isFinite(start)?new Date(start).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):null].filter(Boolean);
    return info.length?`<p class="context-scope">${escape(info.join(' · '))}</p>`:'';
  }
  function hockeyRow(g){
    const d=g.hockeyLive;if(g.sport!=='hockey'||!d?.ok)return '';
    const order=g.homeIndex===1?['away','home']:['home','away'],shots=order.map(s=>d.shots?.[s]),state=globalThis.MatchdayHockeyModel?.state(g,d),markers=[];
    if(state){for(const side of order)if(!state[side+'Goalie'])markers.push(`Empty net · ${side==='home'?'Home':'Away'}`);
      const pp=MatchdayHockeyModel.advantage(state);if(pp)markers.push(`PP · ${pp==='home'?'Home':'Away'}`);}
    if(!shots.some(Number.isInteger)&&!markers.length)return '';
    return `<div class="hockey-stats" title="${escape(d.source||'Hockey')} stats in matchup order${Date.now()-d.at>65000?' · older snapshot':''}${d.stateSource?' · '+escape(d.stateSource):''}">${shots.some(Number.isInteger)?`<span>Shots on goal <strong>${shots.map(n=>Number.isInteger(n)?n:'—').join('–')}</strong></span>`:''}${markers.map(m=>`<b>${escape(m)}</b>`).join('')}</div>`;
  }
  function comparisonMarkup(data) {
    if(!data?.ok&&!data?.teams?.length)return `<p class="comparison-note" role="status">${escape(data?.message||'Comparison unavailable. Try again later.')}</p>`;
    data={...data,teams:(data.teams||[]).map(t=>({...t,recent:Array.isArray(t.recent)?t.recent:[],interruptions:Array.isArray(t.interruptions)?t.interruptions:[]}))};
    if(data.kind==='tennis')return tennisComparison(data);
    const teams=Array.isArray(data.teams)?data.teams:[];
    return `${data.notice?`<p class="comparison-note">${escape(data.notice)}</p>`:''}${comparisonInfo(data)}<div class="team-columns">${teams.map(t=>`<section class="team-context"><h3>${escape(t.name)}${rankBadge(t.leagueRank,t.leagueRankLabel,t.leagueRankSource)}</h3><p class="context-scope">${escape(t.scope||'Available data')}${Number.isInteger(t.played)&&t.played>0?' · '+t.played+' played':''}</p>${t.record?`<strong class="context-record">${escape(t.record)}</strong><small>${escape(t.recordLabel)}</small>`:''}${Number.isFinite(t.averageFor)||Number.isFinite(t.averageAgainst)?`<dl><div><dt>Scored / game</dt><dd>${decimal(t.averageFor)}</dd></div><div><dt>Allowed / game</dt><dd>${decimal(t.averageAgainst)}</dd></div></dl>`:''}${soccerContext(t)}${t.recent.length?`<h4>Last ${t.recent.length}</h4><ol class="recent-results">${t.recent.map(g=>`<li><span class="result-${escape(g.result||(g.for>g.against?'W':g.for<g.against?'L':'D'))}">${escape(g.result||(g.for>g.against?'W':g.for<g.against?'L':'D'))}</span><strong>${g.for}–${g.against}</strong><span title="${escape(g.opponent)}">${escape(g.opponent)}</span><time>${shortDate(g.date)}</time></li>`).join('')}</ol>`:''}${t.through?`<p class="context-through">Through ${shortDate(t.through)}</p>`:''}${data.sport==='basketball'?`<div data-nba-availability="${teams.indexOf(t)}">${nbaAvailabilityMarkup(t.availability)}</div>`:''}${Array.isArray(t.injuries)?`<details class="injuries"><summary>Reported injuries (${t.injuries.length})</summary>${t.injuries.length?t.injuries.map(p=>`<p><strong>${escape(p.name)}</strong><span>${escape(p.status)}${p.description?' · '+escape(p.description):''}</span></p>`).join(''):'<p>No players listed in this report. Availability is unconfirmed.</p>'}</details>`:''}</section>`).join('')}</div>${matchContextEvents(data.matchEvents)}${data.sport==='basketball'?'':`<p class="comparison-note injury-notice">${escape(data.injuryNotice||'Injury reports unavailable')}</p>`}<div class="context-sources">${(data.sources||[]).map(s=>`<div><a href="${escape(s.url)}" target="_blank" rel="noopener">${escape(s.name)} ↗</a><span class="${s.stale?'source-stale':''}">${s.stale?'Older / cached data':s.backup?'Backup feed':s.cached?'Cached':'Loaded'} · ${shortDate(s.fetchedAt)}${s.updated?' · File updated '+shortDate(s.updated):''}</span></div>`).join('')}</div>`;
  }
  function nbaAvailabilityMarkup(a){
    if(!a)return '<p class="context-scope">Availability unavailable</p>';
    const stamp=new Date(a.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}),label=a.stale?' · older report':'';
    return `<details class="injuries nba-availability" open><summary>Availability · ${escape(stamp)}${label}</summary>${a.reported?a.players.length?a.players.map(p=>`<p title="${escape([p.note,p.noteAt?'Note '+new Date(p.noteAt).toLocaleString():null,p.conflict?'Provider status conflict':null].filter(Boolean).join(' · '))}"><strong>${escape(p.name)} <b class="availability-status ${p.status==='Out'?'is-out':['Available','Probable'].includes(p.status)?'is-available':'is-uncertain'}">${escape(p.status)}</b></strong>${p.description?`<span>${escape(p.description)}</span>`:''}</p>`).join(''):'<p>No players listed</p>':'<p>No report available</p>'}<small>ESPN${a.stale?' · cached':''}</small></details>`;
  }
  function refreshNBAComparison(){
    if(!comparison)return;const g=games.find(g=>g.id===comparison.id);if(g?.sport!=='basketball')return;
    const m={title:g.title,type:'basketball_game',start_date:g.start,details:{league:g.league}},fragment=globalThis.MatchdayNBAAvailability?.comparison(m,g.nbaAvailability);
    for(const node of document.querySelectorAll('[data-nba-availability]')){
      const a=fragment?.teams[Number(node.dataset.nbaAvailability)]?.availability,signature=JSON.stringify(a??null);if(node.dataset.signature===signature)continue;
      const open=node.querySelector('details')?.open;node.innerHTML=nbaAvailabilityMarkup(a);if(open!==undefined&&node.querySelector('details'))node.querySelector('details').open=open;node.dataset.signature=signature;
    }
  }
  function matchContextEvents(events) {
    return events?.length?`<details class="context-events"><summary>Match events (${events.length})</summary><ol>${events.map(e=>`<li><time>${escape(e.time)}</time> ${escape(e.text)}</li>`).join('')}</ol></details>`:'';
  }
  function soccerContext(t){
    if(!t.lineup&&!t.matchStats?.length&&!t.players?.length)return '';
    return `${t.matchStats?.length?`${t.statsLabel?`<h4>${escape(t.statsLabel)}</h4>`:''}<dl>${t.matchStats.map(s=>`<div><dt>${escape(s.name.replace('expected_goals','Expected goals'))}</dt><dd>${escape(s.value)}</dd></div>`).join('')}</dl>`:''}${t.lineup?`<details><summary>Lineup${t.lineup.formation?' · '+escape(t.lineup.formation):''}</summary>${t.lineup.starters.map(p=>`<p>${escape(p.name)} <small>${escape(p.position)}</small></p>`).join('')}</details>`:''}${t.players?.length?`<details><summary>Player match stats</summary>${t.players.map(p=>`<p><strong>${escape(p.name)}</strong><br><small>${p.minutes??'—'} min · ${p.goals??'—'} goals · ${p.assists??'—'} assists${p.rating?' · rating '+escape(p.rating):''}</small>${p.details?.length?`<small>${p.details.map(d=>escape(d.name)+': '+escape(d.value)).join(' · ')}</small>`:''}</p>`).join('')}</details>`:''}`;
  }
  function tennisLive(data,i){
    const p=data.live?.players?.[i];if(!p)return `<div data-tennis-live="${i}"></div>`;
    const pct=v=>Number.isFinite(v)?Math.round(v*100)+'%':'—';
    const trend=data.estimate?.trend,change=trend?(i===0?trend.change:-trend.change)*100:null;
    return `<div data-tennis-live="${i}"><h4>This match · ${escape(new Date(data.live.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))}${error||Date.now()-data.live.at>65000?' · older snapshot':''}</h4><dl><div><dt>Service points won</dt><dd>${pct(p.service)}</dd></div><div><dt>Return points won</dt><dd>${pct(p.return)}</dd></div><div><dt>Break points</dt><dd>${p.breaks??'—'} / ${p.breakChances??'—'}</dd></div><div><dt>Aces / double faults</dt><dd>${p.aces??'—'} / ${p.doubleFaults??'—'}</dd></div><div><dt>Last 10 points</dt><dd>${p.last10??'—'}</dd></div>${change!==null?`<div><dt>Estimate · ${trend.minutes} min</dt><dd>${change>=0?'+':''}${Math.round(change)} pp</dd></div>`:''}</dl></div>`;
  }
  function tennisComparison(data){
    return `<p class="comparison-note">${escape(data.notice)}</p>${comparisonInfo(data)}<div class="team-columns tennis-comparison">${data.teams.map((t,i)=>`<section class="team-context"><h3>${escape(t.name)}</h3><p class="context-scope">Rank ${t.rank?'#'+escape(t.rank):'unavailable'}</p>${t.record?`<strong class="context-record">${escape(t.record)}</strong><small>${escape(t.scope)} · W–L</small>`:''}<dl>${t.surfaceRecord?`<div><dt>${escape(t.surface||'Surface')} W–L</dt><dd>${escape(t.surfaceRecord)}</dd></div>`:''}${data.headToHead?.played?`<div title="${escape(data.headToHead.scope)}"><dt>H2H this season</dt><dd>${data.headToHead.wins[i]}–${data.headToHead.wins[1-i]}</dd></div>`:''}</dl>${soccerContext(t)}${tennisLive(data,i)}${t.recent.length?`<h4>Last ${t.recent.length}</h4><ol class="recent-results">${t.recent.map(g=>`<li><span class="result-${escape(g.result)}">${escape(g.result)}</span><strong>${escape(g.score)}</strong><span title="${escape(g.tournament)}">${escape(g.opponent)}</span><time>${shortDate(g.date)}</time></li>`).join('')}</ol>`:''}${t.through?`<p class="context-through">Through ${shortDate(t.through)}</p>`:''}${t.interruptions.length?`<h4>Reported interruptions</h4>`:''}${t.interruptions.length?t.interruptions.map(v=>`<p class="interruption"><time>${escape(v.date)}</time> · ${escape(v.reason)}<span>${escape(v.tournament)}</span></p>`).join(''):''}</section>`).join('')}</div><p class="comparison-note injury-notice">${escape(data.injuryNotice)}</p><div class="context-sources">${data.sources.map(s=>`<div><a href="${escape(s.url)}" target="_blank" rel="noopener">${escape(s.name)} ↗</a><span class="${s.stale?'source-stale':''}">${s.stale?'Older / cached data':s.cached?'Cached':'Loaded'} · ${shortDate(s.fetchedAt)}</span></div>`).join('')}</div>`;
  }
  async function openComparison(id) {
    const game=games.find(g=>g.id===id);if(!game)return;
    comparison={id,title:game.title};$('comparison').setAttribute('aria-label',game.sport==='tennis'?'Player comparison':'Team comparison');const request=++comparisonRequest;
    const milestone={title:game.title,start_date:game.start,details:{league:game.league}};
    const compose=data=>globalThis.MatchdayComparison?MatchdayComparison.compose(milestone,games.find(g=>g.id===id)||game,data):data;
    $('comparison-content').innerHTML=`<h2 class="comparison-title">${escape(game.title)}</h2><p class="comparison-note" role="status">Getting player or team history…</p>${globalThis.MatchdayComparison?comparisonMarkup(compose(null)):''}`;
    render();$('comparison').scrollTop=0;$('compare-back').focus();
    let data;try{data=await chrome.runtime.sendMessage({type:'matchday:compare',gameId:id});}catch{data={ok:false,message:'Couldn’t load the free feeds. Try again later.'};}
    if(request!==comparisonRequest||comparison?.id!==id)return;
    comparison.data=data;comparison.signature=undefined;
    $('comparison-content').innerHTML=`<h2 class="comparison-title">${escape(game.title)}</h2>${comparisonMarkup(compose(data))}`;
    refreshSoccerComparison();
  }
  function refreshSoccerComparison(){
    if(!comparison||comparison.data===undefined||!globalThis.MatchdayComparison)return;const g=games.find(g=>g.id===comparison.id);if(g?.sport!=='soccer')return;
    const signature=JSON.stringify([g.stage,g.homeScore,g.awayScore,g.soccerStats,g.soccerEvents,g.soccerPage,g.leagueRanks]);if(comparison.signature===signature)return;comparison.signature=signature;
    const content=$('comparison-content'),pane=$('comparison'),scroll=pane.scrollTop,focus=document.activeElement,teams=[...content.querySelectorAll('.team-context')],key=e=>teams.indexOf(e.closest('.team-context'))+':'+e.querySelector('summary')?.textContent,opened=new Set([...content.querySelectorAll('details[open]')].map(key));
    const m={title:g.title,start_date:g.start,details:{league:g.league}},next=content.cloneNode(false);next.innerHTML=`<h2 class="comparison-title">${escape(g.title)}</h2>${comparisonMarkup(MatchdayComparison.compose(m,g,comparison.data))}`;
    const freshTeams=[...next.querySelectorAll('.team-context')];for(const d of next.querySelectorAll('details'))d.open=opened.has(freshTeams.indexOf(d.closest('.team-context'))+':'+d.querySelector('summary')?.textContent);
    patch(content,next);if(focus?.isConnected&&document.activeElement!==focus)focus.focus({preventScroll:true});pane.scrollTop=scroll;
  }
  function closeComparison() {
    const id=comparison?.id;comparison=null;comparisonRequest++;render();
    [...document.querySelectorAll('[data-compare]')].find(b=>b.dataset.compare===id)?.focus({preventScroll:true});
  }

  function group(label, list, ariaLabel = label) {
    return list.length ? `<section class="game-group" aria-label="${ariaLabel}">${label ? `<h2 class="group-title">${label}</h2>` : ''}${list.map(gameRow).join('')}</section>` : '';
  }
  function render() {
    refreshSoccerComparison();
    renderRequest=null;
    const focused = document.activeElement;
    const focus = {id:focused?.id,favorite:focused?.dataset.favorite,entered:focused?.dataset.entered,sport:focused?.dataset.sport,view:focused?.dataset.view,fifteen:focused?.dataset.fifteenMarket,events:focused?.closest('[data-soccer-events]')?.dataset.soccerEvents,stream:focused?.closest('[data-stream-options]')?.dataset.streamOptions};
    const eventScroll=new Map([...document.querySelectorAll('[data-soccer-events]')].map(el=>[el.dataset.soccerEvents,el.querySelector('.event-list').scrollTop]));
    const streamScroll=new Map([...document.querySelectorAll('[data-stream-options]')].map(el=>[el.dataset.streamOptions,el.querySelector('.stream-menu').scrollTop]));
    let scrollTop = $('games').scrollTop;
    const enabled = SPORTS.filter(s=>!preferences.hiddenSports.includes(s.id));
    if(sport !== 'all' && !enabled.some(s=>s.id===sport)) sport = 'all';
    $('settings-toggle').setAttribute('aria-expanded',String(settingsOpen));
    refreshNBAComparison();
    $('settings').hidden = !settingsOpen;
    $('comparison').hidden = settingsOpen||!comparison;
    $('game-controls').hidden = settingsOpen||Boolean(comparison);
    $('games').hidden = settingsOpen||Boolean(comparison);
    document.querySelector('footer').hidden = settingsOpen||Boolean(comparison);
    for(const input of document.querySelectorAll('[data-hide]')) input.checked = preferences.hiddenSports.includes(input.dataset.hide);
    $('show-upcoming').checked = preferences.showUpcoming;
    $('live-backup').checked = preferences.liveBackup;
    $('market-mode').value=preferences.marketMode;
    paint('sports', [{id:'all',label:'All'}, ...enabled,{id:'fifteen',label:'15m'}].map(s=>`<button ${s.id==='fifteen'?'data-view="fifteen"':`data-sport="${s.id}"`} aria-pressed="${s.id==='fifteen'?fifteenMode:!fifteenMode&&sport===s.id}">${s.label.replace('NCAA Football','NCAA FB')}</button>`).join(''));
    updateFifteenBadge();
    paint('views', [['games','All'],['favorites','Favorites'],['entered','Entered'],['combos','Combos']].map(([id,label])=>`<button data-view="${id}" aria-pressed="${view===id}">${label}</button>`).join(''));
    $('sports').hidden=false;document.querySelector('.toolbar').hidden=false;$('sort').closest('label').hidden=fifteenMode;
    $('fifteen-reorder').hidden=!fifteenMode;
    $('fifteen-search-row').hidden=!fifteenMode;
    if(fifteenMode){
      fifteenPaintAt=Date.now();
      paintFifteen(MatchdayFifteenView.markup(prepareFifteen(),Date.now(),fifteenBusy,fifteenError,{...fifteenMeta,view,favorites,assetFavorites:fifteenFavorites,query:$('fifteen-search').value,chartViews:fifteenChartViews}));
      $('updated').title=fifteenError||(fifteenData?.streaming?'Kalshi WebSocket quotes · live crypto averages · cached commodity feed':'');
      $('updated').textContent=fifteenError?(/save favorites/.test(fifteenError)?'Favorites not saved':/rate-limited/.test(fifteenError)?'Price feed limited':/scan limit/.test(fifteenError)?'Price scan paused':'Prices delayed'):fifteenData?.checkedAt?`Checked ${new Date(fifteenData.checkedAt).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'})}`:'';
      $('refresh').disabled=fifteenBusy;$('refresh').textContent='Refresh';
      if(focus.id)$(focus.id)?.focus({preventScroll:true});
      if(focus.fifteen)([...document.querySelectorAll('[data-fifteen-market]')].find(a=>a.dataset.fifteenMarket===focus.fifteen)||document.querySelector('[data-view="fifteen"]'))?.focus({preventScroll:true});
      if(focus.view)document.querySelector(`[data-view="${focus.view}"]`)?.focus({preventScroll:true});
      restoreCompanionScroll();return;
    }
    fifteenReadingOrder=null;fifteenOrderScope='';fifteenWasScrolled=false;
    const candidates = games.filter(g=>!preferences.hiddenSports.includes(g.sport) && (sport==='all'||g.sport===sport) && (view==='combos'?g.comboEligible===true:tracking.entered.includes(g.id)||tracking.exited.includes(g.id)||MatchdayMarkets.include(g,preferences)) && (g.live || g.paused || ((preferences.showUpcoming||tracking.entered.includes(g.id)) && (g.future===true||Date.parse(g.start)>Date.now()))));
    const sorted = sortGames(candidates.map(displayGame),favorites,$('sort').value==='ending');
    const upcoming = sorted.filter(g=>!g.live&&!g.paused).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)||a.title.localeCompare(b.title));
    const watched=[...sorted.filter(g=>(g.live||g.paused)&&tracking.entered.includes(g.id)),...upcoming.filter(g=>tracking.entered.includes(g.id))];
    const watchedActive=watched.filter(g=>(g.live||g.paused)&&(g.sport==='nfl'||!g.paused&&!g.delayed));
    const firstEntered=new Set(watchedActive.map(g=>g.id));
    const delayed=sorted.filter(g=>g.live&&g.delayed&&!firstEntered.has(g.id));
    const paused=sorted.filter(g=>g.paused&&!firstEntered.has(g.id));
    const pinned = sorted.filter(g=>g.live&&!g.delayed&&favorites.includes(g.id)&&!tracking.entered.includes(g.id)&&!tracking.exited.includes(g.id));
    const live = sorted.filter(g=>g.live&&!g.delayed&&!favorites.includes(g.id)&&!tracking.entered.includes(g.id)&&!tracking.exited.includes(g.id));
    const exited=sorted.filter(g=>g.live&&!g.delayed&&tracking.exited.includes(g.id)&&!tracking.entered.includes(g.id));
    const favoriteOrder=[...sorted.filter(g=>g.live&&!g.delayed&&!tracking.exited.includes(g.id)),...exited,...sorted.filter(g=>g.live&&g.delayed),...sorted.filter(g=>g.paused),...upcoming].filter(g=>favorites.includes(g.id));
    const list = view==='favorites' ? group('',favoriteOrder,'Favorite games') : view==='entered'?group('',watched,'Entered games'):group('',watchedActive,'Entered games')+group('',pinned,'Favorite games') + group('',live,'Live games') + group('',exited,'Exited games') + group('',delayed,'Delayed live games') + group('',paused,'Paused games') + group('Up next',upcoming,'Upcoming games');
    const empty = busy&&!fetchedAt ? 'Getting games…' : view==='favorites' ? 'Star games to keep them here.' : view==='entered'?'Use the checkmark to track a game you entered.':view==='combos'?'No Combo Builder games in this view.':preferences.marketMode==='expanded'?'No games with extra markets in this view.':preferences.marketMode==='combos'?'No Combo Builder games in this view.':'No games in this view.';
    scrollTop=paintSports((error ? `<p class="error" role="status" title="${escape(errorDetail)}">${escape(error)}</p>` : '') + (list || `<p class="empty">${empty}</p>`));
    $('updated').title='';$('updated').textContent = fetchedAt ? `Checked ${new Date(fetchedAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'})}` : '';
    $('updated').title='Last successful score-feed check. The source can lag the game.';
    refreshState();
    $('games').scrollTop = scrollTop;
    for(const el of document.querySelectorAll('[data-soccer-events]'))el.querySelector('.event-list').scrollTop=eventScroll.get(el.dataset.soccerEvents)||0;
    for(const el of document.querySelectorAll('[data-stream-options]'))el.querySelector('.stream-menu').scrollTop=streamScroll.get(el.dataset.streamOptions)||0;
    if(focus.stream)[...document.querySelectorAll('[data-stream-options]')].find(el=>el.dataset.streamOptions===focus.stream)?.querySelector('summary').focus({preventScroll:true});
    if(focus.events)[...document.querySelectorAll('[data-soccer-events]')].find(el=>el.dataset.soccerEvents===focus.events)?.querySelector('summary').focus({preventScroll:true});
    if(focus.entered) [...document.querySelectorAll('[data-entered]')].find(el=>el.dataset.entered===focus.entered)?.focus({preventScroll:true});
    else if(focus.favorite) document.querySelector(`[data-favorite="${focus.favorite.replace(/[^a-zA-Z0-9_-]/g,'')}"]`)?.focus({preventScroll:true});
    else if(focus.sport) document.querySelector(`[data-sport="${focus.sport}"]`)?.focus({preventScroll:true});
    else if(focus.view) document.querySelector(`[data-view="${focus.view}"]`)?.focus({preventScroll:true});
    Promise.resolve().then(preloadEvents);
    recordDisplayed(sorted);restoreCompanionScroll();
  }
  function receiveScores(data,allowEqual=false){
    if(!Array.isArray(data?.games)||!Number.isFinite(data.fetchedAt)||data.fetchedAt<fetchedAt||data.fetchedAt===fetchedAt&&!allowEqual)return false;
    games=data.games;fetchedAt=data.fetchedAt;error=data.stale?'Scores delayed · showing last update.':'';errorDetail=data.stale?data.error||'':'';portfolioState(data.portfolioStatus);
    clearTimeout(staleTimer);
    const expiries=games.filter(g=>Number.isFinite(g.winEstimate?.at)).map(g=>g.winEstimate.at+65000);
    if(expiries.length)staleTimer=setTimeout(()=>{if(!fifteenMode&&!settingsOpen)render();},Math.max(0,Math.min(...expiries)-Date.now())+1);
    for(const id of eventViews.keys())if(!games.some(g=>g.id===id&&g.live)){openEvents.delete(id);eventViews.delete(id);eventAttempts.delete(id);}
    if(comparison){const game=games.find(g=>g.id===comparison.id);if(game?.sport==='tennis')for(const node of document.querySelectorAll('[data-tennis-live]'))node.outerHTML=tennisLive({live:game.tennisLive,estimate:game.winEstimate},Number(node.dataset.tennisLive));}
    return true;
  }
  async function refresh(force=false) {
    if(busy||!force&&fetchedAt&&Date.now()-fetchedAt<12000)return;
    busy=true;const startedAt=fetchedAt;
    if(!fetchedAt)render();else if(!fifteenMode)refreshState();
    try{
      const data=await chrome.runtime.sendMessage({type:'matchday:scores',force});
      if(!data?.ok)throw Error(data?.error||'Score feed temporarily unavailable.');receiveScores(data,force||data.stale===true);
    }catch(e){if(fetchedAt===startedAt){error=fetchedAt?'Couldn’t update scores. Showing the last update.':'Couldn’t load games. Try Refresh.';errorDetail=e.message||'Score feed temporarily unavailable.';}}
    busy=false;if(!fifteenMode)render();
    for(const pending of pendingEnrichment.splice(0))applyEnrichment(pending);
  }
  const pendingEnrichment=[];
  const allowedExtras=new Set(['leagueRanks','scoringPrior','redCardStrength','tennisPrior','broadcast','polyBroadcast','timBroadcast','liveTvBroadcast','atpBroadcast','extraBroadcast','extraBroadcasts','soccerStats','soccerPage','soccerScoringProfile','soccerPersonnel','hockeyLive','nbaAvailability','comboEligible']);
  function applyEnrichment(data) {
    if(data.fetchedAt!==fetchedAt||!Array.isArray(data.patches))return;
    let changed=false;
    for(const patch of data.patches.slice(0,300)){
      const game=games.find(g=>g.id===patch.id&&g.start===patch.start);if(!game||!patch.values)continue;
      for(const [field,value] of Object.entries(patch.values))if(allowedExtras.has(field)){
        if(field==='nbaAvailability'&&value!==null&&!globalThis.MatchdayNBAAvailability?.comparison({type:'basketball_game',title:game.title,start_date:game.start,details:{league:game.league}},value))continue;
        if(JSON.stringify(game[field]??null)===JSON.stringify(value))continue;
        if(value===null)delete game[field];else game[field]=value;changed=true;
      }
    }
    if(changed)scheduleRender();
  }
  chrome.runtime.onMessage?.addListener((message,sender)=>{
    if(sender.id!==chrome.runtime.id||sender.tab)return;
    if(message?.type==='matchday:scores-updated'){if(receiveScores(message)&&!fifteenMode&&!settingsOpen)scheduleRender();return;}
    if(message?.type==='matchday:fifteen-wire'){if(!receiveFifteenWire(message.frame))recoverFifteenWire();return;}
    if(message?.type==='matchday:fifteen-updated'){acceptFifteen(message.data);if(fifteenMode&&!settingsOpen)scheduleRender();return;}
    if(message?.type==='matchday:fifteen-meta'&&sender.id===chrome.runtime.id&&!sender.tab){fifteenMeta={enteredEvents:Array.isArray(message.enteredEvents)?message.enteredEvents:[],holdingsAt:message.holdingsAt||0,portfolioReady:message.portfolioReady===true,configured:message.configured===true,comboEvents:Array.isArray(message.comboEvents)?message.comboEvents:[],combosAt:message.combosAt||0};if(fifteenMode)scheduleRender();return;}
    if(message?.type!=='matchday:enrichment'||sender.id!==chrome.runtime.id||sender.tab)return;
    if(busy){pendingEnrichment.push(message);if(pendingEnrichment.length>20)pendingEnrichment.shift();}
    else applyEnrichment(message);
  });
  document.addEventListener('click',async event=>{
    const anchor = event.target.closest('a[href]');
    if(anchor) {event.preventDefault();const href=anchor.href,target=anchor.target;if(anchor.closest('.stream-menu')){const game=games.find(g=>g.id===anchor.dataset.streamGame);if(game){const options=MatchdayStreams.alternatives(game),item=[...options.matched,...options.directories].find(item=>item.url===anchor.href&&item.label===anchor.dataset.streamProvider);if(item)selectedStreams.set(game.id,item.label);}closeStreams();render();}const ownTab=await chrome.tabs.getCurrent?.();if(ownTab&&/^https:\/\/(?:www\.)?kalshi\.com\//i.test(href)){try{const r=await chrome.runtime.sendMessage({type:'matchday:companion-navigate',url:href});if(r?.opened)return;}catch{}}if(target==='_blank'||ownTab)await chrome.tabs.create({url:href});else await chrome.tabs.update({url:href});return;}
    const button = event.target.closest('button');
    if(!button) return;
    if(companionView&&(button.dataset.sport||button.dataset.view))companionScroll=null;
    if(button.id==='fifteen-reorder'){fifteenForceOrder=true;$('games').scrollTop=0;render();}
    else if(button.dataset.chartAction){
      const key=button.dataset.chartKey,action=button.dataset.chartAction;
      if(!/^KX[A-Z0-9]+15M(?::[A-Z0-9]{2,10})?$/.test(key||'')||!['in','out'].includes(action))return;
      const previous=fifteenChartViews,current=previous[key]||{minutes:60},windows=[15,30,60],index=windows.indexOf(current.minutes);
      const next={minutes:windows[Math.max(0,Math.min(2,index+(action==='in'?-1:1)))]};
      const updated=MatchdayFifteenView.chartViews({schema:1,assets:{...previous,[key]:next}});fifteenChartViews=updated;render();
      // Serialize only this small display preference, never models or API settings.
      chartSave=chartSave.catch(()=>{}).then(()=>chrome.storage.local.set({matchdayChartViews:{schema:1,assets:updated}}));
      try{await chartSave;}catch{if(fifteenChartViews===updated){fifteenChartViews=previous;fifteenError='Couldn’t save chart view.';render();}}
    }
    else if(button.dataset.streamAuto){selectedStreams.delete(button.dataset.streamAuto);closeStreams();render();}
    else if(button.id==='update-check'){await checkUpdates(true);}
    else if(button.id==='paper-check'){paperReport();}
    else if(button.id==='paper-export'){paperReport(true);}
    else if(button.id==='paper-checks-export'){exportForecastChecks();}
    else if(button.id==='prediction-check'){predictionReport(true);}
    else if(button.id==='prediction-export'){predictionReport(false,true);}
    else if(button.dataset.settingsTab){selectSettingsTab(button.dataset.settingsTab,{load:true});chrome.storage.local.set({matchdaySettingsTab:settingsTab}).catch(()=>{});}
    else if(button.id==='forecast-apply'){await saveForecastControls();}
    else if(button.id==='forecast-reset'){renderForecastControls(MatchdayForecastControls.preset($('forecast-sport').value,'default'));$('forecast-status').textContent='Apply to restore this model';}
    else if(button.id==='test-feeds'){checkFeeds(true);}
    else if(button.id==='portfolio-connect'){connectPortfolio();}
    else if(button.id==='portfolio-disconnect'){
      try{const result=await chrome.runtime.sendMessage({type:'matchday:portfolio-disconnect'});portfolioState(result?.status);}catch{$('portfolio-status').textContent='Couldn’t disconnect. Try again.';}
    }
    else if(button.dataset.compare) {openComparison(button.dataset.compare);}
    else if(button.id==='compare-back'){closeComparison();}
    else if(button.dataset.sport) {sport=button.dataset.sport;fifteenMode=false;watchFifteen();render();refresh();}
    else if(button.dataset.view) {if(button.dataset.view==='fifteen')fifteenMode=true;else view=button.dataset.view;watchFifteen();render();if(fifteenMode)refreshFifteen();}
    else if(button.id==='settings-toggle'||button.id==='settings-done') {
      settingsOpen=!settingsOpen;render();
      if(settingsOpen)selectSettingsTab(settingsTab,{focus:true,load:true});
      else $('settings-toggle').focus();
    }
    else if(button.id==='refresh') {if(fifteenMode)refreshFifteen();else refresh(true);}
    else if(button.dataset.entered) {
      const id=button.dataset.entered,previous=tracking,entered=!tracking.entered.includes(id);
      tracking={...tracking,entered:tracking.entered.filter(x=>x!==id),muted:tracking.muted.filter(x=>x!==id)};
      (entered?tracking.entered:tracking.muted).push(id);if(entered)tracking.exited=tracking.exited.filter(x=>x!==id);render();
      try {const data=await chrome.runtime.sendMessage({type:'matchday:tracking',gameId:id,entered});if(!data?.ok)throw new Error();tracking=MatchdayTracking.normalize(data.tracking);render();}
      catch {tracking=previous;error='Couldn’t save tracking. Try again.';render();}
    }
    else if(button.dataset.fifteenFavorite){
      const id=button.dataset.fifteenFavorite,key=button.dataset.fifteenKey,previous=[...fifteenFavorites],oldFavorites=[...favorites];
      if(!/^KX[A-Z0-9]+15M(?::[A-Z0-9]{2,10})?$/.test(key||''))return;
      const saved=fifteenFavorites.includes(key)||favorites.includes(id);if($('games').scrollTop<=8)fifteenForceOrder=true;
      fifteenFavorites=saved?fifteenFavorites.filter(k=>k!==key):[...fifteenFavorites,key];
      const [series,coin]=key.split(':');favorites=favorites.filter(t=>!t.startsWith(series+'-')||coin&&t.split('-').at(-1)!==coin);fifteenFavoriteMigration=true;render();
      try{await chrome.storage.local.set({matchdayFavorites:favorites,matchdayFifteenFavorites:{schema:1,keys:fifteenFavorites}});}
      catch{fifteenFavorites=previous;favorites=oldFavorites;fifteenError='Couldn’t save favorites.';render();}
    }
    else if(button.dataset.favorite) {
      const id=button.dataset.favorite;
      favorites=favorites.includes(id)?favorites.filter(x=>x!==id):[...favorites,id];render();
      try {await chrome.storage.local.set({matchdayFavorites:favorites});}
      catch {error='Couldn’t save favorites. Try again.';render();}
    }
  });
  $('settings').addEventListener('change',async event=>{
    if(!event.target.matches('input,select')) return;
    if(event.target.closest('#portfolio-settings'))return;
    if(event.target.closest('#settings-panel-forecasts')){if(event.target.id==='forecast-sport'){renderForecastControls();}else if(event.target.id==='forecast-profile'){if(event.target.value!=='custom')renderForecastControls(MatchdayForecastControls.preset($('forecast-sport').value,event.target.value));$('forecast-status').textContent='Unsaved';}else{$('forecast-profile').value='custom';$('forecast-status').textContent='Unsaved';}return;}
    if(event.target.dataset.key){
      const key=event.target.dataset.key;dataKeys[key]=event.target.value.trim();
      try{await chrome.storage.local.set({matchdayDataKeys:dataKeys});$('key-status').textContent='Saved in this browser.';}catch{$('key-status').textContent='Couldn’t save the key. Try again.';}
      return;
    }
    const previous=preferences;
    preferences=normalize({hiddenSports:[...document.querySelectorAll('[data-hide]:checked')].map(input=>input.dataset.hide),showUpcoming:$('show-upcoming').checked,liveBackup:$('live-backup').checked,marketMode:$('market-mode').value});
    render();
    try {await chrome.storage.local.set({matchdayPreferences:preferences});}
    catch {preferences=previous;error='Couldn’t save settings. Try again.';render();}
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){if(openStreams.size){const id=[...openStreams][0];closeStreams();[...document.querySelectorAll('[data-stream-options]')].find(el=>el.dataset.streamOptions===id)?.querySelector('summary').focus();event.preventDefault();return;}if(settingsOpen){settingsOpen=false;render();$('settings-toggle').focus();}else if(comparison)closeComparison();}});
  $('fifteen-search').addEventListener('input',scheduleRender);
  $('fifteen-search').addEventListener('keydown',event=>{if(event.key==='Escape'&&event.target.value){event.preventDefault();event.stopPropagation();event.target.value='';render();}});
  $('sort').addEventListener('change',render);
  chrome.storage.local.get(['matchdayFavorites','matchdayPreferences','matchdayTracking','matchdayDataKeys','matchdayPortfolioStatus','matchdayFifteenFavorites','matchdayChartViews','matchdayFifteenView','matchdaySettingsTab']).then(async values=>{
    await globalThis.MatchdayForecastControls?.ready;await restoreCompanionView();
    favorites=Array.isArray(values.matchdayFavorites)?values.matchdayFavorites.filter(x=>typeof x==='string'):[];
    fifteenChartViews=globalThis.MatchdayFifteenView?.chartViews(values.matchdayChartViews)||{};
    fifteenFavoriteMigration=values.matchdayFifteenFavorites?.schema===1;
    fifteenFavorites=fifteenFavoriteMigration&&Array.isArray(values.matchdayFifteenFavorites.keys)?values.matchdayFifteenFavorites.keys.filter(k=>/^KX[A-Z0-9]+15M(?::[A-Z0-9]{2,10})?$/.test(k)):[];
    const restored=fifteenState?.restore(values.matchdayFifteenView);if(restored?.rows.length)fifteenData=restored;
    selectSettingsTab(values.matchdaySettingsTab);
    tracking=MatchdayTracking.normalize(values.matchdayTracking);
    dataKeys=values.matchdayDataKeys||{};
    portfolioState(values.matchdayPortfolioStatus);
    for(const input of document.querySelectorAll('[data-key]'))input.value=dataKeys[input.dataset.key]||'';
    preferences=normalize(values.matchdayPreferences);refresh();
  }).catch(()=>refresh());
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local') return;
    if(changes.matchdayUpdateCheck)checkUpdates();
    if(changes.matchdayForecastSettings){MatchdayForecastControls.set(changes.matchdayForecastSettings.newValue);if(settingsOpen&&settingsTab==='forecasts')renderForecastControls();render();}
    if(changes.matchdayPortfolioStatus)portfolioState(changes.matchdayPortfolioStatus.newValue);
    // Score caches, histories and request budgets do not change this view.
    if(!['matchdayTracking','matchdayFavorites','matchdayPreferences','matchdayFifteenFavorites'].some(key=>changes[key]))return;
    if(changes.matchdayTracking)tracking=MatchdayTracking.normalize(changes.matchdayTracking.newValue);
    if(changes.matchdayFavorites) favorites=changes.matchdayFavorites.newValue||[];
    if(changes.matchdayFifteenFavorites?.newValue?.schema===1){fifteenFavoriteMigration=true;fifteenFavorites=changes.matchdayFifteenFavorites.newValue.keys||[];}
    if(changes.matchdayPreferences) preferences=normalize(changes.matchdayPreferences.newValue);
    render();
    if(changes.matchdayPreferences)refresh();
  });
  checkUpdates();
  watchFifteen();
  setInterval(()=>{if(!document.hidden&&!fifteenMode&&!settingsOpen)refresh();},15000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){streamWatchAt=0;renewFifteenStream();refreshFifteen();if(!fifteenMode)refresh();}else chrome.runtime.sendMessage({type:'matchday:fifteen-watch',visible:false}).catch(()=>{});});
})();
