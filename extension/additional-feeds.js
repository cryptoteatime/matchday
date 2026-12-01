(() => {
  'use strict';
  const str=v=>typeof v==='string'?v.slice(0,300):typeof v==='number'&&Number.isFinite(v)?String(v):'';
  const identity=v=>MatchdayContext.identity(v),positive=v=>Number.isSafeInteger(v)&&v>0;
  const parts=m=>String(m.title||'').split(/\s+(?:at|vs\.?|@)\s+/i);
  const sides=m=>/\s(?:at|@)\s/i.test(m.title)?['away','home']:['home','away'];
  function teamMatches(label,team,sport){
    const a=identity(label),b=identity(team.name||'');if(a===b)return true;
    if(sport==='nfl'){const nick=identity(label.replace(/^[A-Z]{2,3}\s+/,''));return nick.length>=3&&b.endsWith(nick);}
    if(sport==='hockey'){
      const alias={newyorki:'newyorkislanders',newyorkr:'newyorkrangers',vegas:'vegasgoldenknights',utah:'utahmammoth'};
      return alias[a]===b||a.length>=5&&b.startsWith(a);
    }
    return identity(label.replace(/\bSt\.$/,'State'))===b;
  }
  function match(m,sport,rows){
    const labels=parts(m),order=sides(m),start=Date.parse(m.start_date),league=sport==='nfl'?'nfl':sport==='ncaaf'?'ncaa':identity(m.details?.league||'');
    if(labels.length!==2||!Number.isFinite(start)||!league)return null;
    const matched=rows.filter(r=>{
      const id=sport==='hockey'?r.id:r.game?.id,date=sport==='hockey'?Date.parse(r.date):Number(r.game?.date?.timestamp)*1000;
      return positive(id)&&Number.isFinite(date)&&Math.abs(date-start)<=1800000&&identity(r.league?.name||'')===league&&positive(r.teams?.home?.id)&&positive(r.teams?.away?.id)&&r.teams.home.id!==r.teams.away.id&&order.every((s,i)=>teamMatches(labels[i],r.teams[s],sport));
    });return matched.length===1?matched[0]:null;
  }
  function flatten(stats,prefix='',depth=0){
    if(!stats||typeof stats!=='object'||depth>2)return [];
    return Object.entries(stats).flatMap(([key,v])=>{
      const name=[prefix,key.replace(/_/g,' ')].filter(Boolean).join(' ');
      if(typeof v==='object'&&v!==null&&!Array.isArray(v))return flatten(v,name,depth+1);
      return ['number','string'].includes(typeof v)&&str(v)?[{name,value:str(v)}]:[];
    }).slice(0,16);
  }
  function espn(m,r){
    if(!r?.matched)return null;
    const teamSides=sides(m),teams=teamSides.map(s=>{
      const id=String(r.matched[s].team.id),rows=(r.data.boxscore?.teams||[]).filter(t=>String(t.team?.id)===id),groups=(r.data.injuries||[]).filter(t=>String(t.team?.id)===id);
      const stats=rows.length===1?(rows[0].statistics||[]).slice(0,16).filter(s=>str(s.displayValue)).map(s=>({name:str(s.label||s.displayName||s.name),value:str(s.displayValue)})):[];
      const injuries=groups.flatMap(g=>(g.injuries||[]).slice(0,30)).filter(p=>str(p.athlete?.displayName)).map(p=>({name:str(p.athlete.displayName),status:str(p.status)||'Reported',description:[str(p.details?.type),str(p.details?.detail)].filter(Boolean).join(' · ')}));
      return {matchStats:stats,statsLabel:r.data.phase==='pre'?'Season comparison':r.data.phase==='in'||r.data.phase==='post'?'Game statistics':'Provider statistics',...(groups.length?{injuries}:{})};
    });
    const ids=new Set(teamSides.map(s=>String(r.matched[s].team.id))),seen=new Set(),events=(r.data.plays||[]).filter(p=>{const id=str(p.id);if(!id||seen.has(id)||p.team?.id&&!ids.has(String(p.team.id)))return false;seen.add(id);return true;}).map(p=>({time:[p.period?.number?'P'+p.period.number:'',str(p.clock?.displayValue)].filter(Boolean).join(' · '),text:str(p.text||p.shortText||p.type?.text)})).filter(e=>e.text).slice(-80).reverse();
    return {teams,events,sources:[{name:'ESPN match details',url:r.url,fetchedAt:r.at}],injuryNotice:'Provider-listed availability; report dates may be incomplete. Empty lists do not establish fitness.'};
  }
  function create({resource,storage,liveBackup,now=()=>Date.now()}){
    async function api(m,sport,need){
      const key=(await storage.get('matchdayDataKeys')).matchdayDataKeys?.apiFootball;if(!key)return null;
      const hockey=sport==='hockey',provider=hockey?'api-hockey':'api-nfl',origin=hockey?'https://v1.hockey.api-sports.io/':'https://v1.american-football.api-sports.io/';
      const get=(path,params,ttl=5*60000)=>resource(provider,path+'-'+new URLSearchParams(params),origin+path+'?'+new URLSearchParams(params),{headers:{'x-apisports-key':key},ttl,maxStale:5*60000,parse:text=>{
        const d=JSON.parse(text);if(Object.keys(d.errors||{}).length||!Array.isArray(d.response)||d.paging?.total>1){const e=new Error('Free sport feed unavailable or incomplete');if(/rate|limit|quota/i.test(JSON.stringify(d.errors||{})))e.cooldown=24*3600000;else e.retryAfterMs=5*60000;throw e;}return d.response;
      }});
      const start=Date.parse(m.start_date);if(!Number.isFinite(start))return null;
      const board=await get('games',{date:new Date(start).toISOString().slice(0,10),timezone:'UTC'}),game=match(m,sport,board.data);if(!game||board.stale)return null;
      const id=hockey?game.id:game.game.id,teams=sides(m).map(()=>({})),sources=[],events=[];
      if(need.events){try{const r=await get('games/events',hockey?{game:id}:{id});if(!r.stale){for(const e of r.data.slice(-100).reverse()){
        const team=e.team?.id;if(team&&!sides(m).some(s=>String(game.teams[s].id)===String(team)))continue;
        const names=[str(e.player?.name),...(Array.isArray(e.players)?e.players:[]).map(p=>str(p.name||p))].filter(Boolean);
        const text=[str(e.type),str(e.comment||e.description),...names].filter(Boolean).join(' · ');if(text)events.push({time:[str(e.period||e.quarter),str(e.minute)].filter(Boolean).join(' · '),text});
      }sources.push({name:hockey?'API-Hockey events':'API-Sports football events',url:r.url,fetchedAt:r.at});}}catch{}}
      if(!hockey&&need.stats){try{const r=await get('games/statistics/teams',{id});if(!r.stale){sides(m).forEach((s,i)=>{const rows=r.data.filter(t=>t.team?.id===game.teams[s].id);if(rows.length===1)teams[i].matchStats=flatten(rows[0].statistics);});sources.push({name:'API-Sports football game stats',url:r.url,fetchedAt:r.at});}}catch{}}
      if(!hockey&&need.injuries)for(const [i,side] of sides(m).entries())try{
        const r=await get('injuries',{team:game.teams[side].id},3600000);if(r.stale)continue;
        teams[i].injuries=r.data.filter(e=>e.team?.id===game.teams[side].id&&str(e.player?.name)&&Number.isFinite(Date.parse(e.date))&&now()-Date.parse(e.date)>=-86400000).map(e=>({name:str(e.player.name),status:str(e.status)||'Reported',description:[str(e.date),str(e.description)].filter(Boolean).join(' · ')}));
        sources.push({name:'API-Sports availability',url:r.url,fetchedAt:r.at});
      }catch{}
      return sources.length?{teams,events,sources,injuryNotice:hockey?'No injury endpoint in this hockey feed.':'Current provider-listed reports; individual report dates shown where supplied. An empty list does not establish fitness.'}:null;
    }
    async function enrich(m,sport,base){
      if(!['hockey','nfl','ncaaf'].includes(sport))return base;
      let primary;try{primary=espn(m,await liveBackup.details(m));}catch{}
      const substantive=rows=>rows?.some(s=>!['Score','Sets','Games in set','Points','Skaters on ice','Goalie'].includes(s.name));
      const need={stats:sport!=='hockey'&&![0,1].every(i=>substantive(primary?.teams[i]?.matchStats)||substantive(base?.teams?.[i]?.matchStats)),events:!primary?.events.length&&!base?.matchEvents?.length,injuries:sport!=='hockey'&&![0,1].every(i=>primary?.teams[i]?.injuries?.length||base?.teams?.[i]?.injuries?.length)};
      let backup;if(Object.values(need).some(Boolean))try{backup=await api(m,sport,need);}catch{}
      if(!primary&&!backup)return base;
      const labels=parts(m),teams=labels.map((name,i)=>{
        const t=base?.ok?base.teams[i]:{name,played:0,recent:[],scope:'Match context',through:null};
        const a=primary?.teams[i],b=backup?.teams[i];
        const stats=globalThis.MatchdayComparison?MatchdayComparison.mergeStats(t.matchStats,a?.matchStats,b?.matchStats):a?.matchStats?.length?a.matchStats:b?.matchStats||t.matchStats||[];
        return {...t,matchStats:stats,statsLabel:t.statsLabel||a?.statsLabel||'Game statistics',injuries:t.injuries?.length?t.injuries:a?.injuries?.length?a.injuries:b?.injuries??a?.injuries??t.injuries};
      });
      return {...(base?.ok?base:{}),ok:true,title:m.title,teams,matchEvents:primary?.events.length?primary.events:backup?.events||[],sources:[...(base?.sources||[]),...(primary?.sources||[]),...(backup?.sources||[])],injuryNotice:backup?.injuryNotice||primary?.injuryNotice||base?.injuryNotice};
    }
    return {enrich};
  }
  globalThis.MatchdayAdditionalFeeds=Object.freeze({create,match,espn,flatten});
})();
