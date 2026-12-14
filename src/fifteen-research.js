(() => {
  'use strict';
  // Recorder-only measurements; the sidebar captures new blue events, never model inputs.
  const VERSION='motion-1',STEP=30000,finite=Number.isFinite;
  const SHADOW=Object.freeze({version:'momentum-shadow-1',modelVersion:'asset-distance-2',gain:.25,decaySeconds:30,maxSigmaShift:.5,frozenAt:1796019976000,futureOpenAtOrAfter:1796021100000,automaticPromotion:false});
  const SHADOW_PLAN=[SHADOW.version,SHADOW.modelVersion,SHADOW.gain,SHADOW.decaySeconds,SHADOW.maxSigmaShift,SHADOW.futureOpenAtOrAfter].join('|');
  const EMA_PLAN=Object.freeze({version:'ema-strike-1',modelVersion:'asset-distance-2',fastMinutes:9,slowMinutes:21,minWarmupSeconds:1260,slopeSeconds:60,frozenAt:1796073575000,futureOpenAtOrAfter:1796075100000,primaryStage:120,minWindows:100,minHourBlocks:24,minDays:3,minGroupWindows:30,automaticPromotion:false});
  const EMA_PLAN_KEY=Object.values(EMA_PLAN).join('|');
  const valid=m=>/^KX[A-Z0-9]+15M-[A-Z0-9-]+$/.test(m?.id||'')&&!m.raceCoin&&!m.id.startsWith('KXCRYPTOLEAD15M-')&&finite(m.open)&&m.close-m.open===900000&&finite(m.strike)&&m.strike>0&&Number.isInteger(m.digits)&&m.digits>=0&&m.digits<=8&&['greater','greater_or_equal','less','less_or_equal'].includes(m.comparison)&&['close','average60'].includes(m.method);
  function pointsOf(m,c,at){
    if(!valid(m)||at<m.open||at>=m.close||c?.event!==m.event||c?.method!==m.method||!finite(c.receivedAt)||c.receivedAt>at||at-c.receivedAt>15000||!Array.isArray(c.points)||c.points.length>10000)return null;
    const points=[];let previous=-Infinity;
    for(const p of c.points){
      if(!Array.isArray(p)||p.length!==2||!p.every(finite)||p[1]<=0||!Number.isInteger(p[0])||p[0]<=previous)return null;
      previous=p[0];if(p[0]<=at&&p[0]<m.close&&p[0]>=at-1800000)points.push(p);
    }
    const last=points.at(-1);return last&&at-last[0]<=12000?points:null;
  }
  const gap=points=>points.slice(1).reduce((n,p,i)=>Math.max(n,p[0]-points[i][0]),0);
  function window(points,end,seconds){
    const start=end-seconds*1000,before=points.filter(p=>p[0]<=start).at(-1);
    if(!before||start-before[0]>2000)return null;
    const part=points.filter(p=>p[0]>=before[0]&&p[0]<=end),last=part.at(-1);
    if(!last||end-last[0]>2000||gap(part)>5000)return null;
    return part;
  }
  function momentum(points,seconds){
    const end=points.at(-1)[0],part=window(points,end,seconds);if(!part)return {seconds,delta:null,previousDelta:null,acceleration:null};
    const delta=part.at(-1)[1]-part[0][1],previous=window(points,part[0][0],seconds),previousDelta=previous?previous.at(-1)[1]-previous[0][1]:null;
    return {seconds,span:(part.at(-1)[0]-part[0][0])/1000,delta,previousDelta,acceleration:previousDelta===null?null:(delta/(part.at(-1)[0]-part[0][0])*1000-previousDelta/(previous.at(-1)[0]-previous[0][0])*1000)/seconds};
  }
  function crossings(points,start,boundary){
    const before=points.filter(p=>p[0]<=start).at(-1),part=points.filter(p=>p[0]>=(before?.[0]??start));let side=0,count=0,lastAt=null,breaks=0,previous=null;
    for(const p of part){
      if(previous&&p[0]-previous[0]>5000){side=0;breaks++;}
      const next=Math.sign(p[1]-boundary);
      if(next&&side&&next!==side&&p[0]>start){count++;lastAt=p[0];}
      if(next)side=next;previous=p;
    }
    return {count,lastAt,complete:!!before&&start-before[0]<=2000&&breaks===0,breaks};
  }
  function range(points,seconds){
    const part=window(points,points.at(-1)[0],seconds);if(!part)return {seconds,position:null,fromHigh:null,fromLow:null};
    const values=part.map(p=>p[1]),low=Math.min(...values),high=Math.max(...values),value=values.at(-1);
    return {seconds,position:high>low?(value-low)/(high-low):null,fromHigh:value-high,fromLow:value-low};
  }
  function rawSettlement(m,raw,at,sourceAt){
    if(m.method!=='average60'||raw?.asset!==m.asset||raw.source!=='Kalshi CF raw index'||!finite(raw.at)||raw.at>at||at-raw.at>12000||!finite(raw.observedAt)||raw.observedAt>at||raw.observedAt<raw.at||!finite(raw.value)||raw.value<=0||!Array.isArray(raw.tail)||!raw.tail.length||raw.tail.length>61)return null;
    if(raw.tail.some((p,i)=>!Array.isArray(p)||p.length!==2||!p.every(finite)||!Number.isInteger(p[0])||p[0]>raw.at||raw.at-p[0]>65000||p[1]<=0||i&&p[0]<=raw.tail[i-1][0])||raw.tail.at(-1)[0]!==raw.at||raw.tail.at(-1)[1]!==raw.value)return null;
    const used=raw.tail.filter(p=>p[0]<=sourceAt),last=used.at(-1);if(!last||sourceAt-last[0]>12000)return null;
    const tail=used.filter(p=>p[0]>sourceAt-60000),full=tail.length===60&&tail[0][0]===sourceAt-59000&&last[0]===sourceAt&&tail.every((p,i)=>!i||p[0]-tail[i-1][0]===1000);
    const finalWindow=used.filter(p=>p[0]>=m.close-60000),expected=Math.max(0,Math.floor((sourceAt-(m.close-60000))/1000)+1);
    return {source:'Kalshi CF raw index',sourceAt:last[0],observedAt:raw.observedAt,value:last[1],sampleCount:tail.length,complete60:full,trailing60:full?tail.reduce((s,p)=>s+p[1],0)/60:null,windowSampleCount:finalWindow.length,windowSum:finalWindow.reduce((s,p)=>s+p[1],0),windowCompleteToSource:expected>0&&finalWindow.length===expected&&finalWindow[0][0]===m.close-60000&&last[0]===sourceAt&&finalWindow.every((p,i)=>!i||p[0]-finalWindow[i-1][0]===1000)};
  }
  function liquidity(m,at){
    const nonnegative=v=>finite(v)&&v>=0?v:null,spread=(bid,ask)=>finite(bid)&&finite(ask)&&bid>=0&&bid<=ask&&ask<=1?ask-bid:null;
    const depthAt=finite(m.bookAt)?m.bookAt:m.quoteAt;
    return {source:'Kalshi contract',depthAt:finite(depthAt)&&depthAt<=at?depthAt:null,depthFresh:finite(depthAt)&&depthAt<=at&&at-depthAt<=12000,volume:finite(m.volumeAt)&&m.volumeAt<=at?nonnegative(m.volume):null,volumeAt:finite(m.volumeAt)&&m.volumeAt<=at?m.volumeAt:null,volume24h:finite(m.volume24hAt)&&m.volume24hAt<=at?nonnegative(m.volume24h):null,volume24hAt:finite(m.volume24hAt)&&m.volume24hAt<=at?m.volume24hAt:null,openInterest:finite(m.openInterestAt)&&m.openInterestAt<=at?nonnegative(m.openInterest):null,openInterestAt:finite(m.openInterestAt)&&m.openInterestAt<=at?m.openInterestAt:null,quoteAt:m.quoteAt,quotesFresh:finite(m.quoteAt)&&m.quoteAt<=at&&at-m.quoteAt<=12000,yesSpread:spread(m.yesBid,m.yesAsk),noSpread:spread(m.noBid,m.noAsk),yesBidSize:nonnegative(m.yesBidSize),noBidSize:nonnegative(m.noBidSize),underlyingVolume:null};
  }
  function coMovement(m,points,reference,at){
    if(m.method!=='average60'||m.asset==='BTC'||reference?.market?.asset!=='BTC'||reference.market.method!==m.method||reference.market.open!==m.open||reference.market.close!==m.close)return null;
    const btc=pointsOf(reference.market,reference.chart,at);if(!btc)return null;const end=Math.min(points.at(-1)[0],btc.at(-1)[0]);
    const windows=[60,300].map(seconds=>{const pairs=[];for(let t=end-seconds*1000+10000;t<=end;t+=10000){const a=window(points,t,10),b=window(btc,t,10);if(!a||!b)return {seconds,count:pairs.length,complete:false,beta:null,correlation:null};pairs.push([Math.log(a.at(-1)[1]/a[0][1]),Math.log(b.at(-1)[1]/b[0][1])]);}
      const n=pairs.length,mean=i=>pairs.reduce((s,p)=>s+p[i],0)/n,a=mean(0),b=mean(1),cov=pairs.reduce((s,p)=>s+(p[0]-a)*(p[1]-b),0),va=pairs.reduce((s,p)=>s+(p[0]-a)**2,0),vb=pairs.reduce((s,p)=>s+(p[1]-b)**2,0);return {seconds,count:n,complete:true,beta:vb>1e-24?cov/vb:null,correlation:va>1e-24&&vb>1e-24?Math.max(-1,Math.min(1,cov/Math.sqrt(va*vb))):null};});
    return {reference:'BTC',method:m.method,sourceAt:points.at(-1)[0],referenceAt:btc.at(-1)[0],alignedAt:end,windows};
  }
  function emaSignal(m,c,points,boundary){
    if(!globalThis.MatchdayFifteenIndicators)return null;
    const history=c.historyPoints,validRows=rows=>Array.isArray(rows)&&rows.length<=10000&&rows.every((p,i)=>Array.isArray(p)&&p.length===2&&p.every(finite)&&Number.isInteger(p[0])&&p[1]>0&&(!i||p[0]>rows[i-1][0]));
    if(history!==undefined&&!validRows(history)||c.historyGaps!==undefined&&(!Array.isArray(c.historyGaps)||c.historyGaps.length>10000||c.historyGaps.some(g=>!Array.isArray(g)||g.length!==2||!g.every(finite)||g[1]<=g[0])))return null;
    const sourceAt=points.at(-1)[0],series=MatchdayFifteenIndicators.series(c,sourceAt),values=series.lines.map(line=>line.get(sourceAt));
    if(series.sourceAt!==sourceAt||!values.every(finite))return null;
    let since=points[0][0];for(let i=1;i<points.length;i++)if(points[i][0]-points[i-1][0]>5000)since=points[i][0];
    const warmupSeconds=(sourceAt-Math.max(since,series.since))/1000,previousAt=series.previousAt,canSlope=previousAt!==null&&sourceAt-previousAt<=62000&&previousAt>=since&&previousAt>=series.since;
    const slopes=series.lines.map((line,i)=>canSlope&&finite(line.get(previousAt))?(values[i]-line.get(previousAt))*60000/(sourceAt-previousAt):null),sign=['less','less_or_equal'].includes(m.comparison)?-1:1,side=level=>{const positions=values.map(v=>Math.sign((v-level)*sign));return positions.every(p=>p>0)?'yes':positions.every(p=>p<0)?'no':null;};
    return {version:EMA_PLAN.version,planKey:EMA_PLAN_KEY,sourceAt,values,slopesPerMinute:slopes,distanceToStrike:values.map(v=>v-m.strike),side:side(m.strike),boundarySide:side(boundary),warmupSeconds,eligible:warmupSeconds>=EMA_PLAN.minWarmupSeconds,compactHistory:Array.isArray(history)};
  }
  function stochSignal(c,points){
    const validRows=rows=>Array.isArray(rows)&&rows.length<=121&&rows.every((p,i)=>Array.isArray(p)&&p.length===2&&p.every(finite)&&Number.isInteger(p[0])&&p[1]>0&&(!i||p[0]>rows[i-1][0]));
    if(!globalThis.MatchdayFifteenIndicators||!validRows(c.indicatorPoints)||!Array.isArray(c.indicatorGaps)||c.indicatorGaps.length>500||c.indicatorGaps.some(g=>!Array.isArray(g)||g.length!==2||!g.every(finite)||g[1]<=g[0]))return null;
    const sourceAt=points.at(-1)[0],minutes=MatchdayFifteenIndicators.minuteCloses([...c.indicatorPoints,...points].filter(p=>p[0]<=sourceAt)),rows=MatchdayFifteenIndicators.stochSeries(c,sourceAt),last=rows.at(-1),base={version:'stoch-rsi-1',parameters:[14,14,3,3],scale:100,sourceAt,receivedAt:c.receivedAt,historyStartAt:minutes[0]?.[0]??null,minuteSamples:minutes.length,basis:'Kalshi chart one-minute closes; current minute provisional',available:false};
    if(!last||last[0]!==sourceAt||!finite(last[1])||!finite(last[2]))return base;
    const prior=rows.at(-2),older=rows.findLast(p=>p[0]<=sourceAt-60000),contiguous=prior&&Math.floor(sourceAt/60000)-Math.floor(prior[0]/60000)===1&&finite(prior[2]);
    const before=contiguous?Math.sign(prior[1]-prior[2]):null,after=Math.sign(last[1]-last[2]),cross=before!==null&&before<=0&&after>0?'bullish':before!==null&&before>=0&&after<0?'bearish':null;
    const slope=older&&sourceAt-older[0]<=120000&&[1,2].every(i=>finite(older[i]))?[1,2].map(i=>(last[i]-older[i])*60000/(sourceAt-older[0])):null;
    return {...base,available:true,k:last[1],d:last[2],zone:last[1]<=20?'low':last[1]>=80?'high':'middle',direction:after>0?'up':after<0?'down':null,previousAt:contiguous?prior[0]:null,previous:contiguous?prior.slice(1):null,slopesPerMinute:slope,slopeAt:slope?older[0]:null,crossover:cross,crossoverBetween:cross?[prior[0],sourceAt]:null};
  }
  const BLUE_INDICATORS='blue-indicators-1';
  const blueKeys=['at','sourceAt','quoteAt','id','modelVersion','method','comparison','strike','digits','value'];
  // Scalar allowlists keep chart tapes and unrelated local fields out of messages/exports.
  const fields=(v,keys)=>v&&Object.fromEntries(keys.filter(k=>Object.hasOwn(v,k)).filter(k=>v[k]===null||['string','boolean'].includes(typeof v[k])||finite(v[k])||Array.isArray(v[k])&&v[k].length<=4&&v[k].every(n=>n===null||finite(n))).map(k=>[k,v[k]]));
  const emaKeys=['version','sourceAt','values','slopesPerMinute','distanceToStrike','side','boundarySide','warmupSeconds','eligible','compactHistory'];
  const stochKeys=['version','parameters','scale','sourceAt','receivedAt','historyStartAt','minuteSamples','basis','available','k','d','zone','direction','previousAt','previous','slopesPerMinute','slopeAt','crossover','crossoverBetween'];
  const liquidityKeys=['source','depthAt','depthFresh','volume','volumeAt','volume24h','volume24hAt','openInterest','openInterestAt','quoteAt','quotesFresh','yesSpread','noSpread','yesBidSize','noBidSize','underlyingVolume','volumeDelta','volumeSeconds','previousVolumeAt'];
  function readBlueIndicators(v,b){
    try{
    if(!v||v.version!==BLUE_INDICATORS||JSON.stringify(v).length>6144||blueKeys.some(k=>v[k]!==b[k])||!finite(v.at)||!finite(v.sourceAt)||v.sourceAt>v.at||v.at-v.sourceAt>12000||!finite(v.quoteAt)||v.quoteAt>v.at||v.at-v.quoteAt>12000)return null;
    const out={version:BLUE_INDICATORS,...fields(v,blueKeys),receivedAt:finite(v.receivedAt)?v.receivedAt:null,chartMatched:v.chartMatched===true,ema:null,stochRsi:null,liquidity:null};
    if(out.receivedAt!==null&&(out.receivedAt>v.at||v.at-out.receivedAt>15000))return null;
    if(out.chartMatched&&out.receivedAt===null)return null;
    const e=fields(v.ema,emaKeys),s=fields(v.stochRsi,stochKeys),l=fields(v.liquidity,liquidityKeys);
    if(out.chartMatched&&e&&e.version==='ema-strike-1'&&e.sourceAt===v.sourceAt&&Array.isArray(e.values)&&e.values.length===2&&e.values.every(n=>finite(n)&&n>0)&&Array.isArray(e.distanceToStrike)&&e.distanceToStrike.length===2&&e.distanceToStrike.every((n,i)=>n===e.values[i]-v.strike)&&finite(e.warmupSeconds)&&e.warmupSeconds>=0&&(!Array.isArray(e.slopesPerMinute)||e.slopesPerMinute.length===2))out.ema=e;
    if(out.chartMatched&&s&&s.version==='stoch-rsi-1'&&s.sourceAt===v.sourceAt&&s.receivedAt===v.receivedAt&&JSON.stringify(s.parameters)==='[14,14,3,3]'&&s.scale===100&&(!s.available||[s.k,s.d].every(n=>finite(n)&&n>=0&&n<=100))&&['previousAt','slopeAt'].every(k=>s[k]==null||finite(s[k])&&s[k]<=v.sourceAt)&&(!s.crossoverBetween||s.crossoverBetween.length===2&&s.crossoverBetween.every(finite)&&s.crossoverBetween[0]<=s.crossoverBetween[1]&&s.crossoverBetween[1]<=v.sourceAt))out.stochRsi=s;
    if(l&&l.source==='Kalshi contract'&&l.quoteAt===v.quoteAt&&['volumeAt','volume24hAt','openInterestAt','depthAt','previousVolumeAt'].every(k=>l[k]==null||finite(l[k])&&l[k]<=v.at)&&['volume','volume24h','openInterest','yesBidSize','noBidSize','volumeDelta','volumeSeconds'].every(k=>l[k]==null||finite(l[k])&&l[k]>=0))out.liquidity=l;
    return JSON.parse(JSON.stringify(out));
    }catch{return null;}
  }
  function blueIndicators(m,c,at,e){
    const b={at,sourceAt:e.at,quoteAt:m.quoteAt,id:m.id,modelVersion:e.version,method:m.method,comparison:m.comparison,strike:m.strike,digits:m.digits,value:e.value};
    const points=pointsOf(m,c,at),matched=!!points&&points.at(-1)[0]===e.at&&points.at(-1)[1]===e.value;
    const safe=fn=>{try{return fn();}catch{return null;}},tick=10**-m.digits,boundary=m.strike+(['greater','less_or_equal'].includes(m.comparison)?tick/2:-tick/2);
    return readBlueIndicators({version:BLUE_INDICATORS,...b,receivedAt:matched?c.receivedAt:null,chartMatched:matched,ema:matched?safe(()=>emaSignal(m,c,points,boundary)):null,stochRsi:matched?safe(()=>stochSignal(c,points)):null,liquidity:liquidity(m,at)},b);
  }
  function capture(m,c,at,raw,reference){
    const points=pointsOf(m,c,at);if(!points)return null;
    const [sourceAt,value]=points.at(-1),tick=10**-m.digits,boundary=m.strike+(['greater','less_or_equal'].includes(m.comparison)?tick/2:-tick/2),sign=['less','less_or_equal'].includes(m.comparison)?-1:1;
    const remaining=(m.close-sourceAt)/1000,position=Math.sign((value-boundary)*sign),rawData=rawSettlement(m,raw,at,sourceAt);
    const settlement={method:m.method,comparison:m.comparison,digits:m.digits,strike:m.strike,boundary,tick,remaining,windowStart:m.method==='average60'?m.close-60000:null,windowElapsed:m.method==='average60'?Math.max(0,Math.min(60,(sourceAt-(m.close-60000))/1000)):null,raw:rawData};
    if(rawData){settlement.rawMinusChart=rawData.value-value;settlement.rawMinusStrike=rawData.value-m.strike;}
    return {schema:1,version:VERSION,at,sourceAt,receivedAt:c.receivedAt,source:typeof c.source==='string'?c.source.slice(0,100):null,value,seconds:(m.close-at)/1000,distance:value-m.strike,boundaryDistance:(value-boundary)*sign,side:position>0?'yes':position<0?'no':null,ema:emaSignal(m,c,points,boundary),stochRsi:stochSignal(c,points),liquidity:liquidity(m,at),btc:coMovement(m,points,reference,at),momentum:[15,30,60].map(s=>momentum(points,s)),crossings:[60,300].map(seconds=>({seconds,...crossings(points,sourceAt-seconds*1000,boundary)})).concat({seconds:'round',...crossings(points,m.open,boundary)}),ranges:[60,300].map(s=>range(points,s)),settlement};
  }
  function shadow(m,features,model){
    if(!features||!model?.ok||model.version!==SHADOW.modelVersion||model.at!==features.sourceAt||model.value!==features.value||!finite(model.predictiveSigma)||model.predictiveSigma<=0||!finite(model.df)||model.df<1||!finite(model.yes)||model.yes<=0||model.yes>=1||typeof globalThis.MatchdayFifteen?.student!=='function')return null;
    const motion=[15,30,60].map(seconds=>features.momentum.find(w=>w.seconds===seconds));
    if(motion.some(w=>!w||!finite(w.delta)||!finite(w.span)||w.span<=0))return null;
    const rates=motion.map(w=>w.delta/w.span),consistent=rates.every(r=>r>0)||rates.every(r=>r<0),rate=consistent?[...rates].sort((a,b)=>a-b)[1]:0;
    const sigma=model.predictiveSigma,horizon=features.settlement.remaining,rawShift=SHADOW.gain*rate*SHADOW.decaySeconds*(1-Math.exp(-horizon/SHADOW.decaySeconds)),shift=Math.max(-SHADOW.maxSigmaShift*sigma,Math.min(SHADOW.maxSigmaShift*sigma,rawShift));
    const above=MatchdayFifteen.student((model.value+shift-features.settlement.boundary)/sigma,model.df),yes=shift===0?model.yes:Math.max(.005,Math.min(.995,['less','less_or_equal'].includes(features.settlement.comparison)?1-above:above));
    return {version:SHADOW.version,planKey:SHADOW_PLAN,modelVersion:model.version,production:false,calibrated:false,prospective:m.open>=SHADOW.futureOpenAtOrAfter,at:features.at,sourceAt:model.at,baselineYes:model.yes,yes,meanShift:shift,consistentMomentum:consistent,method:m.method,horizon};
  }
  function record(r,features,sample){
    if(!features||features.version!==VERSION||features.sourceAt<r.open||features.sourceAt>=r.close)return;
    const journal=r.motionResearch||={schema:1,version:VERSION,stepMs:STEP,startedAt:features.at,samples:[]};
    if(journal.version!==VERSION||!Array.isArray(journal.samples))return;
    const bucket=Math.floor((features.sourceAt-r.open)/STEP);
    if(journal.samples.some(s=>s.bucket===bucket)||journal.samples.length>=30)return;
    // First observation in each bucket stays immutable, including after restart.
    const probability=sample&&finite(sample.yes)&&sample.yes>=0&&sample.yes<=1&&sample.sourceAt===features.sourceAt;
    const quote=n=>finite(n)&&n>=0&&n<=1?n:null;
    const previous=journal.samples.at(-1)?.liquidity,activity=features.liquidity;
    if(activity&&previous&&finite(activity.volume)&&finite(previous.volume)&&finite(activity.volumeAt)&&finite(previous.volumeAt)&&activity.volumeAt>previous.volumeAt&&activity.volume>=previous.volume){activity.volumeDelta=activity.volume-previous.volume;activity.volumeSeconds=(activity.volumeAt-previous.volumeAt)/1000;}
    journal.samples.push({bucket,...features,model:probability?{version:sample.version,yes:sample.yes,sourceAt:sample.sourceAt}:null,shadow:sample?.research?.shadow||null,quotes:sample?{at:sample.quoteAt,yesAsk:quote(sample.yesAsk),noAsk:quote(sample.noAsk),yesBid:quote(sample.yesBid),noBid:quote(sample.noBid),fresh:finite(sample.quoteAt)&&features.at>=sample.quoteAt&&features.at-sample.quoteAt<=12000}:null});
    journal.samples.sort((a,b)=>a.bucket-b.bucket);
  }
  globalThis.MatchdayFifteenResearch=Object.freeze({capture,record,shadow,blueIndicators,readBlueIndicators,SHADOW,SHADOW_PLAN,EMA_PLAN,EMA_PLAN_KEY,VERSION,STEP});
})();
