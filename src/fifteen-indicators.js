(() => {
  'use strict';
  function ema(points,period,gaps=[],keep){
    if(!Number.isFinite(period)||period<=1)return [];
    const rows=[],ranges=gaps.filter(g=>g?.length===2&&g.every(Number.isFinite)&&g[1]>g[0]).slice().sort((a,b)=>a[0]-b[0]),decay=Math.log1p(-2/(period+1));let previous,value,index=0;
    for(const p of points){
      if(!Array.isArray(p)||p.length!==2||!Number.isFinite(p[0])||!Number.isFinite(p[1])||previous!==undefined&&p[0]<=previous)continue;
      while(index<ranges.length&&ranges[index][1]<=previous)index++;
      const reset=previous===undefined||ranges[index]?.[0]<p[0]&&ranges[index]?.[1]>previous;
      // One-minute EMA decay adjusted to elapsed time, not the number of ticks.
      value=reset?p[1]:value+(p[1]-value)*-Math.expm1(decay*(p[0]-previous)/60000);
      if(!keep||keep.has(p[0]))rows.push([p[0],value]);previous=p[0];
    }
    return rows;
  }
  const emaCache=new WeakMap();
  function series(c,now){
    const history=c.historyPoints||c.points||[],recent=c.points||[],valid=p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]<=now;
    const through=Math.max(history.findLast(valid)?.[0]??-Infinity,recent.findLast(valid)?.[0]??-Infinity),cached=emaCache.get(history);
    if(cached&&cached.history===history&&cached.recent===recent&&cached.gaps===c.historyGaps&&cached.through===through)return cached.result;
    // Prefer full-resolution recent points over the compact display history.
    const input=[...new Map([...history,...recent].filter(valid).map(p=>[p[0],p])).values()].sort((a,b)=>a[0]-b[0]);
    const gaps=c.historyGaps||MatchdayFifteen.displayHistory(input).historyGaps,previousAt=input.findLast(p=>p[0]<=through-60000)?.[0]??null,keep=c.historyPoints?new Set([...history.map(p=>p[0]),through,previousAt]):null,lines=[9,21].map(period=>new Map(ema(input,period,gaps,keep).map(p=>[p[0],p[1]])));
    const since=gaps.reduce((t,g)=>g[1]<=through?Math.max(t,g[1]):t,input[0]?.[0]??through),result={lines,sourceAt:through,previousAt,since,gaps};
    emaCache.set(history,{history,recent,gaps:c.historyGaps,through,result});return result;
  }
  // Chart/research RSI only; one-minute closes and fresh warm-up after gaps.
  function rsi(points,period=14,gaps=[]){
    if(!Number.isInteger(period)||period<2)return [];
    const minutes=[];let previous;
    for(const p of points){
      if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||previous!==undefined&&p[0]<=previous)continue;
      const bucket=Math.floor(p[0]/60000),last=minutes.at(-1);if(last?.bucket===bucket)last.point=p;else minutes.push({bucket,point:p});previous=p[0];
    }
    const ranges=gaps.filter(g=>g?.length===2&&g.every(Number.isFinite)&&g[1]>g[0]).slice().sort((a,b)=>a[0]-b[0]),rows=[];let gain=0,loss=0,count=0,index=0,last;
    for(const m of minutes){
      while(index<ranges.length&&ranges[index][1]<=last?.point[0])index++;
      if(!last||m.bucket-last.bucket!==1||ranges[index]?.[0]<m.point[0]&&ranges[index]?.[1]>last.point[0]){gain=0;loss=0;count=0;last=m;continue;}
      const delta=m.point[1]-last.point[1],up=Math.max(0,delta),down=Math.max(0,-delta);
      if(count<period){gain+=up;loss+=down;if(++count===period){gain/=period;loss/=period;}}
      else{gain=(gain*(period-1)+up)/period;loss=(loss*(period-1)+down)/period;}
      if(count>=period)rows.push([m.point[0],loss===0?(gain===0?50:100):100-100/(1+gain/loss)]);
      last=m;
    }
    return rows;
  }
  const rsiCache=new WeakMap();
  function rsiSeries(c,now){
    const history=c.indicatorPoints||c.historyPoints||c.points||[],recent=c.points||[],knownGaps=c.indicatorGaps||c.historyGaps,valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]<=now;
    const through=Math.max(history.findLast(valid)?.[0]??-Infinity,recent.findLast(valid)?.[0]??-Infinity),cached=rsiCache.get(history);
    if(cached&&cached.recent===recent&&cached.gaps===knownGaps&&cached.through===through)return cached.rows;
    const input=[...new Map([...history,...recent].filter(valid).map(p=>[p[0],p])).values()].sort((a,b)=>a[0]-b[0]),gaps=knownGaps||MatchdayFifteen.displayHistory(input).historyGaps,rows=rsi(input,14,gaps);
    rsiCache.set(history,{recent,gaps:knownGaps,through,rows});return rows;
  }
  function stochRsi(rows,length=14,smoothK=3,smoothD=3){
    if(![length,smoothK,smoothD].every(n=>Number.isInteger(n)&&n>0)||length<2)return [];
    const range=[],ks=[],ds=[],result=[];let previous;
    for(const p of rows){
      if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||p[1]<0||p[1]>100||previous!==undefined&&p[0]<=previous)continue;
      if(previous===undefined||Math.floor(p[0]/60000)-Math.floor(previous/60000)!==1){range.length=0;ks.length=0;ds.length=0;}
      previous=p[0];range.push(p[1]);if(range.length>length)range.shift();if(range.length<length)continue;
      const low=Math.min(...range),high=Math.max(...range);
      if(high===low){ks.length=0;ds.length=0;continue;}
      ks.push(100*(p[1]-low)/(high-low));if(ks.length>smoothK)ks.shift();if(ks.length<smoothK)continue;
      const k=ks.reduce((a,b)=>a+b,0)/smoothK;ds.push(k);if(ds.length>smoothD)ds.shift();
      result.push([p[0],k,ds.length===smoothD?ds.reduce((a,b)=>a+b,0)/smoothD:null]);
    }
    return result;
  }
  const stochCache=new WeakMap();
  function stochSeries(c,now){
    const source=rsiSeries(c,now);let result=stochCache.get(source);
    if(!result){result=stochRsi(source);stochCache.set(source,result);}return result;
  }
  function minuteCloses(points){
    const minutes=new Map();for(const p of points)if(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Number.isInteger(p[0])&&p[1]>0){const bucket=Math.floor(p[0]/60000),old=minutes.get(bucket);if(!old||p[0]>=old[0])minutes.set(bucket,p.slice());}
    return [...minutes.values()].sort((a,b)=>a[0]-b[0]);
  }
  const pairRows=(rows,limit)=>Array.isArray(rows)&&rows.length<=limit&&rows.every((p,i)=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Number.isInteger(p[0])&&p[1]>0&&(!i||p[0]>rows[i-1][0]));
  const gapRows=rows=>Array.isArray(rows)&&rows.length<=500&&rows.every(g=>Array.isArray(g)&&g.length===2&&g.every(Number.isFinite)&&g[1]>g[0]);
  function history({storage,now=Date.now,initial}={}){
    const entries={},attached=new WeakMap();let write=Promise.resolve(),scheduled=false,dirty=false;
    const key=(m,c)=>(!c?.event||c.event===m?.event)&&/^KX[A-Z0-9]+15M$/.test(m?.series||m?.event?.split('-')[0])&&['close','average60'].includes(c?.method)?(m.series||m.event.split('-')[0])+':'+c.method:null;
    if(initial?.schema===1&&initial.assets&&typeof initial.assets==='object')for(const [k,v] of Object.entries(initial.assets).slice(-80))if(/^KX[A-Z0-9]+15M:(close|average60)$/.test(k)&&pairRows(v?.points,121)&&gapRows(v?.gaps)&&Number.isFinite(v.retryAt))entries[k]={points:v.points,gaps:v.gaps,retryAt:Math.min(v.retryAt,now()+900000)};
    function persist(){
      dirty=true;if(scheduled)return;scheduled=true;
      Promise.resolve().then(()=>{scheduled=false;if(!dirty)return;dirty=false;const assets=JSON.parse(JSON.stringify(entries));write=write.catch(()=>{}).then(()=>storage?.set({matchdayFifteenIndicatorHistory:{schema:1,assets}})).catch(()=>{dirty=true;});});
    }
    function merge(m,c){
      const k=key(m,c),input=c?.indicatorPoints;if(!k||!pairRows(input,10000)||!input.length||!gapRows(c.indicatorGaps||[]))return;
      const time=now(),old=entries[k]||{points:[],gaps:[],retryAt:0},first=input[0][0],last=input.at(-1)[0];
      const points=minuteCloses([...old.points,...input]).filter(p=>p[0]>=time-7200000&&p[0]<Math.floor(time/60000)*60000).slice(-121);
      const gaps=[...old.gaps.filter(g=>g[0]<first||g[1]>last),...(c.indicatorGaps||[])].filter(g=>g[1]>=time-7200000&&g[0]<=time).sort((a,b)=>a[0]-b[0]).filter((g,i,a)=>!i||g[0]!==a[i-1][0]||g[1]!==a[i-1][1]).slice(-500);
      const next={points,gaps,retryAt:old.retryAt};if(JSON.stringify(next)!==JSON.stringify(old)){entries[k]=next;for(const id of Object.keys(entries).slice(0,-80))delete entries[id];persist();}
    }
    function attach(m,c){
      if(!c)return c;merge(m,c);const old=entries[key(m,c)];if(!old)return c;
      const through=c.indicatorPoints?.findLast(p=>p[0]<=now())?.[0],minute=Math.floor(now()/60000),cached=attached.get(c);if(cached&&cached.entry===old&&cached.through===through&&cached.minute===minute)return cached.value;
      const points=minuteCloses([...old.points,...(c.indicatorPoints||[])]).filter(p=>p[0]>=now()-7200000&&p[0]<=now()).slice(-121);
      const value=JSON.stringify(points)===JSON.stringify(c.indicatorPoints)&&JSON.stringify(old.gaps)===JSON.stringify(c.indicatorGaps)?c:{...c,indicatorPoints:points,indicatorGaps:old.gaps};attached.set(c,{entry:old,through,minute,value});return value;
    }
    function needs(m,c){const old=entries[key(m,c)];return !!old&&old.retryAt<=now()&&old.points.length>=55&&old.points[0][0]>now()-5700000;}
    function attempted(m,c){const k=key(m,c);if(!k||!entries[k])return;entries[k]={...entries[k],retryAt:now()+900000};persist();}
    return {attach,merge,needs,attempted,flush:async()=>{await Promise.resolve();await write;}};
  }
  globalThis.MatchdayFifteenIndicators=Object.freeze({ema,series,rsi,rsiSeries,stochRsi,stochSeries,minuteCloses,history});
})();
