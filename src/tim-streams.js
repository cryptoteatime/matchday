(() => {
  'use strict';
  const ROOT='https://tim-streams.com';
  const key=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const leagueAliases={nba:'nationalbasketballassociation',epl:'premierleague',englishpremierleague:'premierleague',mls:'majorleaguesoccer',nfl:'nationalfootballleague',nhl:'nationalhockeyleague',ncaaf:'ncaafootball',ncaa:'ncaafootball',ncaacollegefootball:'ncaafootball',collegefootball:'ncaafootball',germanbundesliga:'bundesliga',brasileiroseriea:'brasileirao'};
  const league=s=>leagueAliases[key(s)]||key(s);
  const aliases={hammarbyif:'hammarby',ifkgoteborg:'goteborg',orgryteis:'orgryte',kalmarff:'kalmar',tractortabriz:'tractor',alquwaaljawiya:'airforce'};
  const nfl=[['ARI','Arizona Cardinals'],['ATL','Atlanta Falcons'],['BAL','Baltimore Ravens'],['BUF','Buffalo Bills'],['CAR','Carolina Panthers'],['CHI','Chicago Bears'],['CIN','Cincinnati Bengals'],['CLE','Cleveland Browns'],['DAL','Dallas Cowboys'],['DEN','Denver Broncos'],['DET','Detroit Lions'],['GB','Green Bay Packers'],['HOU','Houston Texans'],['IND','Indianapolis Colts'],['JAX','Jacksonville Jaguars'],['KC','Kansas City Chiefs'],['LV','Las Vegas Raiders'],['LAC','Los Angeles Chargers'],['LAR','Los Angeles Rams'],['MIA','Miami Dolphins'],['MIN','Minnesota Vikings'],['NE','New England Patriots'],['NO','New Orleans Saints'],['NYG','New York Giants'],['NYJ','New York Jets'],['PHI','Philadelphia Eagles'],['PIT','Pittsburgh Steelers'],['SEA','Seattle Seahawks'],['SF','San Francisco 49ers'],['TB','Tampa Bay Buccaneers'],['TEN','Tennessee Titans'],['WAS','Washington Commanders']];
  // Kalshi uses city-only NHL titles. Resolve only explicit franchise aliases.
  const nhl=[['Anaheim','Anaheim Ducks'],['Boston','Boston Bruins'],['Buffalo','Buffalo Sabres'],['Calgary','Calgary Flames'],['Carolina','Carolina Hurricanes'],['Chicago','Chicago Blackhawks'],['Colorado','Colorado Avalanche'],['Columbus','Columbus Blue Jackets'],['Dallas','Dallas Stars'],['Detroit','Detroit Red Wings'],['Edmonton','Edmonton Oilers'],['Florida','Florida Panthers'],['Los Angeles','Los Angeles Kings','LA Kings'],['Minnesota','Minnesota Wild'],['Montreal','Montreal Canadiens'],['Nashville','Nashville Predators'],['New Jersey','New Jersey Devils','NJ Devils'],['New York I','New York Islanders','NY Islanders'],['New York R','New York Rangers','NY Rangers'],['Ottawa','Ottawa Senators'],['Philadelphia','Philadelphia Flyers'],['Pittsburgh','Pittsburgh Penguins'],['San Jose','San Jose Sharks','SJ Sharks'],['Seattle','Seattle Kraken'],['St. Louis','St Louis Blues','St. Louis Blues'],['Tampa Bay','Tampa Bay Lightning','TB Lightning'],['Toronto','Toronto Maple Leafs'],['Utah','Utah Mammoth','Utah Hockey Club'],['Vancouver','Vancouver Canucks'],['Vegas','Vegas Golden Knights'],['Washington','Washington Capitals'],['Winnipeg','Winnipeg Jets']];
  const nba=[['ATL','Atlanta Hawks'],['BOS','Boston Celtics'],['BKN','Brooklyn Nets'],['CHA','Charlotte Hornets'],['CHI','Chicago Bulls'],['CLE','Cleveland Cavaliers'],['DAL','Dallas Mavericks'],['DEN','Denver Nuggets'],['DET','Detroit Pistons'],['GS','Golden State Warriors','GSW Warriors'],['HOU','Houston Rockets'],['IND','Indiana Pacers'],['LAC','Los Angeles Clippers','LA Clippers'],['LAL','Los Angeles Lakers','LA Lakers'],['MEM','Memphis Grizzlies'],['MIA','Miami Heat'],['MIL','Milwaukee Bucks'],['MIN','Minnesota Timberwolves'],['NO','New Orleans Pelicans','NOP Pelicans'],['NY','New York Knicks','NYK Knicks'],['OKC','Oklahoma City Thunder'],['ORL','Orlando Magic'],['PHI','Philadelphia 76ers'],['PHX','Phoenix Suns'],['POR','Portland Trail Blazers'],['SAC','Sacramento Kings'],['SA','San Antonio Spurs','SAS Spurs'],['TOR','Toronto Raptors'],['UTA','Utah Jazz'],['WAS','Washington Wizards']];
  const brazil={interrs:'internacional',internacionalrs:'internacional',scinternacionalrs:'internacional',sportclubinternacional:'internacional',vitoriaba:'vitoria',ecvitoriaba:'vitoria',ecvitoria:'vitoria',vitoriasalvador:'vitoria',botafogorj:'botafogo',saopaolo:'saopaulo'};
  function team(value,sport,competition){
    let id=key(String(value||'').replace(/\b(?:FC|SC|PFC|FSC)\b/gi,''));
    if(sport==='basketball'&&league(competition)==='nationalbasketballassociation'){const found=nba.filter(([code,name,...more])=>[name,code+' '+name.split(' ').at(-1),...more].some(n=>key(n)===id));if(found.length===1)return key(found[0][0]);}
    if(sport==='nfl'){for(const [code,name] of nfl){const nickname=name.split(' ').at(-1);if([name,nickname,code+' '+nickname].some(n=>key(n)===id))return code.toLowerCase();}}
    if(sport==='hockey'&&league(competition)==='nationalhockeyleague'){const found=nhl.filter(names=>names.some(n=>key(n)===id));if(found.length===1)return key(found[0][0]);}
    if(sport==='soccer'&&['brasileirao','brasileiroseriea'].includes(league(competition)))return brazil[id]||id;
    return aliases[id]||id;
  }
  function startTime(value){
    if(typeof value!=='string')return null;
    if(/(?:Z|[+-]\d{2}:\d{2})$/.test(value)){const t=Date.parse(value);return Number.isFinite(t)?t:null;}
    const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);if(!m)return null;
    const wanted=m.slice(1).map(Number),naive=Date.UTC(wanted[0],wanted[1]-1,wanted[2],wanted[3],wanted[4],wanted[5]||0);
    const parts=t=>{const p=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date(t));const n=type=>Number(p.find(x=>x.type===type)?.value);return [n('year'),n('month'),n('day'),n('hour'),n('minute'),n('second')];};
    const offsets=new Set([-18,0,18].map(h=>{const t=naive+h*3600000,p=parts(t);return Date.UTC(p[0],p[1]-1,p[2],p[3],p[4],p[5])-t;}));
    const matches=[...offsets].map(o=>naive-o).filter(t=>parts(t).every((n,i)=>n===(wanted[i]||0)));
    // The site's naive times use New York. Reject DST folds/gaps rather than guessing.
    return matches.length===1?matches[0]:null;
  }
  function slim(data){
    if(!Array.isArray(data.events)||data.events.length>1000||!Array.isArray(data.genres))throw new Error('Tim Streams listings unavailable');
    return data.events.flatMap(e=>{
      if(!e||typeof e!=='object')return [];
      const genre=data.genres.filter(g=>String(g.id)===String(e.genre));if(genre.length!==1)return [];
      const category=genre[0],sub=(category.sub_categories||[]).filter(s=>String(s.id)===String(e.sub_genre));
      const sport=/^(Soccer|Football)$/i.test(category.name)?'soccer':/^American Football$/i.test(category.name)?(league(sub[0]?.name)==='nationalfootballleague'?'nfl':league(sub[0]?.name)==='ncaafootball'?'ncaaf':null):/^(Ice )?Hockey$/i.test(category.name)?'hockey':/^Tennis$/i.test(category.name)?'tennis':/^Basketball$/i.test(category.name)&&league(sub[0]?.name)==='nationalbasketballassociation'?'basketball':null;
      const at=startTime(e.time);
      if(!sport||e.isevent!==true||e.vip===true||!Array.isArray(e.streams)||!e.streams.some(s=>s.vip!==true&&typeof s.url==='string'&&s.url)||!Number.isFinite(at)||typeof e.url!=='string'||!/^[a-z0-9][a-z0-9_-]{0,199}$/i.test(e.url)||typeof e.name!=='string')return [];
      if(sport!=='tennis'&&sub.length!==1)return [];
      return [{sport,league:sub[0]?.name||'',start:at,title:e.name,slug:e.url}];
    });
  }
  function match(game,entries,now=Date.now()){
    const names=String(game.title||'').split(/\s+(?:vs\.?|at|@)\s+/i).map(n=>team(n,game.sport,game.league)),start=Date.parse(game.start);
    if(names.length!==2||new Set(names).size!==2||names.some(n=>!n)||!Number.isFinite(start)||start<now-18*3600000||start>now+48*3600000)return null;
    const matches=entries.filter(e=>{
      if(e.sport!==game.sport||Math.abs(e.start-start)>30*60000||game.sport!=='tennis'&&league(e.league)!==league(game.league))return false;
      const other=e.title.split(/\s+(?:vs?\.?|at|@)\s+/i).map(n=>team(n,e.sport,e.league));
      return other.length===2&&names.every(n=>other.includes(n));
    });
    return matches.length===1?{source:'Tim Streams',slug:matches[0].slug,start:game.start}:null;
  }
  function create({fetch:request,storage,now=Date.now}){
    let state={},flight;const ready=storage.get('matchdayTimStreams').then(s=>{const v=s.matchdayTimStreams;if(v&&Number.isFinite(v.at)&&Array.isArray(v.entries))state=v;}).catch(()=>{});
    async function refresh(){
      await ready;if(flight)await flight;if(now()<(state.blockedUntil||0)||now()-(state.at||0)<5*60000)return;
      if(!flight)flight=(async()=>{
        state={at:now(),entries:[]};
        try{const r=await request(ROOT+'/api/live-upcoming',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(5000)});if(r.ok)state.entries=slim(await r.json());else if(r.status===429){const retry=r.headers?.get('Retry-After'),n=Number(retry);state.blockedUntil=now()+Math.max(5*60000,retry&&Number.isFinite(n)?n*1000:Math.max(0,Date.parse(retry)-now())||0);}}catch{}
        await storage.set({matchdayTimStreams:state}).catch(()=>{});
      })().finally(()=>{flight=null;});await flight;
    }
    return {async enrich(active){if(!active.length)return;await refresh();for(const {game:g} of active){const found=match(g,state.entries,now());delete g.timBroadcast;if(found)g.timBroadcast=found;}}};
  }
  globalThis.MatchdayTimStreams={startTime,slim,match,create,teamKey:team,nbaTeamKey:value=>{const id=team(value,'basketball','NBA');return nba.some(([code])=>key(code)===id)?id:null;}};
})();
