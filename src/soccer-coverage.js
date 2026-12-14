(() => {
  'use strict';
  const DAY=86400000;
  function merge(parts,now){
    parts=parts.filter(Boolean).flatMap(p=>Array.isArray(p.parts)?p.parts.slice(0,6):[p]);
    const usable=parts.filter(p=>p?.ok&&!p.stale&&Number.isFinite(p.at)&&now-p.at>=0&&now-p.at<=360000),rows=MatchdaySoccerEvents.pickStats(usable,now);
    if(!usable.length||!Object.keys(rows).length)return null;
    const events=usable.find(p=>p.events?.length)||usable[0],stats={home:{},away:{}};
    for(const [key,r] of Object.entries(rows))for(const side of ['home','away'])stats[side][key]=r[side];
    const proof=usable.map(p=>({ok:p.ok,at:p.at,source:p.source,...(p.sourceUrl?{sourceUrl:p.sourceUrl}:{}),stats:p.stats,observation:p.observation}));
    return {...events,stats,parts:proof,source:[...new Set(usable.map(p=>p.source).filter(Boolean))].join(' + '),at:Math.max(...usable.map(p=>p.at))};
  }
  const complete=(data,now)=>{const r=MatchdaySoccerEvents.pickStats(data?[data]:[],now);return ['onTarget','shots','possession'].every(k=>r[k]&&!r[k].stale&&r[k].home!==null&&r[k].away!==null);};
  function create({storage,keyless,backup,publish,now=Date.now}={}){
    let state={games:{},attempts:[],api:[],lastRun:0},flight;
    const ready=storage.get('matchdaySoccerCoverage').then(v=>{const s=v.matchdaySoccerCoverage;if(s?.schema===1)state={games:s.games||{},attempts:s.attempts||[],api:s.api||[],lastRun:s.lastRun||0};});
    const save=()=>storage.set({matchdaySoccerCoverage:{schema:1,...state}});
    async function pass(entries,{hidden=[],priority=[]}={}){
      await ready;const time=now();if(hidden.includes('soccer')||time-state.lastRun<30000)return;
      state.attempts=state.attempts.filter(t=>time-t<60000);state.api=state.api.filter(t=>time-t<DAY);
      const ordered=entries.filter(({game:g})=>g.sport==='soccer'&&g.live&&!g.paused&&!g.delayed&&!g.extended&&!g.scoreConflict&&(!complete(g.soccerStats,time)||time-g.soccerStats.at>=(priority.includes(g.id)?60000:120000))&&time>=(state.games[g.id]?.start===g.start?state.games[g.id].next||0:0)).sort((a,b)=>Number(priority.includes(b.game.id))-Number(priority.includes(a.game.id))||(state.games[a.game.id]?.at||0)-(state.games[b.game.id]?.at||0)).slice(0,Math.min(3,Math.max(0,6-state.attempts.length)));
      if(!ordered.length)return;state.lastRun=time;
      for(const {game, milestone} of ordered){
        const started=now(),old=state.games[game.id]?.start===game.start?state.games[game.id]:{};state.attempts.push(started);state.games[game.id]={...old,start:game.start,at:started,next:started+600000};await save();
        let parts=[];try{const result=await keyless(milestone);parts=Array.isArray(result)?result:[result];}catch{}
        let data=merge(parts,now());
        if(!complete(data,now())&&state.api.length<12&&started>=(old.nextApi||0)){
          state.api.push(now());state.games[game.id].nextApi=now()+1800000;await save();
          try{const extra=await backup(milestone);data=merge([...parts,extra],now());}catch{}
        }
        if(data){state.games[game.id].next=now()+(complete(data,now())?(priority.includes(game.id)?60000:120000):300000);await publish({milestone,game},data);}
        await save();
      }
      const keys=Object.keys(state.games).sort((a,b)=>state.games[b].at-state.games[a].at);for(const id of keys.slice(200))delete state.games[id];await save();
    }
    function tick(entries,options){if(flight)return flight;flight=pass(entries,options).catch(()=>{}).finally(()=>flight=undefined);return flight;}
    return {tick};
  }
  globalThis.MatchdaySoccerCoverage=Object.freeze({create,merge,complete});
})();
