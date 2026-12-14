(() => {
  'use strict';
  const BASE='https://api.elections.kalshi.com/trade-api/v2',VERSION='asset-distance-3',WATCH_VERSION='price-watch-2';
  const number=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))?Number(v):null;
  const activity=(m,at,previous={})=>Object.fromEntries([['volume','volume_fp'],['volume24h','volume_24h_fp'],['openInterest','open_interest_fp']].flatMap(([key,field])=>{const value=number(m[field]);return value!==null&&value>=0?[[key,value],[key+'At',at]]:Number.isFinite(previous[key])&&Number.isFinite(previous[key+'At'])&&previous[key+'At']<=at?[[key,previous[key]],[key+'At',previous[key+'At']]]:[];}));
  const assetAliases=Object.freeze({'2YRRATE':'US2Y','5YRRATE':'US5Y','10YRRATE':'US10Y','30YRRATE':'US30Y'});
  const valid=t=>typeof t==='string'&&/^KX[A-Z0-9]+15M-[A-Z0-9-]+$/.test(t)&&t.length<160;
  const isCoinRace=m=>Boolean(m?.raceCoin||m?.series==='KXCRYPTOLEAD15M'||/^KXCRYPTOLEAD15M(?:-|$)/.test(m?.event||m?.event_ticker||m?.id||m?.ticker||''));
  function availability(m,at){
    const event=m?.event_ticker,open=Date.parse(m?.open_time),close=Date.parse(m?.close_time);
    if(!valid(m?.ticker)||!valid(event)||!m.ticker.startsWith(event+'-')||isCoinRace(m)||m.market_type!=='binary'||!Number.isFinite(open)||close-open!==900000||!['active','open','inactive','paused','initialized','closed','determined','disputed','amended','finalized','settled'].includes(m.status))return null;
    return {id:m.ticker,event,open,close,status:m.status,available:['active','open'].includes(m.status)&&!m.result,at};
  }
  const quoteResponse=(d,at)=>{if(!Array.isArray(d.markets))throw Error('Incomplete market quotes');const states=d.markets.map(m=>availability(m,at));return {markets:d.markets.map(m=>market(m,at)).filter(Boolean),availability:states.filter(Boolean),incomplete:d.markets.some((m,i)=>valid(m?.ticker)&&!isCoinRace(m)&&!states[i])};};
  function market(m,at) {
    const event=m?.event_ticker,series=event?.split('-')[0],open=Date.parse(m?.open_time),close=Date.parse(m?.close_time),strike=number(m?.floor_strike);
    if(series==='KXCRYPTOLEAD15M'||!valid(m?.ticker)||!valid(event)||!m.ticker.startsWith(event+'-')||m.market_type!=='binary'||!['active','open'].includes(m.status)||m.result||!Number.isFinite(open)||close-open!==900000)return null;
    const rules=String(m.rules_primary||'')+' '+String(m.rules_secondary||'');
    const ruleMethod=/close price of the 1-minute candlestick/i.test(rules)?'close':null;
    const method=/CF Benchmarks/i.test(rules)&&/simple average|60 RTI prices/i.test(rules)&&/sixty seconds|60 RTI prices/i.test(rules)?'average60':/Pyth/i.test(rules)&&/close price|close.*candlestick/i.test(rules)?'close':null;
    let digits=number(m.custom_strike?.round_digits);if(digits===null){const found=/(?:nearest|round(?:ing|ed)? to)\s+(\d+)\s+decimal/i.exec(rules);digits=found?Number(found[1]):null;}
    if(!Number.isInteger(digits)||digits<0||digits>8)digits=null;
    return {id:m.ticker,event,series,asset:series.slice(2,-3),title:String((!(strike>0)&&m.yes_sub_title?(m.yes_sub_title+' · '+(m.title||series)):m.title)||series).replace(/(?:price|yield) up in next 15 mins\??/i,'').trim(),open,close,strike:strike>0?strike:null,comparison:m.strike_type,method,ruleMethod,digits,quoteAt:at,yesAsk:number(m.yes_ask_dollars),noAsk:number(m.no_ask_dollars),yesBid:number(m.yes_bid_dollars),noBid:number(m.no_bid_dollars),yesBidSize:number(m.yes_bid_size_fp),noBidSize:number(m.no_bid_size_fp),...activity(m,at),url:'https://kalshi.com/markets/'+series.toLowerCase()+'/'+series.toLowerCase()+'/'+event.toLowerCase()};
  }
  function offers(m,now=Date.now()) {
    if(!m||now<m.open||m.close<=now)return [];
    return ['yes','no'].filter(side=>m[side+'Ask']>0&&m[side+'Ask']<=1).map(side=>({side,ask:m[side+'Ask']}));
  }
  const favoriteKey=m=>{const series=m?.series||m?.event?.split('-')[0];return !isCoinRace(m)&&/^KX[A-Z0-9]+15M$/.test(series||'')?series:null;};
  function displayHistory(points,limit=240,knownGaps){
    limit=Math.max(4,Math.min(240,Math.floor(limit)||240));
    const gaps=knownGaps||points.slice(1).flatMap((p,i)=>p[0]-points[i][0]>5000?[[points[i][0],p[0]]]:[]);
    if(points.length<=limit)return {historyPoints:points,historyGaps:gaps};
    const chosen=[points[0],points.at(-1)],step=Math.ceil(points.length/Math.floor((limit-2)/2));
    for(let i=0;i<points.length;i+=step){const bucket=points.slice(i,i+step);chosen.push(bucket.reduce((a,b)=>a[1]<b[1]?a:b),bucket.reduce((a,b)=>a[1]>b[1]?a:b));}
    return {historyPoints:[...new Map(chosen.map(p=>[p[0],p])).values()].sort((a,b)=>a[0]-b[0]),historyGaps:gaps};
  }
  function chart(m,payload,receivedAt) {
    const live=payload?.live_data,d=live?.details;
    if(!d||d.event_ticker!==m.event||live.is_historical===true||!['crypto','commodity'].includes(live.type))return null;
    if(live.type==='crypto'&&(d.coin!==m.asset||m.method&&m.method!=='average60'||d.maturity_ts_ms!==m.close))return null;
    if(live.type==='commodity'&&(d.asset!==(assetAliases[m.asset]||m.asset)||d.cadence!=='15min'||m.method&&m.method!=='close'))return null;
    if(!Array.isArray(d.timeseries)||d.timeseries.length>10000)return null;
    const points=new Map();let conflict=false;
    for(const p of d.timeseries){const t=number(p?.t),v=number(p?.v);if(t===null||v===null||v<=0||!Number.isInteger(t)||t>receivedAt+3000||t>=m.close)continue;
      if(t<receivedAt-3600000)continue;if(points.has(t)&&points.get(t)!==v)conflict=true;points.set(t,v);
    }
    if(conflict)return null;
    const history=[...points].sort((a,b)=>a[0]-b[0]),display=displayHistory(history);
    return {event:m.event,method:live.type==='crypto'?'average60':'close',kind:live.type,receivedAt,historyWindow:3600000,points:history.filter(p=>p[0]>=receivedAt-1800000).slice(-1801),...display,...(globalThis.MatchdayFifteenIndicators?{indicatorPoints:MatchdayFifteenIndicators.minuteCloses(history),indicatorGaps:display.historyGaps}:{}),source:'Kalshi asset chart'};
  }
  // A zero-drift forecast of the chart's settlement statistic, not contract odds.
  // Crypto's native chart is already the trailing-60-second index average: do
  // not average it a second time or pretend these are raw tick-level RTI prices.
  const cdf=z=>{const t=1/(1+.2316419*Math.abs(z)),density=.3989422804014327*Math.exp(-z*z/2),p=1-density*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return z<0?1-p:p;};
  function logGamma(z){const p=[676.5203681218851,-1259.1392167224028,771.3234287776531,-176.6150291621406,12.507343278686905,-.13857109526572012,9.984369578019572e-6,1.5056327351493116e-7];if(z<.5)return Math.log(Math.PI)-Math.log(Math.sin(Math.PI*z))-logGamma(1-z);z--;let x=.9999999999998099;for(let i=0;i<p.length;i++)x+=p[i]/(z+i+1);const t=z+p.length-.5;return .9189385332046727+(z+.5)*Math.log(t)-t+Math.log(x);}
  function betaFraction(a,b,x){let c=1,d=1-(a+b)*x/(a+1);d=1/(Math.abs(d)<1e-30?1e-30:d);let h=d;for(let m=1;m<=150;m++){const k=2*m;for(const [i,aa] of [m*(b-m)*x/((a+k-1)*(a+k)),-(a+m)*(a+b+m)*x/((a+k)*(a+k+1))].entries()){d=1+aa*d;if(Math.abs(d)<1e-30)d=1e-30;c=1+aa/c;if(Math.abs(c)<1e-30)c=1e-30;d=1/d;const delta=d*c;h*=delta;if(i===1&&Math.abs(delta-1)<3e-12)return h;}}return h;}
  function beta(x,a,b){if(x<=0)return 0;if(x>=1)return 1;const f=Math.exp(logGamma(a+b)-logGamma(a)-logGamma(b)+a*Math.log(x)+b*Math.log1p(-x));return x<(a+1)/(a+b+2)?f*betaFraction(a,b,x)/a:1-f*betaFraction(b,a,1-x)/b;}
  function student(z,df){if(z===0)return .5;const tail=.5*beta(df/(df+z*z),df/2,.5);return z>0?1-tail:tail;}
  // Final-minute crypto settlements include already observed raw RTI values.
  // Their remaining mean is conditional on the current raw index, not the
  // trailing average's current level. Fade in over the preceding minute to
  // avoid a formula-only jump at 60 seconds; never smooth adverse live inputs.
  // Keep the existing uncertainty as a floor.
  function settlementEstimate(m,base,raw,now=Date.now()) {
    if(!base?.ok||m?.method!=='average60'||base.horizon>=120&&m.close-now>60000)return base;
    const evidence={version:'final-minute-average-1',applied:false,ready:false,baselineYes:base.yes,baselineSigma:base.predictiveSigma};
    const unavailable=()=>base.horizon>60&&m.close-now>60000?base:{...base,settlement:evidence};
    if(!Number.isInteger(base.horizon)||base.horizon<1||base.horizon>=120||!raw||raw.asset!==m.asset||raw.source!=='Kalshi CF raw index'||raw.at!==base.at||!Number.isFinite(raw.observedAt)||raw.observedAt<raw.at||raw.observedAt>now||now-raw.at>12000||!Number.isFinite(raw.value)||raw.value<=0||!Array.isArray(raw.tail)||raw.tail.length<60||raw.tail.length>61)return unavailable();
    const tail=raw.tail;
    if(tail.some((p,i)=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||!Number.isInteger(p[0])||p[0]>raw.at||raw.at-p[0]>60000||p[1]<=0||i&&p[0]-tail[i-1][0]!==1000)||tail.at(-1)[0]!==raw.at||tail.at(-1)[1]!==raw.value)return unavailable();
    const vols=(raw.volatility||[]).filter(v=>[60,300,1800].includes(v.seconds)&&Number.isInteger(v.count)&&v.count>=Math.min(v.seconds*.5,600)&&v.count<=v.seconds&&Number.isFinite(v.rms)&&v.rms>=0);
    if(!vols.length||!(base.predictiveSigma>0)||!(base.effective>=1)||!(base.df>=1))return unavailable();
    const h=base.horizon,lookup=new Map(tail);let knownSum=0,known=0,varianceWeight=0;
    // Exact exclusive-end settlement window [close-60s, close).
    for(let second=h-60;second<h;second++)if(second<=0){const value=lookup.get(raw.at+second*1000);if(!Number.isFinite(value))return unavailable();knownSum+=value;known++;}
    for(let step=1;step<h;step++)varianceWeight+=(Math.min(60,h-step)/60)**2;
    const center=(knownSum+(60-known)*raw.value)/60,perSecondSigma=Math.max(...vols.map(v=>v.rms));
    const volatility=base.forecastSettings?.volatility??1;
    const transition=Math.max(0,Math.min(1,(120-h)/60)),rawSigma=perSecondSigma*Math.sqrt(varianceWeight)*Math.sqrt(1+1/base.effective)*volatility;
    const predictiveSigma=base.predictiveSigma+transition*(Math.max(base.predictiveSigma,rawSigma)-base.predictiveSigma),forecastMean=base.value+transition*(center-base.value);
    const tick=10**-m.digits,boundary=m.strike+(['greater','less_or_equal'].includes(m.comparison)?tick/2:-tick/2);
    const above=student((forecastMean-boundary)/predictiveSigma,base.df),yes=['less','less_or_equal'].includes(m.comparison)?1-above:above;
    const temperature=base.forecastSettings?.temperature??1,adjusted=temperature===1?yes:1/(1+Math.exp(-Math.log(yes/(1-yes))/temperature));
    return {...base,yes:Math.max(.005,Math.min(.995,adjusted)),predictiveSigma,settlement:{...evidence,applied:true,ready:true,rawAt:raw.at,observedAt:raw.observedAt,rawValue:raw.value,knownSamples:known,knownSum,futureSamples:60-known,conditionalMean:center,forecastMean,transition,perSecondSigma,varianceWeight,volatility:vols.map(v=>({...v}))}};
  }
  const estimateCache=new WeakMap();
  function estimate(m,c,now=Date.now()) {
    const controls=globalThis.MatchdayForecastControls,config=controls?.get('fifteen')||{volatility:1,temperature:1},version=controls?.version(VERSION,'fifteen')||VERSION;
    const fail=reason=>({ok:false,reason,version});
    if(!m?.method||!['greater_or_equal','greater','less','less_or_equal'].includes(m.comparison)||m.strike===null||m.digits===null)return fail('Settlement rule unavailable');
    if(!c||c.event!==m.event||c.method!==m.method||!Array.isArray(c.points))return fail('Asset data unavailable');
    const points=c.points.filter(p=>p[0]<=now),last=points.at(-1);if(!last||now-last[0]<0||now-last[0]>12000||now-c.receivedAt<0||now-c.receivedAt>15000)return fail('Asset data delayed');
    const horizon=(m.close-last[0])/1000;if(horizon<=0||m.close<=now||now<m.open)return fail('Round closed');
    const cacheKey=[m.event,m.method,m.comparison,m.strike,m.digits,m.open,m.close,last[0],last[1],points.length,version,Number(m.close-now<=60000),c.rawIndex?.at,c.rawIndex?.value].join('|'),cached=estimateCache.get(c);
    if(cached?.key===cacheKey)return cached.result;
    const recent=points.filter(p=>p[0]>=last[0]-1800000);if(recent.length<600||last[0]-recent[0][0]<600000)return fail('Gathering price history');
    const latest=recent.filter(p=>p[0]>=last[0]-600000);for(let i=1;i<latest.length;i++)if(latest[i][0]-latest[i-1][0]>5000)return fail('Price history has gaps');
    const lag=Math.max(1,Math.ceil(horizon)),returns=[];let j=0;
    for(let i=0;i<recent.length;i+=10){const p=recent[i],target=p[0]-lag*1000;while(j+1<i&&recent[j+1][0]<=target)j++;if(target-recent[j][0]>=0&&target-recent[j][0]<=2000)returns.push({at:p[0],delta:p[1]-recent[j][1]});}
    if(returns.length<30)return fail('Gathering price history');
    // Zero-drift uncertainty must include the size of directional moves,
    // not subtract their average and mistake a smooth trend for low risk.
    const rms=rs=>rs.length?Math.sqrt(rs.reduce((sum,r)=>sum+r.delta*r.delta,0)/rs.length):0;
    const sigma=Math.max(rms(returns),rms(returns.filter(r=>r.at>=last[0]-600000))),tick=10**-m.digits;
    if(!Number.isFinite(sigma)||sigma<tick*.1||returns.every(r=>r.delta===0))return fail('Not enough price movement');
    // Dense overlapping chart points are not independent observations. A
    // predictive Student distribution widens tails when little horizon-length
    // history is available. This remains an uncalibrated model, not a guarantee.
    const effective=Math.max(1,Math.floor((last[0]-recent[0][0])/lag/1000)),df=Math.max(1,effective-1);
    const predictiveSigma=Math.max(sigma,tick/2)*Math.sqrt(1+1/effective)*config.volatility;
    const boundary=m.strike+(['greater','less_or_equal'].includes(m.comparison)?tick/2:-tick/2);
    const above=student((last[1]-boundary)/predictiveSigma,df),yes=['less','less_or_equal'].includes(m.comparison)?1-above:above;
    const sd=rs=>{if(rs.length<20)return 0;const mean=rs.reduce((sum,r)=>sum+r.delta,0)/rs.length;return Math.sqrt(rs.reduce((sum,r)=>sum+(r.delta-mean)**2,0)/(rs.length-1));},oldSigma=Math.max(sd(returns),sd(returns.filter(r=>r.at>=last[0]-600000))),oldAbove=cdf((last[1]-boundary)/Math.max(oldSigma,tick/2)),baselineYes=['less','less_or_equal'].includes(m.comparison)?1-oldAbove:oldAbove;
    const adjusted=controls?controls.probability(yes,config.temperature):yes;
    const result={ok:true,baselineYes:Math.max(.005,Math.min(.995,baselineYes)),yes:Math.max(.005,Math.min(.995,adjusted)),value:last[1],at:last[0],sigma,predictiveSigma,effective,df,horizon,observations:returns.length,calibrated:false,version,...(controls?.custom('fifteen')?{forecastSettings:{...config}}:{}),source:c.source};
    const settled=settlementEstimate(m,result,c.rawIndex,now);estimateCache.set(c,{key:cacheKey,result:settled});return settled;
  }
  function assess(m,c,now=Date.now(),model=estimate(m,c,now)) {
    const fresh=now-m.quoteAt>=0&&now-m.quoteAt<=12000;
    const available=offers(m,now);if(!available.length&&m.open<=now&&m.close>now)available.push({side:'yes',ask:null});
    return available.map(offer=>{const probability=model.ok?(offer.side==='yes'?model.yes:1-model.yes):null;
      const direction=['less','less_or_equal'].includes(m.comparison)?-1:1,sideDirection=offer.side==='yes'?direction:-direction;
      const agrees=model.settlement?.ready!==false&&fresh&&offer.ask!==null&&model.ok&&probability>offer.ask&&sideDirection*((model.settlement?.forecastMean??model.value)-m.strike)>0;
      const late=m.close-now<=120000&&offer.ask>=.92-1e-9&&offer.ask<=.99+1e-9;
      // Screening thresholds, not fitted probabilities or a claim of net edge.
      const gap=probability===null||offer.ask===null?null:probability-offer.ask;
      const value=agrees&&probability>=.85&&gap>=.05-1e-9;
      const early=agrees&&probability>=.95&&gap>=.03-1e-9,blue=agrees&&(early||late||value&&m.close-now<=120000);
      return {...offer,probability,model,fresh,late,early,gap,agrees,supported:agrees&&(late||value||early),highlight:blue?'ready':value?'model':null};});
  }

  // Display/research watch flags only. These never qualify an entry or an exit.
  function priceWatch(m,c,now=Date.now(),model=estimate(m,c,now)) {
    if(!Number.isFinite(m?.open)||!Number.isFinite(m?.close)||m.open>now||m.close<=now||isCoinRace(m)||!model.ok||!Number.isFinite(model.yes)||model.yes<0||model.yes>1||!Number.isFinite(model.at)||model.at>now||now-model.at>12000)return null;
    return assess(m,c,now,model).filter(a=>a.fresh&&Number.isFinite(a.probability)&&a.ask>=.85-1e-9&&a.ask<=1&&a.probability<=.30+1e-9)
      .map(a=>({side:a.side,color:a.probability<.20-1e-9?'red':'orange',ask:a.ask,probability:a.probability,version:globalThis.MatchdayForecastControls?.version(WATCH_VERSION,'fifteen')||WATCH_VERSION}))
      .sort((a,b)=>Number(b.color==='red')-Number(a.color==='red')||a.probability-b.probability)[0]||null;
  }
  function advancePriceWatch(old,candidate,now,sourceAt,quoteAt) {
    if(!candidate)return {count:0};
    const same=old?.version===candidate.version&&old.side===candidate.side&&old.color===candidate.color&&old.at<=now&&now-old.at<=65000;
    if(same&&(old.sourceAt===sourceAt||old.quoteAt===quoteAt))return old;
    return {...candidate,count:same?Math.min(2,old.count+1):1,at:now,sourceAt,quoteAt};
  }

  function create({fetch:request,storage,now=Date.now}) {
    let cache={},cooldown=0,requests=[],failures={},write=Promise.resolve(),nextRequestAt=0,pacingMs=200,lastLimitedAt=0,readResumeAt=0;let cacheRevision=0,persistedRevision=0,cacheWrites=Promise.resolve();const flights=new Map(),reads=new Map();
    let lastBoard=null,streaming=false,quotePollAt=0,cryptoSample=null;let indicatorHistory;const rawSummaries=new Map(),rawOverlays=new WeakMap();const quotes=new Map(),stagedQuotes=new Map(),values=new Map(),rawValues=new Map(),overlays=new WeakMap(),marketStates=new Map();
    function mergeStates(states=[]){if(!Array.isArray(states))return;for(const s of states){
      if(!s||!valid(s.id)||!valid(s.event)||!s.id.startsWith(s.event+'-')||!Number.isFinite(s.at)||s.at>now()||!Number.isFinite(s.open)||s.close-s.open!==900000||s.close<=now()||typeof s.available!=='boolean')continue;
      const known=marketStates.get(s.id)||lastBoard?.rows.find(r=>r.market.id===s.id)?.market;if(known&&(known.event!==s.event||known.open!==s.open||known.close!==s.close))continue;
      const old=marketStates.get(s.id);if(old&&(old.at>s.at||old.at===s.at&&!old.available&&s.available))continue;
      if(!old||JSON.stringify(old)!==JSON.stringify(s)){marketStates.set(s.id,s);cacheRevision++;}
    }for(const [id,s] of marketStates)if(s.close<=now())marketStates.delete(id);if(marketStates.size>80)for(const s of [...marketStates.values()].sort((a,b)=>a.at-b.at).slice(0,marketStates.size-80))marketStates.delete(s.id);}
    const fresh=t=>Number.isFinite(t)&&now()>=t&&now()-t<=12000;
    const timely=t=>Number.isFinite(t)&&t<=now()+1000&&now()-t<=12000;
    function flushQuote(id){const q=stagedQuotes.get(id);if(q&&q.quoteAt<=now()){if(q.quoteAt>(quotes.get(id)?.quoteAt||0))quotes.set(id,q);stagedQuotes.delete(id);}}
    function rawIndex(asset,time=now()){
      const all=rawValues.get(asset),last=all?.findLast(p=>p[0]<=time);if(!last||!fresh(last[0]))return null;
      const cached=rawSummaries.get(asset);if(cached?.points===all&&cached.at===last[0])return cached.value;
      const points=all.filter(p=>p[0]<=time),end=points.at(-1);if(!end||!fresh(end[0]))return null;
      const returns=[];for(let i=1;i<points.length;i++){const dt=points[i][0]-points[i-1][0];if(dt===1000)returns.push({at:points[i][0],delta:points[i][1]-points[i-1][1]});}
      const value={asset,source:'Kalshi CF raw index',at:end[0],observedAt:end[2]??time,value:end[1],tail:points.slice(-61).map(p=>p.slice(0,2)),volatility:[60,300,1800].map(seconds=>{const a=returns.filter(r=>r.at>end[0]-seconds*1000);return {seconds,count:a.length,rms:a.length?Math.sqrt(a.reduce((s,r)=>s+r.delta*r.delta,0)/a.length):null};})};
      rawSummaries.set(asset,{points:all,at:end[0],value});return value;
    }
    function overlay(row){
      let {market:m,chart:c}=row;flushQuote(m.id);const q=quotes.get(m.id);if(q&&fresh(q.quoteAt)&&q.quoteAt>m.quoteAt)m={...m,...q};
      const state=marketStates.get(m.id);if(state&&state.event===m.event&&state.open===m.open&&state.close===m.close)m={...m,available:state.available,marketStatus:state.status,availabilityAt:state.at};
      const ticks=values.get(m.asset),eligible=ticks?.filter(p=>p[0]<=now()),last=eligible?.at(-1);
      if(m.method==='average60'&&c?.method==='average60'&&c.event===m.event&&last&&fresh(last[0])&&last[0]>c.points.at(-1)?.[0]){
        const old=overlays.get(c);if(old?.ticks===ticks&&old.lastAt===last[0])c=old.chart;
        else {const base=c,end=c.points.at(-1)[0],tail=eligible.filter(p=>p[0]>end&&p[0]<m.close).map(p=>p.slice(0,2)),points=[...c.points,...tail].filter(p=>p[0]>=now()-1800000).slice(-1801);
          const history=[...new Map([...(c.historyPoints||c.points),...c.points,...tail].map(p=>[p[0],p])).values()].filter(p=>p[0]>=now()-3600000).sort((a,b)=>a[0]-b[0]);
          const gaps=[...(c.historyGaps||displayHistory(c.points).historyGaps),...displayHistory([c.points.at(-1),...tail]).historyGaps].filter(g=>g[1]>=now()-3600000);
          c={...c,points,...displayHistory(history,240,gaps),...(globalThis.MatchdayFifteenIndicators?{indicatorPoints:MatchdayFifteenIndicators.minuteCloses([...(c.indicatorPoints||[]),...tail]),indicatorGaps:[...(c.indicatorGaps||c.historyGaps||[]),...displayHistory([c.points.at(-1),...tail]).historyGaps]}:{}),receivedAt:Math.max(c.receivedAt,last[2]),source:'Kalshi live CF average'};overlays.set(base,{ticks,lastAt:last[0],chart:c});}
      }
      c=indicatorHistory?.attach(m,c)||c;
      const raw=m.method==='average60'?rawIndex(m.asset):null;if(c&&raw){const previous=rawOverlays.get(c);if(previous?.raw===raw)c=previous.chart;else{const base=c;c={...c,rawIndex:raw};rawOverlays.set(base,{raw,chart:c});}}
      return {...row,market:m,chart:c};
    }
    // Recorder-only inputs: never alter chart estimates, highlights or orders.
    function researchBoard(board){
      const time=now(),summaries=new Map(),btc=(board?.rows||[]).find(r=>r.market?.asset==='BTC'&&r.market.method==='average60');
      return {...board,rows:(board?.rows||[]).map(row=>{
        const m=row.market;if(m.method!=='average60')return row;
        if(m.asset!=='BTC'&&btc?.market.open===m.open&&btc?.market.close===m.close&&btc.chart)row={...row,btcReference:{market:btc.market,chart:btc.chart}};
        if(!summaries.has(m.asset))summaries.set(m.asset,rawIndex(m.asset,time));
        const raw=summaries.get(m.asset);return raw?{...row,rawIndex:raw}:row;
      })};
    }
    function snapshot(){if(!lastBoard)return null;return {...lastBoard,rows:lastBoard.rows.filter(r=>r.market.close>now()).map(overlay),streaming};}
    function ingest(message){
      if(!lastBoard)return false;const d=message?.msg,time=now();if(!d)return false;
      if(message.type==='ticker'){
        const row=lastBoard.rows.find(r=>r.market.id===d.market_ticker&&r.market.open<=time&&r.market.close>time);if(!row)return false;
        const at=number(d.ts_ms)??(number(d.ts)!==null?number(d.ts)*1000:null),bid=number(d.yes_bid_dollars),ask=number(d.yes_ask_dollars);
        flushQuote(d.market_ticker);
        if(!timely(at)||bid===null||ask===null||bid<0||ask>1||bid>ask||at<=Math.max(row.market.quoteAt,quotes.get(d.market_ticker)?.quoteAt||0,stagedQuotes.get(d.market_ticker)?.quoteAt||0))return false;
        (at>time?stagedQuotes:quotes).set(d.market_ticker,{quoteAt:at,yesBid:bid,yesAsk:ask,noBid:1-ask,noAsk:1-bid,yesBidSize:number(d.yes_bid_size_fp),noBidSize:number(d.yes_ask_size_fp),...activity(d,at,quotes.get(d.market_ticker)||row.market)});
      }else if(message.type==='cfbenchmarks_value'){
        const indices=globalThis.MatchdayFifteenStream?.indices||{},asset=Object.keys(indices).find(k=>indices[k]===d.index_id);if(!asset||!lastBoard.rows.some(r=>r.market.asset===asset&&r.market.method==='average60'&&r.market.close>time))return false;
        let raw;try{raw=JSON.parse(d.data);}catch{return false;}
        const at=number(raw.time),value=number(d.avg_60s_data?.value),window=d.avg_60s_data;
        cryptoSample={asset,type:raw.type,identity:raw.id===d.index_id,age:at===null?null:time-at,size:window?.window_size,span:number(window?.window_end_ts_exclusive)-number(window?.window_start_ts_ms),endOffset:number(window?.window_end_ts_exclusive)-at};
        if(raw.type!=='value'||raw.id!==d.index_id||!timely(at)||value===null||value<=0||number(window.window_end_ts_exclusive)!==at||number(window.window_start_ts_ms)!==at-60000||number(window.window_size)!==60)return false;
        const old=values.get(asset)||[];if(at<=(old.at(-1)?.[0]||0))return false;
        values.set(asset,[...old,[at,value,time]].filter(p=>p[0]>=time-3600000).slice(-3601));
        const spot=number(raw.value);if(spot!==null&&spot>0){const prior=rawValues.get(asset)||[];if(at>(prior.at(-1)?.[0]||0))rawValues.set(asset,[...prior,[at,spot,time]].filter(p=>p[0]>=time-1800000).slice(-1801));}
      }else return false;
      for(const [id] of quotes)if(!lastBoard.rows.some(r=>r.market.id===id&&r.market.close>time))quotes.delete(id);
      return true;
    }
    const ready=storage.get(['matchdayFifteenCache','matchdayFifteenLimits','matchdayFifteenIndicatorHistory']).then(s=>{indicatorHistory=globalThis.MatchdayFifteenIndicators?.history({storage,now,initial:s.matchdayFifteenIndicatorHistory});if(s.matchdayFifteenCache?.schema===1){cache=s.matchdayFifteenCache.entries||{};mergeStates(s.matchdayFifteenCache.availability||[]);persistedRevision=cacheRevision;}const v=s.matchdayFifteenLimits;if(v?.schema===1){cooldown=v.cooldown||0;requests=v.requests||[];failures=v.failures||{};pacingMs=Math.max(200,Math.min(2000,v.pacingMs||200));lastLimitedAt=v.lastLimitedAt||0;readResumeAt=v.readResumeAt||0;}}).catch(()=>{});
    const limits=()=>{for(const k of Object.keys(failures))if(failures[k]<=now())delete failures[k];write=write.catch(()=>{}).then(()=>storage.set({matchdayFifteenLimits:{schema:1,cooldown,requests:[...requests],failures:{...failures},pacingMs,lastLimitedAt,readResumeAt}}));return write.catch(()=>{});};
    const persist=()=>{
      cacheWrites=cacheWrites.catch(()=>{}).then(async()=>{
        if(cacheRevision===persistedRevision)return;
        const keys=Object.keys(cache).sort((a,b)=>cache[a].at-cache[b].at);while(keys.length>96)delete cache[keys.shift()];
        for(const [id,s] of marketStates)if(s.close<=now())marketStates.delete(id);const states=[...marketStates.values()].sort((a,b)=>b.at-a.at).slice(0,80);
        const saved={...cache};let size=(JSON.stringify(saved).length+JSON.stringify(states).length)*2;
        while(keys.length>64||size>1000000){const k=keys.shift();if(!k)break;size-=(k.length+JSON.stringify(saved[k]).length)*2;delete saved[k];}
        const revision=cacheRevision;await storage.set({matchdayFifteenCache:{schema:1,entries:saved,availability:states}});persistedRevision=revision;
      });return cacheWrites.catch(()=>{});
    };
    async function resource(key,path,ttl,parse,keep=true){
      await ready;const old=cache[key];if(old&&now()>=old.at&&now()-old.at<ttl)return old;
      if(flights.has(key))return flights.get(key);
      const task=(async()=>{
        if(now()<cooldown)throw Error('Price feed rate-limited; retrying shortly');if(now()<readResumeAt||now()<(failures[key]||0))throw Error('Price feed retry pending');
        requests=requests.filter(t=>now()-t>=0&&now()-t<60000);if(requests.length>=480)throw Error('Matchday scan limit reached; retrying shortly');requests.push(now());const delay=Math.max(0,nextRequestAt-now());nextRequestAt=Math.max(now(),nextRequestAt)+pacingMs;await limits();if(delay)await new Promise(resolve=>setTimeout(resolve,delay));if(now()<cooldown)throw Error('Price feed rate-limited; retrying shortly');if(now()<readResumeAt)throw Error('Price feed retry pending');
        try{const r=await request(BASE+path,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)});
          if(r.status===429){pacingMs=Math.min(2000,Math.max(400,pacingMs*2));lastLimitedAt=now();const retry=r.headers?.get('Retry-After'),s=Number(retry);cooldown=now()+Math.max(15000,retry&&Number.isFinite(s)?s*1000:Date.parse(retry)-now()||60000);await limits();}
          if(!r.ok)throw Error(r.status===429?'Price feed rate-limited; retrying shortly':'Price feed temporarily unavailable ('+r.status+')');
          const remaining=number(r.headers?.get('X-RateLimit-Remaining')),capacity=number(r.headers?.get('X-RateLimit-Limit')),reset=number(r.headers?.get('X-RateLimit-Reset'));if(remaining!==null&&capacity>0&&reset>0&&remaining<capacity*.2)readResumeAt=Math.max(readResumeAt,now()+reset*1000);if(now()<readResumeAt){nextRequestAt=Math.max(nextRequestAt,readResumeAt);await limits();}
          if(lastLimitedAt&&now()-lastLimitedAt>300000&&pacingMs>200){pacingMs=Math.max(200,pacingMs/2);lastLimitedAt=now();}
          const received=now(),date=Date.parse(r.headers?.get('Date')),age=number(r.headers?.get('Age')),at=Math.min(received,Number.isFinite(date)?date:received,age!==null?received-age*1000:received);
          const entry={at,data:parse(await r.json(),at)};if(keep){cache[key]=entry;cacheRevision++;}delete failures[key];return entry;
        }catch(e){failures[key]=now()+15000;await limits();throw e;}
      })().finally(()=>flights.delete(key));flights.set(key,task);return task;
    }
    function eventAt(series,time){
      const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'2-digit',month:'short',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(time),p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return series+'-'+p.year+p.month.toUpperCase()+p.day+p.hour+p.minute;
    }
    function warmIndicators(m,c){
      if(!indicatorHistory||!c||!indicatorHistory.needs(m,c)||!/^KX[A-Z0-9]+15M$/.test(m.series||'')||m.event!==eventAt(m.series,m.close))return;
      const close=m.close-3600000,event=eventAt(m.series,close);indicatorHistory.attempted(m,c);
      // One cached prior-round lead-in; never wait for it to refresh the board.
      resource('indicator-warmup:'+event,'/live_data/events/'+encodeURIComponent(event)+'?range=1h',86400000,(payload,at)=>{
        const live=payload?.live_data,d=live?.details,bounded=live?.type==='commodity'&&live.is_historical!==false&&Number.isFinite(d?.start_ms)&&Number.isFinite(d?.end_ms)&&d.start_ms<d.end_ms&&d.end_ms<=close;
        if(!(live?.is_historical===true||bounded)||close>at)throw Error('Historical indicator identity unavailable');
        const old=chart({...m,event,close,method:c.method},{...payload,live_data:{...payload.live_data,is_historical:false}},close+1);
        if(!old?.indicatorPoints?.length||old.indicatorPoints.at(-1)[0]>close)throw Error('Historical indicator coverage unavailable');
        return {method:c.method,indicatorPoints:old.indicatorPoints,indicatorGaps:old.indicatorGaps};
      },false).then(entry=>indicatorHistory.merge(m,entry.data)).catch(()=>{});
    }
    async function read(options={}){
      await ready;const focus=Array.isArray(options.tickers)?new Set(options.tickers.filter(valid)):null,key=focus?[...focus].sort().join(','):'all';if(reads.has(key))return reads.get(key);
      const flight=(async()=>{
        const time=now(),round=Math.floor(time/900000),end=(round+1)*900000,late=end-time<=120000,found=[];let cursor='',partial=false;
        for(let page=0;page<5;page++){
          const params=new URLSearchParams({min_close_ts:String(Math.floor(time/1000)),max_close_ts:String(Math.floor(end/1000)),limit:'1000',mve_filter:'exclude',...(cursor?{cursor}:{})});
          const quick=streaming||fresh(quotePollAt)&&lastBoard?.rows.length&&lastBoard.rows.every(r=>r.market.strike>0);
          const r=await resource('window:'+round+':'+cursor,'/markets?'+params,quick?30000:5000,(d,at)=>{if(typeof(d.cursor??'')!=='string')throw Error('Incomplete market list');return {...quoteResponse(d,at),cursor:d.cursor||''};});
          mergeStates(r.data.availability);if(r.data.incomplete)partial=true;
          if(!quick&&late&&now()-r.at>12000)throw Error('Quotes delayed');
          found.push(...r.data.markets);if(!r.data.cursor)break;if(cursor===r.data.cursor||page===4){partial=true;break;}cursor=r.data.cursor;
        }
        const markets=[...new Map(found.map(m=>[m.id,m])).values()].filter(m=>m.open<=now()&&m.close>now()),candidates=markets,rows=[];let index=0;
        const activeIds=new Set(markets.map(m=>m.id));for(const map of [quotes,stagedQuotes])for(const [id] of map)if(!activeIds.has(id))map.delete(id);
        async function worker(){while(index<candidates.length){
          const m=candidates[index++];let c=null,resolved=m;
          const proof=(!focus||focus.has(m.id))&&!m.method&&m.ruleMethod==='close'?resource('series:'+m.series,'/series/'+encodeURIComponent(m.series),86400000,d=>{
            const series=d.series;if(series?.ticker!==m.series||series.frequency!=='fifteen_min'||!Array.isArray(series.settlement_sources))throw Error('Settlement source identity unavailable');
            const pyth=series.settlement_sources.some(source=>{try{const u=new URL(source.url);return /^Pyth\b/i.test(source.name)&&u.protocol==='https:'&&u.hostname==='app.pyth.com';}catch{return false;}});
            return {method:pyth?'close':null};
          }).catch(()=>null):null;
          try{
            if(focus&&!focus.has(m.id)||m.strike===null)throw Error('Unfocused or unsupported asset chart');
            const live=overlay({market:m,chart:cache['chart:'+m.event]?.data}).chart;
            // A fresh stream tail can follow a reconnect/warmup gap. Repair the
            // missing chart interval through the existing cached REST resource.
            const tail=live?.points.filter(p=>p[0]>=live.points.at(-1)[0]-600000);
            const continuous=tail?.every((p,i)=>!i||p[0]-tail[i-1][0]<=5000);
            if(live&&continuous&&fresh(live.points.at(-1)?.[0])&&now()-live.points[0][0]>=600000&&live.source==='Kalshi live CF average'&&live.historyWindow===3600000&&live.historyPoints?.length>1)c=live;
            else {const r=await resource('chart:'+m.event,'/live_data/events/'+encodeURIComponent(m.event)+'?range=1h',5000,(d,at)=>{const value=chart(m,d,at);if(!value?.points.length)throw Error('Asset chart update incomplete');return value;});c=r.data;}
          }catch{c=cache['chart:'+m.event]?.data||null;}
          const source=await proof;if(source?.data?.method&&source.data.method===m.ruleMethod)resolved={...m,method:m.ruleMethod};
          if(c){indicatorHistory?.merge(resolved,c);warmIndicators(resolved,c);}
          rows.push(overlay({market:resolved,chart:c}));
        }}
        await Promise.all(Array.from({length:Math.min(4,candidates.length)},worker));
        // A slow chart batch must not publish the quotes captured at its start.
        // Refill only expired quotes, preserving their actual source timestamps.
        const expired=rows.filter(r=>now()-r.market.quoteAt>8000).slice(0,50);
        if(expired.length){
          const ids=expired.map(r=>r.market.id).sort(),key='quotes:'+ids.join(',');
          try{const fresh=await resource(key,'/markets?'+new URLSearchParams({tickers:ids.join(','),limit:'1000'}),5000,quoteResponse);mergeStates(fresh.data.availability?.filter(s=>ids.includes(s.id)));
            const quotes=new Map((Array.isArray(fresh.data)?fresh.data:fresh.data.markets).map(m=>[m.id,m]));for(const row of expired){const m=quotes.get(row.market.id);if(m?.event===row.market.event&&m.open===row.market.open&&m.close===row.market.close)row.market={...m,method:m.method||m.ruleMethod===row.market.ruleMethod&&row.market.method||null};}
          }catch{}
        }
        lastBoard={rows,markets:markets.length,nextClose:markets.length?Math.min(...markets.map(m=>m.close)):end,checkedAt:now(),partial,discoveryComplete:!partial};return snapshot();
      })().finally(async()=>{await persist();reads.delete(key);});reads.set(key,flight);return flight;
    }
    function confirmed(m,at){const settledAt=Date.parse(m.settlement_ts),terminal=m.status==='settled'||m.status==='finalized'&&Number.isFinite(settledAt)&&settledAt<=at;return {ticker:m.ticker,status:m.status,result:terminal&&['yes','no'].includes(m.result)?m.result:null,settledAt:Number.isFinite(settledAt)?settledAt:null,at,...(number(m.expiration_value)!==null?{expirationValue:number(m.expiration_value)}:{})};}
    async function refreshQuotes(){
      await ready;if(!lastBoard)return null;
      const current=snapshot(),ids=current.rows.map(r=>r.market.id).sort().slice(0,50);if(!ids.length)return current;
      // Streaming prices need REST repair only when a market has gone quiet.
      const needed=streaming?ids.filter(id=>!quotes.has(id)||now()-quotes.get(id).quoteAt>8000):ids;if(!needed.length)return current;
      const key='quotes:'+needed.join(','),r=await resource(key,'/markets?'+new URLSearchParams({tickers:needed.join(','),limit:'1000'}),2000,quoteResponse);mergeStates(r.data.availability?.filter(s=>needed.includes(s.id)));
      for(const m of Array.isArray(r.data)?r.data:r.data.markets){const row=lastBoard.rows.find(r=>r.market.id===m.id);if(!row||m.event!==row.market.event||m.open!==row.market.open||m.close!==row.market.close||!fresh(m.quoteAt)||m.quoteAt<=(quotes.get(m.id)?.quoteAt||0))continue;quotes.set(m.id,Object.fromEntries(['quoteAt','yesAsk','noAsk','yesBid','noBid','yesBidSize','noBidSize'].map(k=>[k,m[k]])));}
      quotePollAt=r.at;await persist();return {...snapshot(),checkedAt:now()};
    }
    async function results(tickers){const ids=[...new Set(tickers)].filter(valid).sort().slice(0,50);if(!ids.length)return [];const r=await resource('results:'+ids.join(','),'/markets?'+new URLSearchParams({tickers:ids.join(','),limit:'1000'}),300000,(d,at)=>{if(!Array.isArray(d.markets))throw Error('Incomplete result batch');return d.markets.filter(m=>ids.includes(m.ticker)).map(m=>confirmed(m,at));});await persist();return r.data;}
    async function result(ticker){if(!valid(ticker))throw Error('Invalid result ticker');const r=await resource('result:'+ticker,'/markets/'+encodeURIComponent(ticker),300000,(d,at)=>{if(d.market?.ticker!==ticker)throw Error('Result identity mismatch');return confirmed(d.market,at);});await persist();return r.data;}
    async function book(ticker){if(!valid(ticker))throw Error('Invalid book ticker');const r=await resource('book:'+ticker,'/markets/'+encodeURIComponent(ticker)+'/orderbook?depth=1',5000,(d,at)=>{const result={ticker,at};for(const side of ['yes','no']){const levels=d.orderbook_fp?.[side+'_dollars'];if(!Array.isArray(levels))throw Error('Incomplete book');const parsed=levels.map(p=>{const price=number(p?.[0]),size=number(p?.[1]);if(price===null||price<=0||price>=1||size===null||size<=0)throw Error('Invalid bid');return [price,size];}).sort((a,b)=>a[0]-b[0]);const best=parsed.at(-1);result[side+'Bid']=best?.[0]??null;result[side+'BidSize']=best?.[1]??null;}return result;});await persist();return r.data;}
    return {read,refreshQuotes,result,results,book,ready,ingest,snapshot,researchBoard,setStreaming:value=>{streaming=value===true;},status:()=>({pacingMs,requestsLastMinute:requests.filter(t=>now()>=t&&now()-t<60000).length,cooldownUntil:cooldown,retrying:Object.values(failures).filter(t=>t>now()).length,cryptoSample})};
  }
  globalThis.MatchdayFifteen=Object.freeze({market,offers,chart,estimate,assess,priceWatch,advancePriceWatch,create,favoriteKey,isCoinRace,displayHistory,student,settlementEstimate,VERSION,WATCH_VERSION});
})();
