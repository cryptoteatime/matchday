(() => {
  'use strict';
  const URL='https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries',PAGE='https://www.espn.com/nba/injuries',TTL=120000;
  const codes='ATL BOS NO CHI CLE DAL DEN DET GS HOU IND LAC LAL MIA MIL MIN BKN NY ORL PHI PHX POR SAC SA OKC UTA WAS TOR MEM CHA'.split(' '),aliases={GSW:'GS',NYK:'NY',NOP:'NO',SAS:'SA',PHO:'PHX',BRK:'BKN'};
  const names='Atlanta Hawks|Boston Celtics|New Orleans Pelicans|Chicago Bulls|Cleveland Cavaliers|Dallas Mavericks|Denver Nuggets|Detroit Pistons|Golden State Warriors|Houston Rockets|Indiana Pacers|LA Clippers|Los Angeles Lakers|Miami Heat|Milwaukee Bucks|Minnesota Timberwolves|Brooklyn Nets|New York Knicks|Orlando Magic|Philadelphia 76ers|Phoenix Suns|Portland Trail Blazers|Sacramento Kings|San Antonio Spurs|Oklahoma City Thunder|Utah Jazz|Washington Wizards|Toronto Raptors|Memphis Grizzlies|Charlotte Hornets'.split('|');
  const text=(s,max=180)=>typeof s==='string'?s.trim().slice(0,max):'',key=s=>text(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  function match(m){
    if(m.type!=='basketball_game'||m.details?.league!=='NBA'||!Number.isFinite(Date.parse(m.start_date)))return null;
    const labels=text(m.title).split(/\s+(?:at|vs\.?|@)\s+/i),ids=labels.map(n=>{const code=/^([A-Z]{2,3})(?:\s|$)/.exec(n)?.[1],i=codes.indexOf(aliases[code]||code);if(i>=0){const tail=key(n.slice(code.length));return !tail||tail===key(names[i].split(' ').at(-1))?i+1:0;}return names.findIndex(v=>key(v)===key(n))+1;});
    return labels.length===2&&ids.every(id=>id>0)&&ids[0]!==ids[1]?{names:labels,ids:ids.map(String),start:m.start_date}:null;
  }
  function parse(value,now){
    const d=JSON.parse(value),at=Date.parse(d.timestamp);
    if(d.status!=='success'||!Number.isFinite(at)||at>now||now-at>86400000||!Array.isArray(d.injuries)||d.injuries.length>30||!Number.isInteger(d.season?.year)||new Set(d.injuries.map(t=>t?.id)).size!==d.injuries.length)throw Error('NBA availability unavailable');
    const teams=d.injuries.map(t=>{
      if(!/^(?:[1-9]|[12]\d|30)$/.test(String(t.id))||!text(t.displayName)||!Array.isArray(t.injuries)||t.injuries.length>60)throw Error('NBA availability team mismatch');
      const rows=new Map();let invalid=false;
      for(const p of t.injuries){
        const name=text(p?.athlete?.displayName),noteAt=Date.parse(p?.date),team=p?.athlete?.team;
        if(!name||String(team?.id)!==String(t.id)||key(team.displayName)!==key(t.displayName)||!Number.isFinite(noteAt)||noteAt>now){invalid=true;continue;}
        const raw=text(p.status).toLowerCase().replace(/[-_]/g,' '),status=({'out':'Out','doubtful':'Doubtful','questionable':'Questionable','probable':'Probable','available':'Available','day to day':'Day-to-day'})[raw];
        if(!status){invalid=true;continue;}
        const conflict=status==='Out'&&p.details?.fantasyStatus?.abbreviation==='GTD',description=[p.details?.side,p.details?.type,p.details?.detail].map(v=>text(v,60)).filter(v=>v&&!/not specified/i.test(v)).join(' · ');
        const row={name,status:conflict?'Uncertain':status,description,note:text(p.shortComment,500),noteAt,...(conflict?{conflict:true}:{})},old=rows.get(key(name));if(!old||row.noteAt>old.noteAt)rows.set(key(name),row);
      }
      return {id:String(t.id),name:text(t.displayName),reported:!invalid||rows.size>0,players:[...rows.values()].sort((a,b)=>['Out','Doubtful','Questionable','Uncertain','Day-to-day','Probable','Available'].indexOf(a.status)-['Out','Doubtful','Questionable','Uncertain','Day-to-day','Probable','Available'].indexOf(b.status)||a.name.localeCompare(b.name))};
    });return {at,season:d.season.year,teams};
  }
  function comparison(m,value,now=Date.now()){
    const p=match(m);if(!p||!value||value.start!==p.start||!Array.isArray(value.ids)||value.ids.join(',')!==p.ids.join(',')||!Array.isArray(value.teams)||value.teams.length!==2||!value.teams.every((t,i)=>t?.id===p.ids[i]&&Array.isArray(t.players))||!Number.isFinite(value.at)||value.at>now||now-value.at>86400000)return null;
    const stale=value.stale===true||now-value.at>15*60000;
    return {ok:true,teams:p.ids.map((id,i)=>({name:p.names[i],availability:{...value.teams[i],at:value.at,stale,source:'ESPN',url:PAGE}})),sources:[{name:'ESPN availability',url:PAGE,fetchedAt:value.at,stale}]};
  }
  function create({resource,now=Date.now}){
    async function get(m){const p=match(m);if(!p||Date.parse(p.start)>now()+24*3600000||Date.parse(p.start)<now()-12*3600000)return null;
      const r=await resource('nba-availability','league',URL,{ttl:TTL,maxStale:86400000,parse:v=>parse(v,now())}),d=r.data;
      if(!d||!Number.isFinite(d.at)||d.at>now()||now()-d.at>86400000)return null;
      return {start:p.start,ids:p.ids,at:d.at,stale:Boolean(r.stale||now()-d.at>15*60000),teams:p.ids.map(id=>d.teams.find(t=>t.id===id)||{id,reported:false,players:[]})};
    }
    async function enrich(entries){const selected=entries.filter(e=>e.game.sport==='basketball'&&match(e.milestone));await Promise.all(selected.map(async e=>{try{const result=await get(e.milestone);if(result)e.game.nbaAvailability=result;}catch{}}));}
    return {get,enrich};
  }
  globalThis.MatchdayNBAAvailability=Object.freeze({create,parse,match,comparison,TTL});
})();
