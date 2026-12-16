(() => {
  'use strict';
  const DAY=86400000,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  function usable(history,now) {
    return history?.ok===true&&history.teams?.length===2&&history.sources?.length>0&&history.sources.every(s=>!s.stale&&Number.isFinite(s.fetchedAt)&&now-s.fetchedAt>=-60000&&now-s.fetchedAt<DAY)&&history.teams.every(t=>Number.isFinite(Date.parse(t.through))&&now-Date.parse(t.through)>=0&&now-Date.parse(t.through)<90*DAY);
  }
  function teamPrior(m,game,history,now=Date.now()) {
    if(!usable(history,now)||game.sport==='tennis'||history.teams.some(t=>t.played<3||![t.averageFor,t.averageAgainst].every(v=>Number.isFinite(v)&&v>=0)))return null;
    const teams=/\s(?:at|@)\s/i.test(m.title)?[history.teams[1],history.teams[0]]:history.teams;
    const games=Math.min(20,...teams.map(t=>t.played));
    const expected=[(teams[0].averageFor+teams[1].averageAgainst)/2,(teams[1].averageFor+teams[0].averageAgainst)/2];
    const ranges=game.sport==='soccer'?[.25,4]:game.sport==='hockey'?[.5,7]:[3,60];
    return {home:clamp(expected[0],...ranges),away:clamp(expected[1],...ranges),games,sources:history.sources.map(s=>s.name)};
  }
  function tennisPrior(history,now=Date.now()) {
    if(!usable(history,now)||history.kind!=='tennis')return null;
    const form=t=>{
      const parse=v=>{const m=/^(\d+)–(\d+)$/.exec(v||'');return m?[+m[1],+m[2]]:null;};
      const season=parse(t.record),surface=parse(t.surfaceRecord);
      if(!season||season[0]+season[1]<5)return null;
      const seasonRate=(season[0]+5)/(season[0]+season[1]+10);
      return surface&&surface[0]+surface[1]>=5?.5*seasonRate+.5*(surface[0]+5)/(surface[0]+surface[1]+10):seasonRate;
    };
    const rates=history.teams.map(form);if(rates.some(x=>x===null))return null;
    const ranks=history.teams.map(t=>Number.isInteger(t.rank)&&t.rank>0?t.rank:null);
    const ranking=ranks.every(Boolean)?clamp(Math.log(ranks[1]/ranks[0])/Math.log(4),-1,1)*.01:0;
    const recent=history.teams.map(t=>(t.recent||[]).filter(g=>['W','L'].includes(g.result)&&Number.isFinite(Date.parse(g.date))&&now-Date.parse(g.date)>=0&&now-Date.parse(g.date)<90*DAY).slice(0,5));
    const recentEdge=recent.every(rows=>rows.length>=3)?((recent[0].filter(g=>g.result==='W').length+2)/(recent[0].length+4)-(recent[1].filter(g=>g.result==='W').length+2)/(recent[1].length+4))*.008:0;
    const h=history.headToHead,h2h=Number.isInteger(h?.played)&&h.played>0&&Array.isArray(h.wins)&&h.wins.length===2&&h.wins.every(n=>Number.isInteger(n)&&n>=0)&&h.wins[0]+h.wins[1]===h.played&&Number.isFinite(Date.parse(h.through))&&now-Date.parse(h.through)>=0&&now-Date.parse(h.through)<365*DAY;
    const meetingEdge=h2h?clamp((h.wins[0]-h.wins[1])/(h.played+6)*.008,-.004,.004):0;
    // Small heuristic prior, not a calibrated conversion of rankings/W-L into win odds.
    // At most 2.5 percentage points of serve advantage; live points quickly dominate.
    const edge=clamp((rates[0]-rates[1])*.06+ranking+recentEdge+meetingEdge,-.025,.025);
    const basis=[ranks.every(Boolean)?'ranking':null,history.teams.every(t=>/^\d+–\d+$/.test(t.surfaceRecord||''))?'season and surface form':'season form',recent.every(rows=>rows.length>=3)?'recent results':null,h2h?'verified head-to-head':null].filter(Boolean).join(', ');
    return {serve:[.6+edge,.6-edge],basis,sources:history.sources.map(s=>s.name)};
  }
  function create({storage,now=()=>Date.now()}) {
    let saved={},flight;
    const ready=storage.get('matchdayForecastCache').then(v=>{saved=v.matchdayForecastCache||{};});
    const key=m=>[m.id,m.start_date,m.title,m.details?.league,m.details?.tournament_name].join('|')+(m.type?.startsWith('tennis_')?'|tennis-context-v3':'');
    async function enrich(entries,{lookup,priority=[]}={}) {
      await ready;
      // One worker refresh at a time. Limit new history lookups, including failures.
      if(flight)await flight;
      const task=(async()=>{
        let budget=3;
        const ordered=[...entries].sort((a,b)=>Number(priority.includes(b.game.id))-Number(priority.includes(a.game.id)));
        for(const {milestone:m,game} of ordered){
          const k=key(m),old=saved[k],fresh=old&&now()-old.at<(old.data?.ok?(old.data.partial?5*60000:6*3600000):30*60000);
          if(!fresh&&budget>0){budget--;let data;try{data=await lookup(m,game.sport);}catch{}saved[k]={at:now(),data:data?.ok?data:null};}
          const data=saved[k]?.data;
          if(game.sport==='soccer')game.soccerScoringProfile=globalThis.MatchdaySoccerCaution?.profile(m,game,data,now())||null;
          if(game.sport==='tennis')game.tennisPrior=tennisPrior(data,now());
          else {game.scoringPrior=teamPrior(m,game,data,now());if(game.sport==='soccer')game.redCardStrength=game.scoringPrior;}
        }
        const keys=Object.keys(saved).sort((a,b)=>saved[b].at-saved[a].at);for(const k of keys.slice(80))delete saved[k];
        await storage.set({matchdayForecastCache:saved});
      })();flight=task;try{await task;}finally{if(flight===task)flight=null;}
    }
    async function retryMissing(){await ready;for(const k of Object.keys(saved))if(!saved[k]?.data?.ok)delete saved[k];await storage.set({matchdayForecastCache:saved});}
    return {enrich,retryMissing};
  }
  globalThis.MatchdayForecast=Object.freeze({usable,teamPrior,tennisPrior,create});
})();
