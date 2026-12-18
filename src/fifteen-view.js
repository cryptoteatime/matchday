(() => {
  'use strict';
  const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const price=(v,d=2)=>Number.isFinite(v)?v.toLocaleString(undefined,{minimumFractionDigits:d??2,maximumFractionDigits:d??2}):'—';
  const countdown=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
  const BLUE_TRACK_VERSION='blue-tracking-1';
  const inBlueWindow=(m,now)=>Number.isFinite(m?.close)&&m.open<=now&&m.close>now&&m.close-now<=120000;
  const modelVersion=()=>globalThis.MatchdayForecastControls?.version(MatchdayFifteen.VERSION,'fifteen')||MatchdayFifteen.VERSION;
  const SNAPSHOT_BYTES=500000;
  const contractKey=m=>JSON.stringify([m.id,m.event,m.open,m.close,m.method,m.comparison,m.strike,m.digits]);
  function validBlueTrack(track,m,side,now){
    return inBlueWindow(m,now)&&!!track&&track.version===BLUE_TRACK_VERSION&&track.modelVersion===modelVersion()&&track.side===side&&track.contractKey===contractKey(m)&&[track.sourceAt,track.quoteAt].every(t=>Number.isFinite(t)&&t<=now&&now-t<=65000);
  }
  function strongTrackedAsset(m,side,model,now){
    if(!['yes','no'].includes(side)||!model?.ok||model.settlement?.ready===false||!Number.isFinite(model.at)||now<model.at||now-model.at>12000||m.open>now||m.close<=now)return false;
    const p=side==='yes'?model.yes:1-model.yes,direction=['greater','greater_or_equal'].includes(m.comparison)?1:['less','less_or_equal'].includes(m.comparison)?-1:0;
    return Number.isFinite(p)&&p>=.95&&Number.isFinite(model.value)&&Number.isFinite(m.strike)&&direction*(side==='yes'?1:-1)*((model.settlement?.forecastMean??model.value)-m.strike)>0;
  }
  function continuingBlue(track,m,assessment,now){
    return validBlueTrack(track,m,assessment.side,now)&&strongTrackedAsset(m,assessment.side,assessment.model,now)&&assessment.fresh&&Number.isFinite(assessment.ask)&&assessment.ask>0&&assessment.ask<=1;
  }
  function readyCount(data,now=Date.now()){
    return new Set((data?.rows||[]).filter(r=>!r.hidden&&r.market?.available!==false&&r.ready&&inBlueWindow(r.market,now)&&!MatchdayFifteen.isCoinRace(r.market)&&MatchdayFifteen.assess(r.market,r.chart,now).some(a=>a.side===r.trackedSide&&a.supported&&a.highlight==='ready')).map(r=>r.market.id)).size;
  }
  const ema=MatchdayFifteenIndicators.ema;
  // Display-only range of the plotted observations, never a model input.
  function rangeLevels(points,gaps=[]){
    let low=Infinity,high=-Infinity,lowAt,highAt,firstAt,last;
    const samples=[];
    for(const p of points){if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||last&&p[0]<=last[0])continue;samples.push(p);firstAt??=p[0];if(p[1]<=low){low=p[1];lowAt=p[0];}if(p[1]>=high){high=p[1];highAt=p[0];}last=p;}
    if(samples.length<2||!(high>low)||!Number.isFinite(high-low))return null;
    const equilibrium=low+(high-low)/2,crossings=[],ranges=gaps.filter(g=>Array.isArray(g)&&g.length===2&&g.every(Number.isFinite)&&g[1]>g[0]).slice().sort((a,b)=>a[0]-b[0]);let gap=0,previous;
    for(const p of samples){
      if(previous){while(gap<ranges.length&&ranges[gap][1]<=previous[0])gap++;const missing=ranges[gap]?.[0]<p[0]&&ranges[gap]?.[1]>previous[0];
        if(!missing&&((previous[1]<equilibrium&&p[1]>=equilibrium)||(previous[1]>equilibrium&&p[1]<=equilibrium))){const at=previous[0]+(p[0]-previous[0])*(equilibrium-previous[1])/(p[1]-previous[1]);crossings.push({at,from:previous[0],to:p[0]});if(crossings.length>3)crossings.shift();}}
      previous=p;
    }
    return {low,high,equilibrium,lowAt,highAt,firstAt,lastAt:last[0],zone:last[1]>equilibrium?'Premium':last[1]<equilibrium?'Discount':'Equilibrium',crossings};
  }
  const chartWindow=value=>[15,30,60].includes(value)?value:60;
  function chartViews(saved){
    const result={};if(saved?.schema!==1||!saved.assets||typeof saved.assets!=='object')return result;
    for(const [key,value] of Object.entries(saved.assets).slice(-80))if(/^KX[A-Z0-9]+15M(?::[A-Z0-9]{2,10})?$/.test(key)&&value&&typeof value==='object')result[key]={minutes:chartWindow(value.minutes)};
    return result;
  }
  function graph(m,c,now,options={}){
    if(c?.event!==m.event)return '<div class="fifteen-chart-empty">Chart unavailable</div>';
    const minutes=chartWindow(options.minutes),duration=minutes*60000,from=now-duration,input=(c?.historyPoints||c?.points||[]).filter(p=>p[0]>=from&&p[0]<=now&&p.every(Number.isFinite));
    const {historyPoints:points,historyGaps:gaps}=MatchdayFifteen.displayHistory(input,240,c?.historyGaps);
    if(points.length<2)return '<div class="fifteen-chart-empty">Chart unavailable</div>';
    const averages=MatchdayFifteenIndicators.series(c,now).lines,values=points.flatMap(p=>[p[1],...averages.map(line=>line.get(p[0]))].filter(Number.isFinite));if(Number.isFinite(m.strike))values.push(m.strike);
    let lo=Math.min(...values),hi=Math.max(...values),pad=Math.max((hi-lo)*.12,Math.abs(hi)*.000001);lo-=pad;hi+=pad;
    const x=t=>8+276*Math.max(0,Math.min(1,(t-from)/duration)),y=v=>68-56*(v-lo)/(hi-lo);let path='';
    points.forEach((p,i)=>{path+=(i===0||gaps.some(g=>g[0]>=points[i-1][0]&&g[1]<=p[0])?'M':'L')+x(p[0]).toFixed(1)+' '+y(p[1]).toFixed(1)+' ';});
    const overlays=averages.map((line,index)=>{const curve=MatchdayFifteen.displayHistory(points.map(p=>[p[0],line.get(p[0])]).filter(p=>Number.isFinite(p[1])),80,gaps).historyPoints;let d='';curve.forEach((p,i)=>{d+=(i===0||gaps.some(g=>g[0]>=curve[i-1][0]&&g[1]<=p[0])?'M':'L')+x(p[0]).toFixed(1)+' '+y(p[1]).toFixed(1)+' ';});return `<path class="ema-${index===0?'fast':'slow'}" d="${d}"/>`;}).join('');
    const range=rangeLevels(input,gaps),when=t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'});
    let zones='<g class="range-zones"></g>',marks='<g class="range-marks"></g>';
    if(range){
      const top=y(range.high),middle=y(range.equilibrium),bottom=y(range.low),left=x(range.firstAt),right=x(range.lastAt),width=Math.max(0,right-left),height=bottom-top;
      const basis=`Available observations in the displayed ${minutes===60?'hour':minutes+' minutes'}: high ${price(range.high,m.digits)}, low ${price(range.low,m.digits)}, equilibrium ${price(range.equilibrium,m.digits)}. Upper half is premium; lower half is discount. ${range.zone} now. Levels move as this rolling range changes; they are not confirmed swing structure or trade signals.`;
      zones=`<g class="range-zones"><title>${escape(basis)}</title><rect class="range-premium" x="${left.toFixed(1)}" y="${top.toFixed(1)}" width="${width.toFixed(1)}" height="${(middle-top).toFixed(1)}"/><rect class="range-discount" x="${left.toFixed(1)}" y="${middle.toFixed(1)}" width="${width.toFixed(1)}" height="${(bottom-middle).toFixed(1)}"/><line class="range-equilibrium" x1="${left.toFixed(1)}" x2="${right.toFixed(1)}" y1="${middle.toFixed(1)}" y2="${middle.toFixed(1)}"/>${height>=24?`<text class="range-label premium" x="288" y="${((top+middle)/2+2).toFixed(1)}">Premium</text><text class="range-label discount" x="288" y="${((middle+bottom)/2+2).toFixed(1)}">Discount</text>`:''}<text class="range-label equilibrium" x="288" y="${(middle-2).toFixed(1)}">EQ</text></g>`;
      marks=`<g class="range-marks"><circle class="range-touch premium" cx="${x(range.highAt).toFixed(1)}" cy="${top.toFixed(1)}" r="1.7"><title>Observed range high · ${escape(when(range.highAt))}</title></circle><circle class="range-touch discount" cx="${x(range.lowAt).toFixed(1)}" cy="${bottom.toFixed(1)}" r="1.7"><title>Observed range low · ${escape(when(range.lowAt))}</title></circle>${range.crossings.map(t=>`<circle class="range-touch equilibrium" cx="${x(t.at).toFixed(1)}" cy="${middle.toFixed(1)}" r="1.4"><title>Crossed the current range midpoint between ${escape(when(t.from))} and ${escape(when(t.to))}. This midpoint moves with the range.</title></circle>`).join('')}</g>`;
    }
    const strike=Number.isFinite(m.strike)?`<line x1="8" x2="284" y1="${y(m.strike).toFixed(1)}" y2="${y(m.strike).toFixed(1)}" class="strike-line"/>`:'';
    const start=m.open>=from&&m.open<=now?`<line class="round-start-line" x1="${x(m.open).toFixed(1)}" x2="${x(m.open).toFixed(1)}" y1="10" y2="70"><title>Current round start</title></line>`:'';
    return `<svg class="fifteen-chart" viewBox="0 0 320 80" preserveAspectRatio="none" role="img" aria-label="${escape(m.title)} underlying asset price chart with EMA 9, EMA 21, premium/discount range and strike ${escape(price(m.strike,m.digits))}"><title>${minutes===60?'Past hour':'Past '+minutes+' minutes'} · ${escape(c?.source||'Kalshi asset chart')} · ${(c?.method||m.method)==='average60'?'trailing 60-second average':'underlying price'} · EMA 9/21 one-minute periods, time-adjusted from available history; seeded at each segment start · dashed horizontal line is the strike · vertical line is the current round start · gaps are missing data</title>${zones}${strike}${start}<path d="${path}"/>${overlays}<circle cx="${x(points.at(-1)[0]).toFixed(1)}" cy="${y(points.at(-1)[1]).toFixed(1)}" r="2.4"/>${marks}<text class="ema-fast" x="8" y="8">EMA 9</text><text class="ema-slow" x="51" y="8">EMA 21</text><text x="8" y="79">−${minutes===60?'1h':minutes+'m'}</text><text x="146" y="79" text-anchor="middle">−${minutes/2}m</text><text x="284" y="79" text-anchor="end">Now</text></svg>`;
  }
  function chartBlock(m,c,now,options={}){
    const minutes=chartWindow(options.minutes),key=escape(MatchdayFifteen.favoriteKey(m)),valid=c?.event===m.event;
    const rows=valid?MatchdayFifteenIndicators.stochSeries(c,now):[],from=now-minutes*60000,visible=rows.filter(p=>p[0]>=from),gaps=c?.indicatorGaps||c?.historyGaps||[],latest=visible.at(-1);
    const curves=[1,2].map(column=>{let path='',previous;for(const p of visible){if(!Number.isFinite(p[column])){previous=undefined;continue;}const broken=!previous||Math.floor(p[0]/60000)-Math.floor(previous[0]/60000)!==1||gaps.some(g=>g[0]<p[0]&&g[1]>previous[0]);path+=(broken?'M':'L')+(8+276*(p[0]-from)/(minutes*60000)).toFixed(1)+' '+(29-26*p[column]/100).toFixed(1)+' ';previous=p;}return `<path class="stoch-${column===1?'k':'d'}" d="${path}"/>`;}).join('');
    const value=latest?Math.round(latest[1]):'—',detail=`Stoch RSI 14/14/3/3 · one-minute closes from available observations · current minute provisional · gaps restart warm-up${latest?' · %K '+latest[1].toFixed(1)+' · %D '+(Number.isFinite(latest[2])?latest[2].toFixed(1):'—')+' · '+new Date(latest[0]).toLocaleTimeString():''}`;
    const rsi=`<svg class="fifteen-rsi" viewBox="0 0 320 32" preserveAspectRatio="none" role="img" aria-label="${escape(m.title)} Stoch RSI ${value}"><title>${escape(detail)}</title><line x1="8" x2="284" y1="8.2" y2="8.2"/><line x1="8" x2="284" y1="23.8" y2="23.8"/><text x="288" y="10.5">80</text><text x="288" y="26">20</text>${curves}</svg>`;
    return `${graph(m,c,now,{minutes})}<div class="fifteen-chart-tools"><span class="stoch-label" title="${escape(detail)}">Stoch RSI <b class="stoch-value">${value}</b></span><div><button type="button" data-chart-action="out" data-chart-key="${key}" aria-label="Zoom out ${escape(m.title)} chart"${minutes===60?' disabled':''}>−</button><span title="Displayed timeframe">${minutes===60?'1h':minutes+'m'}</span><button type="button" data-chart-action="in" data-chart-key="${key}" aria-label="Zoom in ${escape(m.title)} chart"${minutes===15?' disabled':''}>+</button></div></div><div class="fifteen-rsi-wrap">${rsi}</div>`;
  }
  const searchKey=value=>String(value||'').slice(0,160).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  function cardAssessment({market:m,chart:c,lastModel:rowLastModel,trackedSide,ready,blueTrack},now,model){
      const assessments=MatchdayFifteen.assess(m,c,now,model).map(a=>({...a,shownProbability:a.probability??(rowLastModel?(a.side==='yes'?rowLastModel.yes:1-rowLastModel.yes):null)})).sort((a,b)=>Number(b.supported)-Number(a.supported)||(b.shownProbability??b.ask??-1)-(a.shownProbability??a.ask??-1));
      let a=assessments.find(a=>a.side===trackedSide)||assessments[0];if(!a)return null;
      if(trackedSide&&a.side!==trackedSide){const probability=a.model.ok?(trackedSide==='yes'?a.model.yes:1-a.model.yes):null;a={...a,side:trackedSide,ask:null,probability,shownProbability:probability??(rowLastModel?(trackedSide==='yes'?rowLastModel.yes:1-rowLastModel.yes):null),supported:false,highlight:null,agrees:false,gap:null};}
      if(!inBlueWindow(m,now))a={...a,supported:false,highlight:null};
      const confirming=a.supported&&ready===false;if(confirming)a={...a,supported:false,highlight:null};
      const trackingBlue=!(a.supported&&a.highlight==='ready')&&continuingBlue(blueTrack,m,a,now);
      if(trackingBlue)a={...a,supported:false,highlight:null};
      return {a,confirming,trackingBlue};
  }
  // The same selection as the renderer; no historical inference from model percentages.
  function blueObservation(row,now=Date.now(),model){
    const m=row?.market;if(!m||row.hidden||row.retained||m.available===false||MatchdayFifteen.isCoinRace(m)||!inBlueWindow(m,now))return null;
    const selected=cardAssessment(row,now,model);if(!selected)return null;
    const {a,trackingBlue}=selected,e=a.model,s=row.signal;
    if(!e.ok||e.version!==modelVersion()||![e.at,m.quoteAt].every(t=>Number.isFinite(t)&&t<=now&&now-t<=12000)||!Number.isFinite(a.ask)||a.ask<=0||a.ask>1||!Number.isFinite(a.probability)||a.probability<=0||a.probability>=1)return null;
    const confirmed=row.ready===true&&a.supported&&a.highlight==='ready'&&s?.count>=2&&(m.close-now<=120000||s.blueCount>=2)&&s.version===modelVersion()&&[s.at,s.sourceAt,s.quoteAt].every(t=>Number.isFinite(t)&&t<=now&&now-t<=65000);
    if(!confirmed&&!trackingBlue)return null;
    const fields=(v,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(v,k)).map(k=>[k,v[k]]));
    return {at:now,market:fields(m,['id','event','asset','open','close','method','comparison','strike','digits','available','quoteAt','yesAsk','noAsk','yesBid','noBid']),model:fields(e,['ok','version','at','yes','value','sigma','horizon','effective','df','predictiveSigma','settlement']),trackedSide:row.trackedSide,ready:row.ready===true,blueReady:row.blueReady===true,signal:s?fields(s,['count','blueCount','version','at','sourceAt','quoteAt']):null,blueTrack:row.blueTrack?fields(row.blueTrack,['version','modelVersion','contractKey','side','sourceAt','quoteAt']):null,side:a.side,mode:trackingBlue?'tracking':'ready'};
  }
  function markup(data,now=Date.now(),busy=false,error='',options={}){
    const query=searchKey(options.query),terms=query.split(/\s+/).filter(Boolean);
    const cards=[],favorites=new Set(options.favorites||[]),assets=new Set(options.assetFavorites||[]),held=new Set(options.portfolioReady&&now>=(options.holdingsAt||0)&&now-(options.holdingsAt||0)<=65000?options.enteredEvents||[]:[]),combos=new Set(now>=(options.combosAt||0)&&now-(options.combosAt||0)<=120000?options.comboEvents||[]:[]);
    const direction=(m,side)=>['greater','greater_or_equal'].includes(m.comparison)?(side==='yes'?'Up':'Down'):['less','less_or_equal'].includes(m.comparison)?(side==='yes'?'Down':'Up'):side.toUpperCase();
    const cents=n=>Number.isFinite(n)&&n>0?Number((n*100).toFixed(1))+'¢':'—';
    for(const {market:m,chart:c,lastModel:rowLastModel,tracked:wasTracked,trackedSide,ready,blueReady,blueTrack,retained,sortConfidence,hidden} of data?.rows||[]){
      if(hidden||m.available===false||MatchdayFifteen.isCoinRace(m))continue;
      if(terms.length){const text=searchKey([m.asset,m.title].join(' '));if(!terms.every(term=>text.includes(term)))continue;}
      const key=MatchdayFifteen.favoriteKey(m),saved=favorites.has(m.id)||assets.has(key),entered=held.has(m.event);
      if(options.view==='favorites'&&!saved||options.view==='entered'&&!entered||options.view==='combos'&&!combos.has(m.event))continue;
      const selected=cardAssessment({market:m,chart:c,lastModel:rowLastModel,trackedSide,ready,blueReady,blueTrack},now);if(!selected)continue;
      const {a,confirming,trackingBlue}=selected;
      const lastEstimate=a.probability===null&&a.shownProbability!==null,pct=a.shownProbability===null?'—':(a.shownProbability>.99?'>99%':a.shownProbability<.01?'<1%':`~${Math.round(a.shownProbability*100)}%`),latest=c?.points?.filter(p=>p[0]<=now).at(-1)?.[1],other=a.side==='yes'?'no':'yes';
      const reason=trackingBlue?'Tracking':confirming?'Confirming':retained?'Market update pending':lastEstimate?'Updating · last estimate':!a.fresh?'Quotes delayed':a.probability===null?a.model.reason:a.model.settlement?.ready===false?'Settlement data pending':a.highlight==='ready'?'Ready':a.highlight==='model'?`Model gap +${Math.round(a.gap*100)}pp`:'Watching';
      const actionable=a.fresh&&a.model.ok&&Number.isFinite(a.probability)&&Number.isFinite(a.ask)&&a.ask>0&&a.ask<1&&Number((a.ask*100).toFixed(1))<100;
      const lateTarget=actionable&&inBlueWindow(m,now)&&a.supported&&a.highlight==='ready'&&a.ask>=.96-1e-9&&a.ask<=.99+1e-9;
      cards.push({id:m.id,title:m.title,saved,entered,actionable,lateTarget,close:m.close,confidence:a.fresh&&Number.isFinite(a.probability)?(Number.isFinite(sortConfidence)?sortConfidence:Math.max(1,Math.min(99,Math.round(a.probability*100)))):-1,priority:trackingBlue?2:a.supported?(a.highlight==='ready'?2:1):0,html:`<article data-fifteen-card="${escape(m.id)}" class="fifteen-card${wasTracked?' tracking':''}${a.supported?' supported':''}${trackingBlue?' blue-tracking':''}${a.highlight==='model'?' model-gap':''}${entered?' entered':''}"><div class="fifteen-heading"><button class="fifteen-star${saved?' saved':''}" id="fifteen-star-${escape(m.id)}" data-fifteen-favorite="${escape(m.id)}" data-fifteen-key="${escape(key)}" aria-pressed="${saved}" aria-label="${saved?'Unfavorite':'Favorite'} ${escape(m.title)}">${saved?'★':'☆'}</button><a href="${escape(m.url)}" data-fifteen-market="${escape(m.id)}" target="_blank" rel="noopener" aria-label="Open ${escape(m.title)} on Kalshi">${escape(m.title||m.asset)} <span>↗</span></a><time class="fifteen-countdown" datetime="${new Date(m.close).toISOString()}">${countdown(m.close-now)}</time></div><div class="fifteen-quote"><strong title="${trackedSide?'Tracked direction stays fixed this round; its probability still updates with the asset.':'Currently favored direction'}">${direction(m,a.side)} <b>${cents(a.ask)}</b><small class="fifteen-other">${direction(m,other)} ${cents(m[other+'Ask'])}</small>${entered?'<small class="fifteen-held">ENTERED</small>':''}</strong><span class="${lastEstimate?'last-estimate':''}" title="${escape(lastEstimate?'Last estimate from '+new Date(rowLastModel.at).toLocaleTimeString()+'; feed updating. Not a fresh readiness signal.':a.model.ok?'Estimated chance that the displayed side meets the settlement rule. Uses the asset price, strike, time remaining and recent price movement, not the contract ask. Uncalibrated; fees and slippage excluded.':a.model.reason)}">Model <b>${escape(pct)}</b></span></div>${chartBlock(m,c,now,options.chartViews?.[key])}<div class="fifteen-prices"><span>${(c?.method||m.method)==='average60'?'60s avg':'Asset'} <b>${escape(price(latest,m.digits))}</b></span><span>Strike <b>${escape(price(m.strike,m.digits))}</b></span></div><div class="fifteen-verdict ${a.supported?'agrees':''}" title="${trackingBlue?'Previously confirmed blue; same-side estimate remains at least 95% on fresh data. Current price does not meet the entry screen. Tracking only; excluded from the opportunity badge.':'Blue: final 2 minutes, fresh data and confirmed screen. Purple: final 2 minutes, watch candidate. Uncalibrated; before fees.'}">${escape(reason)}</div></article>`});
    }
    cards.sort((a,b)=>Number(b.entered)-Number(a.entered)||Number(b.actionable)-Number(a.actionable)||Number(b.lateTarget)-Number(a.lateTarget)||b.priority-a.priority||Number(b.saved)-Number(a.saved)||(!a.entered?b.confidence-a.confidence:0)||a.close-b.close||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
    const filterNotice=options.view==='entered'&&!options.configured?'Connect portfolio in Settings to see entered markets.':options.view==='entered'&&(!options.portfolioReady||now-(options.holdingsAt||0)>65000)?'Waiting for a fresh holdings check.':options.view==='combos'&&now-(options.combosAt||0)>120000?'Checking Combo Builder availability.':options.view==='favorites'?'No active 15m favorites.':options.view==='entered'?'No entered 15m markets in this round.':options.view==='combos'?'No confirmed Combo Builder markets in this round.':'No active 15m markets right now.';
    const next=data?.nextClose>now?`Next close in ${countdown(data.nextClose-now)}.`:'Checking the next round…';
    return `${data?.partial?'<p data-fifteen-part="partial" class="error">Some markets could not be scanned.</p>':''}${cards.map(c=>c.html).join('')||`<p data-fifteen-part="empty" class="empty">${query?'No matching assets.':busy&&!data?'Checking 15-minute markets…':`${filterNotice}<br><span>${next}</span>`}</p>`}`;
  }
  function createState(){
    const records=new Map(),tracked=new Set();let checkedAt=0;
    function prune(now){for(const [id,r] of records)if(r.market.close<=now||MatchdayFifteen.isCoinRace(r.market)){records.delete(id);tracked.delete(id);}}
    function prepare(data,now=Date.now()){
      prune(now);const incoming=new Set();
      for(const row of data?.rows||[]){
        const m=row.market;if(!m||MatchdayFifteen.isCoinRace(m)||m.open>now||m.close<=now)continue;incoming.add(m.id);const old=records.get(m.id);
        if(m.available===false||old?.market.available===false&&m.available!==true){records.set(m.id,{...old,market:{...m,available:false},chart:row.chart||old?.chart||null,hidden:true,retained:false,ready:false,blueReady:false,blueTrack:null,signal:{count:0},priceSignal:{count:0}});continue;}
        const c=row.chart?.points?.length?row.chart:old?.chart||null;
        const model=MatchdayFifteen.estimate(m,c,now);
        const lastModel=model.ok?model:old?.lastModel?.version===modelVersion()?old.lastModel:null;
        const assessments=MatchdayFifteen.assess(m,c,now,model),candidate=assessments.find(a=>a.supported),trackedSide=old?.trackedSide||candidate?.side;
        if(candidate)tracked.add(m.id);
        const assessment=assessments.find(a=>a.side===trackedSide),supported=assessment?.supported;let signal=old?.signal?.version===modelVersion()?old.signal:{count:0};
        // Clock ticks and missing/stale feed responses are not new contrary evidence.
        // A fresh failure clears readiness immediately; repeated cached data cannot confirm it.
        if(model.ok&&assessment?.fresh){
          if(!supported)signal={count:0};
          else if(signal.sourceAt!==model.at&&signal.quoteAt!==m.quoteAt)signal={count:Math.min(2,signal.at&&now-signal.at<=65000?signal.count+1:1),blueCount:assessment.highlight==='ready'?Math.min(2,signal.at&&now-signal.at<=65000?(signal.blueCount||0)+1:1):0,at:now,sourceAt:model.at,quoteAt:m.quoteAt,version:modelVersion()};
        }
        const watch=MatchdayFifteen.priceWatch(m,c,now,model),priceSignal=model.ok&&now>=m.quoteAt&&now-m.quoteAt<=12000?MatchdayFifteen.advancePriceWatch(old?.priceSignal,watch,now,model.at,m.quoteAt):old?.priceSignal||{count:0};
        const favored=[...assessments].sort((a,b)=>Number(b.supported)-Number(a.supported)||(b.probability??-1)-(a.probability??-1))[0],sortSide=trackedSide||favored?.side;
        const p=model.ok?(sortSide==='yes'?model.yes:1-model.yes):null,current=model.ok&&now>=m.quoteAt&&now-m.quoteAt<=12000?Math.max(1,Math.min(99,Math.round(p*100))):-1;
        const sortConfidence=current;
        const blueReady=inBlueWindow(m,now)&&!!supported&&signal.count>=2;
        let blueTrack=validBlueTrack(old?.blueTrack,m,trackedSide,now)?old.blueTrack:null;
        // Price catching up may remove the entry screen without weakening the asset.
        // A fresh adverse model clears tracking; stale/missing data cannot light it.
        const strong=strongTrackedAsset(m,trackedSide,model,now);
        if(model.ok&&!strong)blueTrack=null;
        if(strong&&assessment?.fresh&&Number.isFinite(assessment.ask)&&assessment.ask>0&&assessment.ask<=1&&(blueReady||blueTrack))blueTrack={version:BLUE_TRACK_VERSION,modelVersion:modelVersion(),contractKey:contractKey(m),side:trackedSide,sourceAt:model.at,quoteAt:m.quoteAt};
        records.set(m.id,{market:m,chart:c,lastModel,trackedSide,signal,priceSignal,sortSide,sortConfidence,blueTrack,ready:!!supported&&signal.count>=2,blueReady,retained:false,hidden:false});
      }
      if(data){checkedAt=data.checkedAt||checkedAt;for(const [id,r] of records)if(!incoming.has(id)){const hidden=r.hidden||data.discoveryComplete===true&&data.partial!==true;records.set(id,{...r,market:{...r.market,quoteAt:0},retained:true,hidden,ready:false,blueReady:false,...(hidden?{blueTrack:null,signal:{count:0}}:{})});}}
      return {rows:[...records.values()].filter(r=>!r.hidden).map(r=>({...r,ready:r.ready&&[r.market.quoteAt,r.chart?.points?.at(-1)?.[0]].every(t=>Number.isFinite(t)&&now>=t&&now-t<=12000)&&Number.isFinite(r.chart?.receivedAt)&&now>=r.chart.receivedAt&&now-r.chart.receivedAt<=15000,tracked:tracked.has(r.market.id),lastModel:r.lastModel&&now-r.lastModel.at>=0&&now-r.lastModel.at<=120000?r.lastModel:null})),checkedAt,nextClose:records.size?Math.min(...[...records.values()].map(r=>r.market.close)):data?.nextClose,partial:data?.partial};
    }
    function snapshot(now=Date.now()){
      prune(now);const rows=[...records.values()].slice(0,80),compact=(r,limit)=>{
        const c=r.chart;let chart=null;
        if(c?.points?.length){
          const {historyPoints,historyGaps}=MatchdayFifteen.displayHistory(c.historyPoints||c.points,limit,c.historyGaps);
          // Cache display context once, not duplicate model/history arrays. One
          // last point preserves the price/time but cannot run a fresh model.
          // Coarsening conservatively breaks any segment containing a real gap.
          const gaps=historyPoints.slice(1).flatMap((p,i)=>historyGaps.some(g=>g[0]<p[0]&&g[1]>historyPoints[i][0])?[[historyPoints[i][0],p[0]]]:[]);
          chart={event:c.event,method:c.method,kind:c.kind,source:c.source,receivedAt:c.receivedAt,historyWindow:c.historyWindow,points:[c.points.at(-1)],historyPoints,historyGaps:gaps,...(Array.isArray(c.indicatorPoints)&&limit>4?{indicatorPoints:c.indicatorPoints.slice(-121),indicatorGaps:c.indicatorGaps||[]}:{} )};
        }
        return {...r,chart,tracked:tracked.has(r.market.id)};
      };
      let saved;for(const limit of [80,40,20,10,4]){
        saved={schema:1,at:checkedAt,rows:rows.map(r=>compact(r,limit))};
        if(JSON.stringify(saved).length*2<=SNAPSHOT_BYTES)return saved;
      }
      throw Error('Restart cache metadata exceeds its size limit');
    }
    function restore(saved,now=Date.now()){
      if(saved?.schema!==1||!Array.isArray(saved.rows))return null;
      for(const r of saved.rows.slice(0,80))if(r?.market?.id&&Number.isFinite(r.market.open)&&Number.isFinite(r.market.close)&&r.market.open<=now&&r.market.close>now){const chart=Array.isArray(r.chart?.points)?{...r.chart,points:r.chart.points.filter(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)),...(Array.isArray(r.chart.historyPoints)?{historyPoints:r.chart.historyPoints.filter(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)).slice(-240)}:{}),...(Array.isArray(r.chart.indicatorPoints)?{indicatorPoints:r.chart.indicatorPoints.filter(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)).slice(-121)}:{}),...(Array.isArray(r.chart.indicatorGaps)?{indicatorGaps:r.chart.indicatorGaps.filter(g=>Array.isArray(g)&&g.length===2&&g.every(Number.isFinite)&&g[0]<g[1]).slice(-500)}:{}),...(Array.isArray(r.chart.historyGaps)?{historyGaps:r.chart.historyGaps.filter(g=>Array.isArray(g)&&g.length===2&&g.every(Number.isFinite)&&g[0]<g[1]).slice(-720)}:{})}:null;const lastModel=Number.isFinite(r.lastModel?.at)&&Number.isFinite(r.lastModel?.yes)&&r.lastModel.yes>=0&&r.lastModel.yes<=1?r.lastModel:null;records.set(r.market.id,{market:r.market,chart,lastModel,trackedSide:['yes','no'].includes(r.trackedSide)?r.trackedSide:undefined,blueTrack:validBlueTrack(r.blueTrack,r.market,r.trackedSide,now)?{...r.blueTrack}:null,signal:r.signal?.version===MatchdayFifteen.VERSION&&[r.signal.at,r.signal.sourceAt,r.signal.quoteAt].every(Number.isFinite)&&r.signal.at<=now&&now-r.signal.at<=65000?{...r.signal,count:Math.max(0,Math.min(2,r.signal.count||0))}:{count:0},sortSide:['yes','no'].includes(r.sortSide)?r.sortSide:undefined,sortConfidence:Number.isInteger(r.sortConfidence)&&r.sortConfidence>=1&&r.sortConfidence<=99?r.sortConfidence:-1,priceSignal:r.priceSignal?.version===MatchdayFifteen.WATCH_VERSION&&[r.priceSignal.at,r.priceSignal.sourceAt,r.priceSignal.quoteAt].every(t=>Number.isFinite(t)&&t<=now)&&now-r.priceSignal.at<=65000?{...r.priceSignal,count:Math.max(0,Math.min(2,r.priceSignal.count||0))}:{count:0},ready:false,retained:!!r.retained,hidden:!!r.hidden||r.market.available===false});if(r.tracked)tracked.add(r.market.id);}
      checkedAt=saved.at||0;return prepare({rows:[...records.values()].filter(r=>!r.retained),checkedAt},now);
    }
    const inspect=(now=Date.now())=>[...records.values()].filter(r=>r.market.open<=now&&r.market.close>now).map(r=>({id:r.market.id,asset:r.market.asset,hidden:!!r.hidden,available:r.market.available}));
    return {prepare,snapshot,restore,inspect};
  }
  globalThis.MatchdayFifteenView=Object.freeze({markup,graph,ema,countdown,createState,readyCount,blueObservation,searchKey,rangeLevels,chartWindow,chartViews,SNAPSHOT_BYTES});
})();
