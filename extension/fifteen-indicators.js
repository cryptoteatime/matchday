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
  globalThis.MatchdayFifteenIndicators=Object.freeze({ema,series});
})();
