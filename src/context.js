(() => {
  'use strict';
  const HOUR=3600000,DAY=24*HOUR;
  const leagues={'Champions League':['CL',null],'EFL Championship':['ELC','E1'],'EFL League One':[null,'E2'],'EFL League Two':[null,'E3'],'English National League':[null,'EC'],'Scottish Premiership':[null,'SC0'],'Serie B':[null,'I2'],EPL:['PL','E0'], 'English Premier League':['PL','E0'], 'Championship':['ELC','E1'],Bundesliga:['BL1','D1'], 'German Bundesliga':['BL1','D1'], 'Serie A':['SA','I1'],'La Liga':['PD','SP1'],'Ligue 1':['FL1','F1'],Eredivisie:['DED','N1'],'Primeira Liga':['PPL','P1'],'Brasileiro Serie A':['BSA',null],'Greece Super League':[null,'G1'],'La Liga 2':[null,'SP2'],'Ligue 2':[null,'F2']};
  const apiLeagues={'Serie C':['Italy',['Serie C - Girone A','Serie C - Girone B','Serie C - Girone C','Serie C']], 'Champions League':[['World','Europe'],['UEFA Champions League','Champions League']],Championship:['England',['Championship']],'AFC Champions League':[['World','Asia'],['AFC Champions League','AFC Champions League Elite']],'AFC Champions League Elite':[['World','Asia'],['AFC Champions League Elite','AFC Champions League']],'AFC Champions League Two':[['World','Asia'],['AFC Cup','AFC Champions League Two']],'Chinese Super League':['China',['Super League']],'China Super League':['China',['Super League']],'Japan J2 League':['Japan',['J2 League']],'English National League':['England',['National League']],'La Liga 2':['Spain',['Segunda División','Segunda Division']],'Ligue 2':['France',['Ligue 2']],Eredivisie:['Netherlands',['Eredivisie']],'Primeira Liga':['Portugal',['Primeira Liga']],'EFL Championship':['England',['Championship']],'EFL League One':['England',['League One']],'EFL League Two':['England',['League Two']],'Scottish Premiership':['Scotland',['Premiership']],'Colombian Liga DIMAYOR':['Colombia',['Primera A']],'South African Premiership':['South-Africa',['Premier Soccer League']],'Indian Super League':['India',['Indian Super League']],'Serie B':['Italy',['Serie B']],EPL:['England',['Premier League']], 'English Premier League':['England',['Premier League']], 'La Liga':['Spain',['La Liga']], 'Spanish Liga F':['Spain',['Primera Division Women','Liga F','Primera Division Femenina']], 'Serie A':['Italy',['Serie A']], Bundesliga:['Germany',['Bundesliga']], 'German Bundesliga':['Germany',['Bundesliga']], 'Ligue 1':['France',['Ligue 1']], MLS:['USA',['Major League Soccer']], 'Egyptian Premier League':['Egypt',['Premier League']], Allsvenskan:['Sweden',['Allsvenskan']], 'Greece Super League':['Greece',['Super League 1']]};
  const aliases={neomsc:'neom',alsuqoorclub:'neom',alsuqorclub:'neom',alsuquorclub:'neom',alsuqoor:'neom',alsuqor:'neom',alsuquor:'neom',neomsportsclub:'neom',neomsportclub:'neom',psg:'parissg',asroma:'roma',vikingfk:'viking',virtusentella:'entella',bodoglimt:'bodoeglimt',fkbodoglimt:'bodoeglimt',fkbodoeglimt:'bodoeglimt',lasklinz:'lask',newcastlejets:'newcastle',kashiwareysol:'kashiwa',daejeonhanacitizen:'daejeoncitizen',conganhanoi:'congan',visselkobe:'kobe',buriramunited:'buriram',shababalahlidubai:'shababalahli',manutd:'manchesterunited',manunited:'manchesterunited',manchestercity:'mancity',manchesterutd:'manchesterunited',newcastleunited:'newcastle',wolverhamptonwanderers:'wolves',wolverhampton:'wolves',brightonandhovealbion:'brighton',nottinghamforest:'nottmforest',tottenhamhotspur:'tottenham',westhamunited:'westham',borussiamonchengladbach:'mgladbach',borussiamgladbach:'mgladbach',bayernmunchen:'bayernmunich',internazionalemilano:'inter',internazionale:'inter',intermilan:'inter',acmilan:'milan',athleticclub:'athbilbao',athleticbilbao:'athbilbao',atleticodemadrid:'athmadrid',atleticomadrid:'athmadrid',parissaintgermain:'parissg',asterastripolis:'asterastripolis',asterastripolisakt:'asterastripolis',aristhessaloniki:'aris'};
  function identity(name) {
    let value=String(name||'').replace(/[øłßæœðþ]/gi,c=>({ø:'o',ł:'l',ß:'ss',æ:'ae',œ:'oe',ð:'d',þ:'th'}[c.toLowerCase()])).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,'and').replace(/\b(fc|afc|cf|sc|ac|ssc|sv|vfb|vfl|1900|1909|1899|04)\b/g,'').replace(/[^a-z0-9]/g,'');
    return ({norwichcity:'norwich',queensparkrangers:'qpr',rbleipzig:'leipzig',psveindhoven:'eindhoven',kbeerschotva:'beerschot',clubbruggekviinxt:'clubnxtu23',clubbruggekvii:'clubnxtu23',clubbruggeii:'clubnxtu23',clubnxt:'clubnxtu23'})[value]||aliases[value]||value;
  }
  function csv(text) {
    const rows=[];let row=[],value='',quoted=false;
    text=String(text).replace(/^\uFEFF/,'');
    for(let i=0;i<text.length;i++) {
      const ch=text[i];
      if(ch==='"') {if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}
      else if(!quoted&&(ch===','||ch==='\n'||ch==='\r')) {row.push(value);value='';if(ch!==','){if(ch==='\r'&&text[i+1]==='\n')i++;if(row.some(Boolean))rows.push(row);row=[];}}
      else value+=ch;
    }
    if(quoted)throw new Error('Invalid CSV response');
    if(value||row.length){row.push(value);rows.push(row);}
    const headers=rows.shift();if(!headers?.length||headers[0].startsWith('<'))throw new Error('Invalid results feed');
    return rows.filter(r=>r.length===headers.length).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]])));
  }
  const number=value=>value!==null&&value!==undefined&&String(value).trim()!==''&&Number.isFinite(Number(value))?Number(value):null;
  const dateOnly=stamp=>new Date(stamp).toISOString().slice(0,10);
  function sides(m) {return String(m.title||'').split(/\s+(?:at|vs\.?|@)\s+/i);}
  function rollup(name,games,scope='Season results') {
    games=[...new Map(games.filter(g=>Number.isFinite(g.for)&&Number.isFinite(g.against)&&g.for>=0&&g.against>=0&&Number.isFinite(Date.parse(g.date))).map(g=>[g.key||[g.date,g.opponent,g.for,g.against].join('|'),g])).values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
    const wins=games.filter(g=>(g.result|| (g.for>g.against?'W':g.for<g.against?'L':'D'))==='W').length;
    const draws=games.filter(g=>(g.result|| (g.for>g.against?'W':g.for<g.against?'L':'D'))==='D').length;
    const scored=games.reduce((s,g)=>s+g.for,0),conceded=games.reduce((s,g)=>s+g.against,0);
    return {name,scope,played:games.length,record:games.length?`${wins}–${draws}–${games.length-wins-draws}`:null,recordLabel:'W–D–L',scored,conceded,averageFor:games.length?scored/games.length:null,averageAgainst:games.length?conceded/games.length:null,recent:games.slice(0,5),through:games[0]?.date||null,injuries:null};
  }
  function resultsFor(names,matches,scope,{partial=false}={}) {
    const ids=names.map(identity);
    if(ids.length!==2||ids.some(x=>!x)||ids[0]===ids[1])throw new Error('Teams could not be matched safely');
    // Do not merge similarly named teams or use substring/fuzzy matches.
    const originals=new Map();for(const m of matches)for(const name of [m.home,m.away]){const key=identity(name);if(!originals.has(key))originals.set(key,new Set());originals.get(key).add(name);}
    if(!partial&&ids.some(id=>!originals.has(id)||originals.get(id).size!==1)||partial&&!ids.some(id=>originals.get(id)?.size===1))throw new Error('Team coverage unavailable or ambiguous');
    return ids.map((id,i)=>rollup(names[i],matches.filter(g=>originals.get(id)?.size===1&&(identity(g.home)===id||identity(g.away)===id)).map(g=>({key:g.key,date:g.date,opponent:identity(g.home)===id?g.away:g.home,for:identity(g.home)===id?g.homeScore:g.awayScore,against:identity(g.home)===id?g.awayScore:g.homeScore})),scope));
  }
  function makeError(message,code='unavailable'){const error=new Error(message);error.code=code;return error;}
  function supports(m,sport) {
    return sport==='tennis'||sport==='nfl'||sport==='ncaaf'||sport==='soccer'&&Boolean(leagues[m.details?.league]||apiLeagues[m.details?.league])||sport==='hockey'&&(m.details?.league==='NHL'||Array.isArray(m.details?.away_last_games)&&Array.isArray(m.details?.home_last_games));
  }
  function create({fetch,storage,now=()=>Date.now()}) {
    let saved={},quota={},writes=Promise.resolve();const flights=new Map(),keyVersions={};
    const ready=storage.get(['matchdayContextCache','matchdayContextQuota']).then(v=>{saved=v.matchdayContextCache||{};quota=v.matchdayContextQuota||{};});
    const persist=()=>{writes=writes.catch(()=>{}).then(()=>storage.set({matchdayContextCache:saved,matchdayContextQuota:quota}));return writes;};
    function trimCache(){
      const protectedProvider=p=>['football-data','cfbd','api-football','api-hockey','api-nfl'].includes(p);
      const priority=r=>Number(now()-r.at<(r.ttl??6*HOUR))*2+Number(protectedProvider(r.provider)&&now()-r.at<(r.ttl??6*HOUR));
      const keys=Object.keys(saved).sort((a,b)=>priority(saved[a])-priority(saved[b])||saved[a].at-saved[b].at);
      let size=keys.reduce((n,k)=>n+(k.length+JSON.stringify(saved[k]).length)*2,0);
      while(keys.length>256||size>2000000){const k=keys.shift();if(!k)break;size-=(k.length+JSON.stringify(saved[k]).length)*2;delete saved[k];}
    }
    async function reserve(provider) {
      const time=now(),day=new Date(time).toISOString().slice(0,10),month=new Date(time).toISOString().slice(0,7),minute=Math.floor(time/60000);
      const q=quota[provider]||{};
      if(time<(q.blockedUntil||0))throw makeError('Free feed is cooling down after a rate limit','quota');
      q.requests=(q.requests||[]).filter(t=>time-t<60000);
      if(q.month!==month){q.month=month;q.monthUsed=0;}if(q.minute!==minute){q.minute=minute;q.minuteUsed=0;}
      if(q.day!==day){q.day=day;q.dayUsed=0;}
      if((provider==='espn-standings'&&(q.requests.length>=4||q.dayUsed>=80))||(provider==='espn-details'&&q.requests.length>=4)||(provider==='espn-hockey-live'&&q.requests.length>=12)||(provider==='espn-roster'&&(q.requests.length>=4||q.dayUsed>=60))||(['kalshi-events','nhl-live'].includes(provider)&&q.requests.length>=24)||(provider==='tennis-explorer'&&q.requests.length>=12)||(['api-football','api-hockey','api-nfl'].includes(provider)&&(q.dayUsed>=90||q.requests.length>=9))||(provider==='football-data'&&q.requests.length>=9)||(provider==='cfbd'&&q.monthUsed>=950))throw makeError('Free-tier request budget reached','quota');
      q.dayUsed++;q.monthUsed++;q.minuteUsed++;q.requests.push(time);quota[provider]=q;await persist();
    }
    async function resource(provider,key,url,{headers={},ttl=6*HOUR,maxStale=7*DAY,parse=JSON.parse}={}) {
      await ready;const id=provider+':'+key,old=saved[id];
      if(old&&now()-old.at>=-60000&&now()-old.at<ttl)return {...old,cached:true};
      const failed=quota[provider]?.failures?.[id];
      if(failed&&now()<failed.until){if(old&&now()-old.at<=maxStale)return {...old,stale:true,notice:failed.message,cached:true};throw makeError(failed.message);}
      if(flights.has(id))return flights.get(id);
      const version=keyVersions[provider]||0;
      const task=(async()=>{
        let reserved=false;
        try {
          await reserve(provider);reserved=true;
          const response=await fetch(url,{credentials:'omit',cache:'no-store',headers,...(provider.startsWith('api-')?{redirect:'error'}:{}),signal:AbortSignal.timeout(15000)});
          if(version!==(keyVersions[provider]||0))throw makeError('Saved key changed; retry the lookup');
          if(!response.ok) {
            if(response.status===429){const raw=response.headers?.get('Retry-After');const duration=raw&&Number.isFinite(Number(raw))?Number(raw)*1000:raw&&Number.isFinite(Date.parse(raw))?Date.parse(raw)-now():HOUR;quota[provider].blockedUntil=now()+Math.max(60000,duration);await persist();}
            if(response.status===401||response.status===403){quota[provider].blockedUntil=now()+5*60000;await persist();}
            throw makeError(response.status===429?'Free feed rate limit reached':response.status===401||response.status===403?'Feed access unavailable; check the free API key':'Feed temporarily unavailable',response.status===429?'quota':'unavailable');
          }
          const data=parse(await response.text());
          if(version!==(keyVersions[provider]||0))throw makeError('Saved key changed; retry the lookup');
          const result={data,at:now(),updated:response.headers?.get('Last-Modified')||null,url,provider,ttl};saved[id]=result;
          if(quota[provider]?.failures)delete quota[provider].failures[id];trimCache();
          await persist();return result;
        }catch(error){if(version!==(keyVersions[provider]||0))throw error;if(provider.startsWith('api-')&&error.cooldown)quota[provider].blockedUntil=Math.max(quota[provider].blockedUntil||0,now()+error.cooldown);
          if(reserved&&error.code!=='quota'){
            const q=quota[provider],failures=q.failures||(q.failures={});failures[id]={until:now()+Math.max(2*60000,error.retryAfterMs||0),message:'Feed temporarily unavailable. Try again shortly.'};
            for(const k of Object.keys(failures).sort((a,b)=>failures[b].until-failures[a].until).slice(100))delete failures[k];await persist();
          }else if(error.cooldown)await persist();
          if(old&&now()-old.at<=maxStale)return {...old,stale:true,notice:error.message,cached:true};throw error;}
      })().finally(()=>flights.delete(id));flights.set(id,task);return task;
    }
    const source=(name,r,extra={})=>({name,url:r.url,fetchedAt:r.at,updated:r.updated,stale:Boolean(r.stale),cached:Boolean(r.cached),...extra});
    async function nfl(m) {
      const labels=sides(m),year=Number(m.details?.season?.year)||new Date(m.start_date).getUTCFullYear();
  const aliases={WSH:'WAS',LAR:'LA',JAC:'JAX',ARZ:'ARI'};
      const codes=labels.map(s=>{const c=/^([A-Z]{2,3})\b/.exec(s)?.[1];return aliases[c]||c;});
      if(labels.length!==2||codes.some(c=>!c))throw makeError('NFL team identifiers unavailable');
      const parse=text=>csv(text).filter(g=>Number(g.season)===year&&g.game_type==='REG').map(g=>({key:g.game_id,date:g.gameday,home:g.home_team,away:g.away_team,homeScore:number(g.home_score),awayScore:number(g.away_score)}));
      let r,backup=false;try{r=await resource('nflverse','games-'+year,'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv',{parse});}catch{backup=true;r=await resource('nflverse-mirror','games-'+year,'https://github.com/nflverse/nfldata/raw/refs/heads/master/data/games.csv',{parse});}
      const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now()));
      const games=r.data.filter(g=>g.date<today&&g.date<dateOnly(m.start_date)&&g.homeScore!==null&&g.awayScore!==null);
      const teams=resultsFor(codes,games,'Regular season',{partial:true});teams.forEach((t,i)=>{t.name=labels[i];t.record=t.record?`${t.record.split('–')[0]}–${t.record.split('–')[2]}–${t.record.split('–')[1]}`:null;t.recordLabel='W–L–T';t.recent.forEach(g=>{if(g.for===g.against)g.result='T';});});
      const sources=[source('nflverse results',r,{backup})];let injuryNotice='Injury reports unavailable';
      try {
        const injuries=await resource('nflverse','injuries-'+year,`https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_${year}.csv`,{ttl:6*HOUR,maxStale:36*HOUR,parse:text=>csv(text).filter(v=>Number(v.season)===year)});
        const week=Number(m.details?.season?.week);
        if((!m.details?.season?.type||m.details.season.type==='REG')&&week&&injuries.data.some(v=>Number(v.week)===week)){
          teams.forEach((t,i)=>{t.injuries=injuries.data.filter(v=>v.team===codes[i]&&Number(v.week)===week&&(v.game_type||v.season_type)==='REG').map(v=>({name:v.full_name,status:v.report_status||v.practice_status||'Reported',description:v.report_primary_injury||v.practice_primary_injury||''}));});
          injuryNotice=`Week ${week} injury reports; daily feed, not live medical updates`;
        }
        sources.push(source('nflverse injuries',injuries));
      }catch{}
      return {teams,sources,injuryNotice};
    }
    async function soccer(m,keys) {
      const config=leagues[m.details?.league],labels=sides(m);
      if(!config)throw makeError('This soccer league is not covered by the free feeds');
      const start=new Date(m.start_date),year=config[0]==='BSA'?start.getUTCFullYear():start.getUTCMonth()<6?start.getUTCFullYear()-1:start.getUTCFullYear();
      let primaryError,r,teams;
      if(config[0]&&keys.footballData){try{
        r=await resource('football-data',`${config[0]}-${year}`,`https://api.football-data.org/v4/competitions/${config[0]}/matches?season=${year}&status=FINISHED`,{headers:{'X-Auth-Token':keys.footballData},parse:text=>{const d=JSON.parse(text);if(!Array.isArray(d.matches))throw makeError('Results coverage unavailable');return d.matches.filter(g=>g.status==='FINISHED').map(g=>({key:g.id,date:g.utcDate,home:g.homeTeam.name,away:g.awayTeam.name,homeScore:number(g.score?.fullTime?.home),awayScore:number(g.score?.fullTime?.away)}));}});
        teams=resultsFor(labels,r.data.filter(g=>Date.parse(g.date)<Date.parse(m.start_date)&&g.homeScore!==null&&g.awayScore!==null),'Season results',{partial:true});
        if(!r.stale)return {teams,sources:[source('football-data.org',r)],injuryNotice:'No verified injury feed for this competition'};
      }catch(e){primaryError=e;}}
      if(config[1]){try{
        const season=String(year).slice(-2)+String(year+1).slice(-2);
        const backup=await resource('football-csv',`${season}-${config[1]}`,`https://www.football-data.co.uk/mmz4281/${season}/${config[1]}.csv`,{parse:text=>csv(text).map(g=>{const parts=g.Date?.split('/')||[];const y=parts[2]?.length===2?'20'+parts[2]:parts[2];return {date:`${y}-${parts[1]}-${parts[0]}`,home:g.HomeTeam,away:g.AwayTeam,homeScore:number(g.FTHG),awayScore:number(g.FTAG)};})});
        const t=resultsFor(labels,backup.data.filter(g=>Date.parse(g.date)<Date.parse(m.start_date)&&g.homeScore!==null&&g.awayScore!==null),'Available season results',{partial:true});
        const through=t.map(x=>Date.parse(x.through)).filter(Number.isFinite);
        return {teams:t,sources:[source('Football-Data.co.uk',backup,{backup:true,stale:backup.stale||!through.length||now()-Math.min(...through)>10*DAY})],injuryNotice:'Injury reports unavailable',notice:primaryError?.code==='quota'?'Free primary quota reached; using results backup':!keys.footballData&&config[0]?'Using free results backup. Add a football-data.org free key for the primary feed.':'Results backup; coverage can lag'};
      }catch(e){primaryError=primaryError||e;}}
      if(teams)return {teams,sources:[source('football-data.org',r)],injuryNotice:'Injury reports unavailable',notice:'Using cached results'};
      throw primaryError||makeError(config[0]?'Add a free football-data.org key in Settings':'Free results are unavailable for this matchup');
    }
    async function apiFixture(m,keys) {
      const config=apiLeagues[m.details?.league],labels=sides(m),start=Date.parse(m.start_date);
      if(!config||!keys.apiFootball||labels.length!==2||!Number.isFinite(start))throw makeError('Additional soccer coverage unavailable');
      const women=m.details.league==='Spanish Liga F';
      const club=n=>{const key=identity(String(n||'').replace(women?/\(w\)|\bwomen(?:'s)?\b|\bw\b/gi:/$^/g,''));return m.details.league==='Champions League'&&key==='sabahmasazir'?'sabahfk':key;};
      const validId=n=>Number.isSafeInteger(n)&&n>0;
      const get=(name,params,ttl=6*HOUR)=>resource('api-football',name,'https://v3.football.api-sports.io/'+(name.startsWith('injuries-')?'injuries':name.startsWith('events-')?'fixtures/events':name.startsWith('statistics-')?'fixtures/statistics':'fixtures')+'?'+new URLSearchParams(params),{headers:{'x-apisports-key':keys.apiFootball},ttl,maxStale:DAY,parse:text=>{
        const d=JSON.parse(text);
        if(!d||d.errors&&Object.keys(d.errors).length){const e=makeError('Additional soccer feed unavailable; free plan coverage or quota may be limited');if(/rate|limit|quota/i.test(JSON.stringify(d?.errors)))e.cooldown=DAY;else e.retryAfterMs=6*HOUR;throw e;}
        if(!Array.isArray(d.response)||d.paging?.total>1)throw makeError('Incomplete soccer results');
        return d.response;
      }});
      const day=dateOnly(m.start_date),fixtures=await get('date-'+day,{date:day,timezone:'UTC'});
      const matched=fixtures.data.filter(f=>validId(f.fixture?.id)&&validId(f.league?.id)&&Number.isInteger(f.league?.season)&&(Array.isArray(config[0])?config[0]:[config[0]]).some(c=>identity(c)===identity(f.league.country))&&config[1].some(n=>identity(n)===identity(f.league.name))&&Math.abs(Date.parse(f.fixture.date)-start)<=30*60000&&validId(f.teams?.home?.id)&&validId(f.teams?.away?.id)&&f.teams.home.id!==f.teams.away.id&&labels.every(n=>[f.teams.home,f.teams.away].some(t=>club(t.name)===club(n))));
      if(matched.length!==1)throw makeError('Additional soccer match coverage unavailable or ambiguous');
      const fixture=matched[0],clubs=labels.map(n=>[fixture.teams.home,fixture.teams.away].find(t=>club(t.name)===club(n)));
      if(clubs[0].id===clubs[1].id)throw makeError('Teams could not be matched safely');
      return {get,fixture,clubs,labels,fixtures};
    }
    async function apiSoccer(m,keys) {
      const {get,fixture,clubs,labels,fixtures}=await apiFixture(m,keys),start=Date.parse(m.start_date);
      const histories=await Promise.all(clubs.map(t=>get(`team-${t.id}-${fixture.league.id}-${fixture.league.season}`,{team:t.id,league:fixture.league.id,season:fixture.league.season,timezone:'UTC'}).catch(()=>null)));
      const teams=histories.map((r,i)=>rollup(labels[i],(r?.data||[]).filter(f=>f.league?.id===fixture.league.id&&f.league?.season===fixture.league.season&&['FT','AET','PEN'].includes(f.fixture?.status?.short)&&Date.parse(f.fixture.date)<start&&[f.teams?.home?.id,f.teams?.away?.id].includes(clubs[i].id)).map(f=>{
        const home=f.teams.home.id===clubs[i].id,scores=f.score?.fulltime||{};
        // Keep goals and W/D/L at regulation time; penalties are not goals.
        const hs=number(scores.home)??(f.fixture.status.short==='FT'?number(f.goals?.home):null),as=number(scores.away)??(f.fixture.status.short==='FT'?number(f.goals?.away):null);
        return {key:f.fixture.id,date:f.fixture.date,opponent:home?f.teams.away.name:f.teams.home.name,for:home?hs:as,against:home?as:hs};
      }),'Available league season'));
      if(teams.every(t=>!t.played))throw makeError('Additional soccer season results unavailable');
      const sources=[source('API-Football match',fixtures,{backup:true}),...histories.filter(Boolean).map(r=>source('API-Football results',r,{backup:true}))];
      let injuryNotice='No verified injury report available';
      try {
        const injuries=await get('injuries-'+fixture.fixture.id,{fixture:fixture.fixture.id},DAY);
        if(!injuries.stale&&injuries.data.length){
          teams.forEach((t,i)=>{t.injuries=injuries.data.filter(v=>v.fixture?.id===fixture.fixture.id&&v.team?.id===clubs[i].id&&typeof v.player?.name==='string').map(v=>({name:v.player.name,status:v.player.type||'Reported',description:v.player.reason||''}));});
          if(teams.some(t=>t.injuries.length)){sources.push(source('API-Football injuries',injuries));injuryNotice='Fixture injury/suspension reports; not live medical updates';}
        }
      }catch{}
      return {teams,sources,injuryNotice,notice:'Additional soccer feed; available season coverage varies'};
    }
    async function soccerWithBackup(m,keys) {
      let primary,error;
      try{primary=await soccer(m,keys);if(!primary.sources?.some(s=>s.stale))return primary;}catch(e){error=e;}
      if(keys.apiFootball&&apiLeagues[m.details?.league]){try{return await apiSoccer(m,keys);}catch(e){error=e;}}
      if(primary)return primary;
      throw error||makeError('Soccer comparison unavailable');
    }
    async function soccerExtras(m,keys) {
      const {get,fixture,clubs}=await apiFixture(m,keys);
      const result=await get('match-'+fixture.fixture.id,{ids:fixture.fixture.id,timezone:'UTC'},5*60000);
      const matches=result.data.filter(f=>f.fixture?.id===fixture.fixture.id&&f.league?.id===fixture.league.id&&f.teams?.home?.id===fixture.teams.home.id&&f.teams?.away?.id===fixture.teams.away.id);
      if(matches.length!==1||result.stale)return null;
      const f=matches[0],str=v=>typeof v==='string'?v.slice(0,150):null;
      const teams=clubs.map(club=>{
        const lineup=f.lineups?.filter(l=>l.team?.id===club.id),stats=f.statistics?.filter(l=>l.team?.id===club.id),players=f.players?.filter(l=>l.team?.id===club.id);
        return {lineup:lineup?.length===1?{formation:str(lineup[0].formation),starters:(lineup[0].startXI||[]).slice(0,15).filter(p=>Number.isSafeInteger(p.player?.id)&&str(p.player.name)).map(p=>({id:p.player.id,name:str(p.player.name),position:str(p.player.pos)}))}:null,
          matchStats:stats?.length===1?(stats[0].statistics||[]).filter(s=>['Shots on Goal','Total Shots','Ball Possession','expected_goals','Red Cards'].includes(s.type)&&(['string','number'].includes(typeof s.value))).map(s=>({name:s.type,value:String(s.value).slice(0,20)})):[],
          players:players?.length===1?(players[0].players||[]).slice(0,30).filter(p=>Number.isSafeInteger(p.player?.id)&&p.statistics?.length===1).map(p=>({id:p.player.id,name:str(p.player.name),minutes:number(p.statistics[0].games?.minutes),goals:number(p.statistics[0].goals?.total),assists:number(p.statistics[0].goals?.assists),rating:str(p.statistics[0].games?.rating)})):[]};
      });
      let injuries;
      try{injuries=await get('injuries-'+fixture.fixture.id,{fixture:fixture.fixture.id},DAY);}catch{}
      if(injuries&&!injuries.stale&&injuries.data.length)teams.forEach((t,i)=>{t.injuries=injuries.data.filter(v=>v.fixture?.id===fixture.fixture.id&&v.team?.id===clubs[i].id&&typeof v.player?.name==='string').map(v=>({name:str(v.player.name),status:str(v.player.type)||'Reported',description:str(v.player.reason)||''}));});
      return {teams,sources:[source('API-Football match context',result),...(injuries&&!injuries.stale?[source('API-Football availability',injuries)]:[])]};
    }
    function kalshiHockey(m) {
      const d=m.details||{},labels=sides(m);
      if(labels.length!==2||!Array.isArray(d.away_last_games)&&!Array.isArray(d.home_last_games))throw makeError('Free hockey history is unavailable for this league');
      const teams=(/\s(?:at|@)\s/i.test(m.title)?[d.away_last_games,d.home_last_games]:[d.home_last_games,d.away_last_games]).map((rows,i)=>rollup(labels[i],(rows||[]).map(g=>({date:g.date,opponent:'Opponent',for:number(g.points),against:number(g.opponent_points),result:g.winner===true?'W':g.winner===false?'L':undefined})).filter(g=>Date.parse(g.date)<Date.parse(m.start_date)),'Recent games only'));
      teams.forEach(t=>{t.record=t.record?`${t.record.split('–')[0]}–${t.record.split('–')[2]}`:null;t.recordLabel='W–L';});
      return {teams,sources:[{name:'Kalshi recent-game feed',url:'https://docs.kalshi.com/api-reference/milestone/get-milestone',fetchedAt:now(),updated:m.last_updated_ts,backup:true}],notice:'Recent games only; this is not a full-season record',injuryNotice:'Injury freshness could not be verified; no current injury list shown'};
    }
    async function hockey(m) {
      if(m.details?.league!=='NHL')return kalshiHockey(m);
      try {
        const standings=await resource('nhl','standings','https://api-web.nhle.com/v1/standings/now',{ttl:3*HOUR,parse:text=>{const d=JSON.parse(text);if(!Array.isArray(d.standings))throw makeError('NHL standings unavailable');return d.standings;}});
        const labels=sides(m),names={'newyorki':'NYI','newyorkr':'NYR','utah':'UTA'};
        const clubs=labels.map(name=>{const exact=standings.data.filter(s=>s.teamAbbrev?.default===names[identity(name)]||identity(s.placeName?.default)===identity(name)||identity(s.teamName?.default)===identity(name));return exact.length===1?exact[0]:null;});
        const date=new Date(m.start_date),year=Number(m.details.season_year)||(date.getUTCFullYear()-(date.getUTCMonth()<7?1:0)),season=String(year)+String(year+1);
        const schedules=await Promise.all(clubs.map(c=>c?resource('nhl','games-'+c.teamAbbrev.default+'-'+season,`https://api-web.nhle.com/v1/club-schedule-season/${c.teamAbbrev.default}/${season}`,{parse:text=>{const d=JSON.parse(text);if(!Array.isArray(d.games))throw makeError('NHL schedule unavailable');return d.games;}}).catch(()=>null):Promise.resolve(null)));
        for(let i=0;i<2;i++)if(clubs[i]?.seasonId&&String(clubs[i].seasonId)!==season)schedules[i]=null;
        const teams=schedules.map((r,i)=>{
          if(!r||!clubs[i])return rollup(labels[i],[],'History unavailable');
          const abbr=clubs[i].teamAbbrev.default;
          const finished=r.data.filter(g=>g.gameType===2&&/^(OFF|FINAL)$/.test(g.gameState)&&Date.parse(g.startTimeUTC)<Date.parse(m.start_date));
          const rows=finished.map(g=>{const home=g.homeTeam.abbrev===abbr;return {key:g.id,date:g.gameDate,opponent:home?g.awayTeam.abbrev:g.homeTeam.abbrev,for:home?g.homeTeam.score:g.awayTeam.score,against:home?g.awayTeam.score:g.homeTeam.score,period:g.gameOutcome?.lastPeriodType||g.periodDescriptor?.periodType};});
          const t=rollup(labels[i],rows,'Regular season'),losses=rows.filter(g=>Number.isFinite(g.for)&&Number.isFinite(g.against)&&g.for<g.against);
          if(losses.every(g=>/^(REG|OT|SO)$/.test(g.period))){const ot=losses.filter(g=>g.period!=='REG').length;t.record=t.record?`${t.record.split('–')[0]}–${losses.length-ot}–${ot}`:null;t.recordLabel='W–L–OTL';}
          else {t.record=t.record?`${t.record.split('–')[0]}–${losses.length}`:null;t.recordLabel='W–L (all losses)';}
          return t;
        });
        if(teams.every(t=>!t.played))return kalshiHockey(m);
        return {teams,sources:[source('NHL results',standings),...schedules.filter(Boolean).map(r=>source('NHL game history',r))],injuryNotice:'No verified current injury feed'};
      }catch{return kalshiHockey(m);}
    }
    async function college(m,keys) {
      if(!keys.cfbd)throw makeError('Add a free CollegeFootballData key in Settings');
      const year=Number(m.details?.season?.year)||new Date(m.start_date).getUTCFullYear();
      const r=await resource('cfbd','games-'+year,`https://api.collegefootballdata.com/games?year=${year}&seasonType=regular`,{headers:{Authorization:'Bearer '+keys.cfbd},parse:text=>{const d=JSON.parse(text);if(!Array.isArray(d))throw makeError('College results unavailable');return d.filter(g=>g.completed===true).map(g=>({key:g.id,date:g.startDate,home:g.homeTeam,away:g.awayTeam,homeScore:number(g.homePoints),awayScore:number(g.awayPoints)}));}});
      const names=sides(m).map(n=>n.replace(/\bSt\.$/,'State'));
      const teams=resultsFor(names,r.data.filter(g=>Date.parse(g.date)<Date.parse(m.start_date)&&g.homeScore!==null&&g.awayScore!==null),'Regular season',{partial:true});
      teams.forEach(t=>{t.record=t.record?`${t.record.split('–')[0]}–${t.record.split('–')[2]}`:null;t.recordLabel='W–L';});
      return {teams,sources:[source('CollegeFootballData',r)],injuryNotice:'No verified current injury feed',notice:r.stale?'Free primary unavailable; using cached results':undefined};
    }
    async function soccerMatchStats(m) {
      await ready;const stored=await storage.get('matchdayDataKeys'),keys=stored.matchdayDataKeys||{};if(!keys.apiFootball)return null;
      const {get,fixture}=await apiFixture(m,keys),result=await get('statistics-'+fixture.fixture.id,{fixture:fixture.fixture.id},5*60000);
      return {...MatchdaySoccerEvents.api(m,fixture,undefined,result.data,result.at),stale:Boolean(result.stale)};
    }
    async function soccerTimeline(m) {
      await ready;const stored=await storage.get('matchdayDataKeys'),keys=stored.matchdayDataKeys||{};
      if(!keys.apiFootball)return null;
      const {get,fixture}=await apiFixture(m,keys),id=fixture.fixture.id;
      const [events,stats]=await Promise.allSettled([get('events-'+id,{fixture:id},5*60000),get('statistics-'+id,{fixture:id},5*60000)]);
      const e=events.status==='fulfilled'?events.value:null,s=stats.status==='fulfilled'?stats.value:null;
      if(!e&&!s)return null;
      const result=MatchdaySoccerEvents.api(m,fixture,e?.data,s?.data,Math.min(e?.at??Infinity,s?.at??Infinity));
      return {...result,stale:Boolean(e?.stale||s?.stale)};
    }
    async function compare(m,sport,{details=false}={}) {
      await ready;const stored=await storage.get('matchdayDataKeys'),keys=stored.matchdayDataKeys||{};let result;
      try{result={ok:true,...await (sport==='tennis'?MatchdayTennisContext.compare(m,{resource,now}):sport==='nfl'?nfl(m):sport==='soccer'?soccerWithBackup(m,keys):sport==='hockey'?hockey(m):sport==='ncaaf'?college(m,keys):Promise.reject(makeError('Comparison coverage is not available for this sport')))};}
      catch(error){result={ok:false,message:error.message||'Comparison data unavailable'};}
      if(sport==='soccer'&&details&&keys.apiFootball&&apiLeagues[m.details?.league])try{
        const extra=await soccerExtras(m,keys);if(extra){result.teams=sides(m).map((name,i)=>({...rollup(name,[],'History unavailable'),...result.teams?.[i],...extra.teams[i]}));result.sources=[...(result.sources||[]),...extra.sources];result.ok=true;if(extra.teams.some(t=>Array.isArray(t.injuries)))result.injuryNotice='Fixture availability reports; not live medical updates';}
      }catch{}
      return {...result,title:m.title,partial:result.partial||result.teams?.some(t=>!t.played)};
    }
    async function resetKeys(changed){
      await ready;const mapping={footballData:['football-data'],apiFootball:['api-football','api-hockey','api-nfl'],cfbd:['cfbd']};
      for(const provider of changed.flatMap(key=>mapping[key]||[])){
        keyVersions[provider]=(keyVersions[provider]||0)+1;
        if(quota[provider]){quota[provider].blockedUntil=0;delete quota[provider].failures;}
        for(const key of Object.keys(saved))if(key.startsWith(provider+':'))delete saved[key];
      }
      await persist();
    }
    return {compare,resource,soccerTimeline,soccerMatchStats,resetKeys};
  }
  globalThis.MatchdayContext=Object.freeze({create,csv,identity,rollup,resultsFor,supports});
})();
