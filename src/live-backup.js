(() => {
  'use strict';
  const ROOT='https://site.api.espn.com/apis/site/v2/sports/';
  const soccer={'Peru Liga 1':'per.1','Peruvian Liga 1':'per.1','Europa League':'uefa.europa','Conference League':'uefa.europa.conf','Saudi Pro League':'ksa.1','Saudi Professional League':'ksa.1','Saudi Premier League':'ksa.1','Roshn Saudi League':'ksa.1','Australia A League':'aus.1','Bundesliga 2':'ger.2','Belgian Pro League':'bel.1','Liga MX':'mex.1','Argentina Primera Division':'arg.1','Ecuador LigaPro':'ecu.1','Liga Portugal':'por.1',EPL:'eng.1','English Premier League':'eng.1',Championship:'eng.2','La Liga':'esp.1','La Liga 2':'esp.2','Serie A':'ita.1',Bundesliga:'ger.1','German Bundesliga':'ger.1','Ligue 1':'fra.1','Ligue 2':'fra.2',Eredivisie:'ned.1','Primeira Liga':'por.1','Greece Super League':'gre.1','Brasileiro Serie A':'bra.1',MLS:'usa.1','AFC Champions League':'afc.champions','AFC Champions League Elite':'afc.champions','AFC Champions League Two':'afc.cup','Chinese Super League':'chn.1','China Super League':'chn.1','EFL Championship':'eng.2','EFL League One':'eng.3','EFL League Two':'eng.4','English National League':'eng.5','Scottish Premiership':'sco.1','Serie B':'ita.2','Indian Super League':'ind.1','Colombian Liga DIMAYOR':'col.1','South African Premiership':'rsa.1','Champions League':'uefa.champions'};
  const alias={asterastripoli:'asterastripolis',alahlisaudi:'alahli',tractortabriz:'tractor',washington:'was',wsh:'was',lar:'la',jac:'jax',arz:'ari'};
  const identity=name=>{const key=MatchdayContext.identity(String(name||'').replace(/\bSt\.$/,'State'));return alias[key]||key;};
  // Explicit competition-scoped spellings, never substring/fuzzy matches.
  // Both opponents, home/away, kickoff and a unique event still have to agree.
  const clubAliases={
    'uefa.europa':[['Union Gilloise','Union St.-Gilloise'],["Be\u0027er Sheva","Hapoel Be\u0027er"],['Salzburg','RB Salzburg'],['Plzen','Viktoria Plzen'],['SL Benfica','Benfica'],['Nijmegen','NEC Nijmegen'],['Alkmaar','AZ Alkmaar'],['Ferencvarosi','Ferencvaros'],['Lillestroem','Lillestrom']],
    'uefa.europa.conf':[['Kairat','Kairat Almaty'],['Brann','SK Brann'],['Aarhus','AGF'],['Uni Craiova','CSU Craiova'],['Iberia','Iberia 1999'],['Kauno','Kauno Zalgiris'],['Egnatia Rrogozhine','Egnatia'],['Gent','KAA Gent'],['Crvena Zvezda','Red Star Belgrade'],['Kuopion Palloseura','KuPS Kuopio'],['IC Escaldes',"Inter D\u0027Escaldes"],['Copenhagen','F.C. København'],['Enschede','FC Twente'],['Banja Luka','Borac Banja Luka'],['Hajduk','Hajduk Split'],['St. Truidense','Sint-Truidense']],
    'ger.2':[['Nuremberg','1. FC Nürnberg']],
    'bel.1':[['Leuven','OH Leuven'],['Kortrijk','KV Kortrijk']],
    'por.1':[['Madeira','Maritimo']],
    'ecu.1':[['Manta','Manta F.C.']]
  };
  function clubIdentity(name,league){const key=identity(name),pair=clubAliases[league]?.find(([from])=>identity(from)===key);return pair?identity(pair[1]):key;}
  const score=value=>{const raw=typeof value==='object'&&value!==null?value.value:value;return raw!==null&&raw!==undefined&&String(raw).trim()!==''&&Number.isInteger(Number(raw))&&Number(raw)>=0?Number(raw):null;};
  function plan(m) {
    const sport=MatchdaySports.sportOf(m),names=String(m.title||'').split(/\s+(?:at|vs\.?|@)\s+/i),start=Date.parse(m.start_date);
    if(names.length!==2||!Number.isFinite(start))return null;
    const league=sport==='soccer'?soccer[m.details?.league]:sport==='basketball'?'nba':sport==='nfl'?'nfl':sport==='ncaaf'?'college-football':sport==='hockey'&&m.details?.league==='NHL'?'nhl':null;
    if(!league)return null;
    const path=(sport==='soccer'?'soccer':sport==='hockey'?'hockey':sport==='basketball'?'basketball':'football')+'/'+league;
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(start));
    const date=['year','month','day'].map(type=>parts.find(p=>p.type===type).value).join('');
    return {sport,league,path,start,names,homeFirst:!(/\s(?:at|@)\s/i.test(m.title)),date};
  }
  function teamMatches(label,team,sport,league) {
    if(sport==='nfl'||sport==='basketball'){const abbr=/^([A-Z]{2,3})\b/.exec(label)?.[1];if(abbr)return identity(abbr)===identity(team.abbreviation);}
    // Sabah Masazir is the Azerbaijani Sabah FK in UEFA, never Malaysia's Sabah.
    const club=n=>sport==='soccer'&&league==='uefa.champions'&&identity(n)==='sabahmasazir'?'sabahfk':sport==='soccer'?clubIdentity(n,league):identity(n);
    return [team.location,team.displayName,team.shortDisplayName].some(n=>n&&club(label)===club(n));
  }
  function matchEvent(m,data) {
    const p=plan(m);if(!p||!Array.isArray(data.events)||data.league&&data.league!==p.league||Array.isArray(data.leagues)&&!data.leagues.some(l=>l.slug===p.league))return null;
    const matches=[];
    for(const e of data.events){
      if(!/^\d+$/.test(e.id||'')||Math.abs(Date.parse(e.date)-p.start)>30*60000)continue;
      if(!Array.isArray(e.competitions)||e.competitions.length!==1)continue;
      const c=e.competitions[0],teams=c.competitors||[];
      const home=teams.filter(t=>t.homeAway==='home'&&t.team),away=teams.filter(t=>t.homeAway==='away'&&t.team);
      if(teams.length!==2||home.length!==1||away.length!==1)continue;
      const first=p.homeFirst?home[0]:away[0],second=p.homeFirst?away[0]:home[0];
      if(teamMatches(p.names[0],first.team,p.sport,p.league)&&teamMatches(p.names[1],second.team,p.sport,p.league))matches.push({p,event:e,competition:c,home:home[0],away:away[0],ordered:[first,second]});
    }
    return matches.length===1?matches[0]:null;
  }
  function slim(data,league) {
    if(!Array.isArray(data.events)||!Array.isArray(data.leagues)||!data.leagues.some(l=>l.slug===league))throw new Error('Backup coverage unavailable');
    if(Number(data.leagues[0]?.totalEvents)>data.events.length)throw new Error('Incomplete backup scoreboard');
    const season=data.leagues.find(l=>l.slug===league)?.season;
    return {league,season:Number.isInteger(season?.year)?{year:season.year,startDate:season.startDate,endDate:season.endDate}:null,events:data.events.map(e=>({id:e.id,date:e.date,status:e.status,competitions:(e.competitions||[]).map(c=>({status:c.status,details:(c.details||[]).filter(e=>e.redCard===true||e.redCard!==false&&/^(Red Card|Second Yellow Card)$/i.test(e.type?.text||'')).map(e=>({id:e.id,redCard:true,team:e.team?{id:e.team.id}:null,clock:{displayValue:e.clock?.displayValue},athletesInvolved:(e.athletesInvolved||[]).map(a=>({displayName:a.displayName})),affectsPlayers:e.affectsPlayers})),competitors:(c.competitors||[]).map(t=>({homeAway:t.homeAway,score:t.score,team:t.team?{id:t.team.id,location:t.team.location,displayName:t.team.displayName,shortDisplayName:t.team.shortDisplayName,abbreviation:t.team.abbreviation}:null}))}))}))};
  }
  function board(m,matched,at) {
    if(!matched)return null;
    const {p,event,competition,home,away}=matched,status=competition.status||event.status||{},type=status.type||{};
    if(!['in','post'].includes(type.state))return null;
    const hs=score(home.score),as=score(away.score);if(hs===null||as===null)return null;
    const d={status:type.completed===true&&type.state==='post'?'finished':'live',status_text:type.detail||type.description||'',home_score:hs,away_score:as};
    const period=Number(status.period),clock=String(status.displayClock||'');
    if(p.sport==='soccer'){
      const minute=/^(\d+)'?(?:\+(\d+)'?)?$/.exec(clock);
      d.home_same_game_score=hs;d.away_same_game_score=as;
      const events=competition.details||[];
      for(const [side,team] of [['home',home],['away',away]])d[side+'_significant_events']=events.filter(e=>e.redCard===true&&String(e.team?.id)===String(team.team.id)).map(e=>{const raw=e.clock?.displayValue||'',stamp=/^(\d{1,3})['′]?(?:\+(\d{1,2})['′]?)?$/.exec(String(raw).trim());return {event_type:'red_card',id:e.id,player:e.athletesInvolved?.[0]?.displayName||'',time:stamp?`${stamp[1]}${stamp[2]?'+'+stamp[2]:''}'`:raw,affects_players:e.affectsPlayers!==false};});
      d.time=minute?`${minute[1]}${minute[2]?'+'+minute[2]:''}'`:'';
      d.half=/halftime|half time/i.test([type.name,type.description,type.detail].join(' '))?'Halftime':period===1?'1st':period===2?'2nd':period>2?'extra time':'';
      if(d.half==='Halftime')d.status_text='Halftime';else if(d.half&&d.time)d.status_text=d.half+' - '+d.time;
    }else if(p.sport==='hockey'||p.sport==='basketball'){d.period=period;d.period_remaining_time=clock;}
    else {d.quarter=period;d.clock=clock;if(/halftime/i.test([type.name,type.detail,type.description].join(' '))) {d.quarter=2;d.clock='0:00';}}
    const live={milestone_id:m.id,type:m.type,details:d};
    const game=MatchdaySports.normalize(m,live,at);
    if(game){if(p.sport==='soccer')game.redCards=MatchdaySports.redCards(d,'ESPN');game.scoreSource='ESPN';game.scoreSourceAt=at;game.feedTimeUnknown=true;}
    return {game,finished:d.status==='finished',matched,at,signature:JSON.stringify([hs,as,period,clock,type.name]),paused:/halftime|half time|end of|intermission|delay|suspend/i.test([type.name,type.description,type.detail].join(' '))};
  }
  function progress(game) {
    if(!game?.live||game.extended)return null;
    if(game.sport==='soccer'&&Number.isFinite(game.elapsedMinutes))return game.elapsedMinutes*60;
    if(!Number.isFinite(game.remaining))return null;
    return (game.sport==='soccer'?90:game.sport==='basketball'?48:60)*60-game.remaining;
  }
  function chooseBoard(primary,backup) {
    if(!backup||backup.stalled)return primary;
    if(!primary)return backup.game;
    if(backup.finished)return primary.live?{...primary,scoreConflict:true,scoreNote:'Kalshi says live; ESPN says finished. Estimate paused.'}:primary;
    const secondary=backup.game;if(!secondary?.live)return primary;
    if(!primary.live||primary.delayed||!primary.score||!Number.isFinite(primary.total))return secondary;
    const a=progress(primary),b=progress(secondary),same=primary.score===secondary.score;
    const lead=primary.sport==='soccer'?60:15;
    if(a!==null&&b!==null&&b-a>=lead)return {...secondary,scoreNote:'ESPN backup is further along than the Kalshi API.'};
    if(same)return primary;
    if(a!==null&&b!==null&&a-b>=lead)return primary;
    return {...primary,scoreConflict:true,backupScore:secondary.score,scoreNote:`Score conflict: Kalshi ${primary.score}; ESPN ${secondary.score}. Estimate paused.`};
  }
  function choose(primary,backup) {
    const selected=chooseBoard(primary,backup);
    if(!selected||selected.sport!=='soccer'||!backup||backup.stalled)return selected;
    return {...selected,redCards:MatchdaySports.mergeRedCards(selected.redCards,selected.scoreSource==='ESPN'?primary?.redCards:backup.game?.redCards)};
  }
  function create({fetch,storage,now=()=>Date.now(),historyResource}) {
    let state={saved:{},requests:[],blockedUntil:0,observations:{},timelines:{}},writes=Promise.resolve();const flights=new Map();
    const ready=storage.get('matchdayLiveBackup').then(v=>{const d=v.matchdayLiveBackup;if(d&&typeof d==='object')state={saved:d.saved||{},requests:Array.isArray(d.requests)?d.requests:[],blockedUntil:Number(d.blockedUntil)||0,observations:d.observations||{},timelines:d.timelines||{}};}).catch(()=>{});
    const persist=()=>{writes=writes.catch(()=>{}).then(()=>{
      const entries=[...Object.entries(state.saved).map(([id,row])=>({id,at:row.at,group:state.saved})),...Object.entries(state.timelines).map(([id,row])=>({id,at:row.at,group:state.timelines}))].sort((a,b)=>a.at-b.at);
      while(entries.length&&JSON.stringify(state).length*2>1200000){const old=entries.shift();delete old.group[old.id];}
      return storage.set({matchdayLiveBackup:state});
    });return writes;};
    async function getBoard(p,force=false){
      await ready;const key=p.path+'/'+p.date,old=state.saved[key],time=now();
      if(old&&time-old.at<(force?2000:25000))return old;
      if(flights.has(key))return flights.get(key);
      const task=(async()=>{
        state.requests=state.requests.filter(t=>time-t<60000);
        if(time<state.blockedUntil||state.requests.length>=24)throw new Error('Backup is cooling down');
        state.requests.push(time);await persist();
        const url=ROOT+p.path+'/scoreboard?'+new URLSearchParams({dates:p.date,limit:'1000'});
        const response=await fetch(url,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)});
        if(!response.ok){if(response.status===429){const raw=response.headers?.get('Retry-After'),duration=raw&&Number.isFinite(Number(raw))?Number(raw)*1000:Number.isFinite(Date.parse(raw))?Date.parse(raw)-now():60000;state.blockedUntil=now()+Math.max(60000,duration);await persist();}throw new Error('Backup scoreboard unavailable');}
        const data=slim(await response.json(),p.league),result={data,at:now()};state.saved[key]=result;
        const keys=Object.keys(state.saved).sort((a,b)=>state.saved[b].at-state.saved[a].at);for(const key of keys.slice(20))delete state.saved[key];await persist();return result;
      })().finally(()=>flights.delete(key));flights.set(key,task);return task;
    }
    async function getMatch(m,force=false){
      const p=plan(m);if(!p)return null;
      const r=await getBoard(p,force);if(now()-r.at>65000)return null;
      const result=board(m,matchEvent(m,r.data),r.at);if(!result)return null;
      const old=state.observations[m.id];if(!old||old.signature!==result.signature){
        state.observations[m.id]={signature:result.signature,since:now()};
        const ids=Object.keys(state.observations).sort((a,b)=>state.observations[b].since-state.observations[a].since);for(const id of ids.slice(300))delete state.observations[id];await persist();
      }
      result.season=r.data.season;
      result.stalled=!result.paused&&now()-(state.observations[m.id]?.since??now())>180000;
      return result;
    }
    async function cached(matches,primary,{hidden=[]}={}){
      await ready;const result=new Map(primary),time=now();
      for(const m of matches){const p=plan(m);if(!p||hidden.includes(p.sport)||primary.get(m.id)===null)continue;const row=state.saved[p.path+'/'+p.date];if(!row||time<row.at||time-row.at>65000)continue;const backup=board(m,matchEvent(m,row.data),row.at);if(!backup)continue;const current=primary.get(m.id);if(current?.receivedAt>backup.at&&Number.isFinite(current.total)&&current.total>backup.game?.total)continue;backup.stalled=!backup.paused&&time-(state.observations[m.id]?.since??time)>180000;result.set(m.id,choose(primary.get(m.id),backup));}
      return result;
    }
    async function enrich(matches,primary,{force=false,hidden=[],priority=[]}={}) {
      const result=new Map(primary),time=now();
      const eligible=matches.filter(m=>!hidden.includes(MatchdaySports.sportOf(m))&&plan(m)&&(primary.get(m.id)?.live||time>=Date.parse(m.start_date)-15*60000&&time<Date.parse(m.start_date)+12*3600000)).sort((a,b)=>Number(priority.includes(b.id))-Number(priority.includes(a.id)));
      const keys=new Set();const selected=eligible.filter(m=>{const p=plan(m),key=p.path+'/'+p.date;if(!keys.has(key)&&keys.size>=12)return false;keys.add(key);return true;});
      // At most three concurrent requests; all games in one competition/date share the same board.
      let index=0;await Promise.all(Array.from({length:Math.min(3,selected.length)},async()=>{while(index<selected.length){const m=selected[index++];try{result.set(m.id,choose(primary.get(m.id),await getMatch(m,force)));}catch{}}}));
      return result;
    }
    async function timeline(m) {
      await ready;const p=plan(m);if(p?.sport!=='soccer')return null;
      const old=state.timelines[m.id];if(old?.lineups&&now()-old.at<25000)return old;
      const key='timeline/'+m.id;if(flights.has(key))return flights.get(key);
      const task=(async()=>{
        try {
          const r=await getBoard(p),matched=matchEvent(m,r.data);if(!matched)return null;
          const time=now();state.requests=state.requests.filter(t=>time-t<60000);
          if(time<state.blockedUntil||state.requests.length>=24)throw new Error('Timeline is cooling down');
          state.requests.push(time);await persist();
          const response=await fetch(ROOT+p.path+'/summary?'+new URLSearchParams({event:matched.event.id}),{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)});
          if(!response.ok){if(response.status===429){const raw=response.headers?.get('Retry-After'),duration=raw&&Number.isFinite(Number(raw))?Number(raw)*1000:Number.isFinite(Date.parse(raw))?Date.parse(raw)-now():60000;state.blockedUntil=now()+Math.max(60000,duration);await persist();}throw new Error('Match events unavailable');}
          const result=MatchdaySoccerEvents.espn(m,matched,await response.json(),now());if(!result)throw new Error('Match event identity mismatch');
          state.timelines[m.id]=result;for(const id of Object.keys(state.timelines).sort((a,b)=>state.timelines[b].at-state.timelines[a].at).slice(30))delete state.timelines[id];await persist();return result;
        }catch(e){if(old&&now()-old.at<12*3600000)return {...old,stale:true};throw e;}
      })().finally(()=>flights.delete(key));flights.set(key,task);return task;
    }
    async function compare(m){
      if(!historyResource)return null;
      const backup=await getMatch(m),matched=backup?.matched;
      // A scheduled matchup can still be matched without a live board.
      const p=plan(m),r=matched?null:p?await getBoard(p):null,match=matched||(r&&matchEvent(m,r.data));if(!match)return null;
      const start=new Date(m.start_date),season=backup?.season||r?.data?.season,verifiedYear=Number.isInteger(season?.year)&&p.start>=Date.parse(season.startDate)&&p.start<Date.parse(season.endDate)?season.year:null,year=verifiedYear||(['hockey','basketball'].includes(p.sport)?start.getUTCFullYear()+(start.getUTCMonth()>=7?1:0):Number(m.details?.season?.year||m.details?.season_year)||(p.sport==='soccer'&&!['bra.1','usa.1','chn.1','arg.1','ecu.1','per.1'].includes(p.league)&&start.getUTCMonth()<6?start.getUTCFullYear()-1:start.getUTCFullYear()));
      const sources=[],teams=[];
      for(let i=0;i<2;i++){
        const id=String(match.ordered[i].team.id);if(!/^\d+$/.test(id))return null;
        let team=MatchdayContext.rollup(p.names[i],[],'History unavailable');
        try{
          const url=ROOT+p.path+'/teams/'+id+'/schedule?season='+year;
          const history=await historyResource('espn-history',p.path+'-'+id+'-'+year,url,{parse:text=>{const d=JSON.parse(text);if(String(d.team?.id)!==id||Number(d.season?.year)!==year||!Array.isArray(d.events))throw new Error('Backup history mismatch');return d.events.map(e=>({id:e.id,date:e.date,status:e.status,competitions:(e.competitions||[]).map(c=>({status:c.status,competitors:(c.competitors||[]).map(t=>({team:{id:t.team?.id,displayName:t.team?.displayName},score:score(t.score)}))}))}));}});
          const rows=[];
          for(const event of history.data){
            if(!Number.isFinite(Date.parse(event.date))||Date.parse(event.date)>=Math.min(now(),Date.parse(m.start_date)))continue;
            const c=event.competitions?.[0],status=c?.status||event.status;
            if(status?.type?.completed!==true||status.type.state!=='post'||c.competitors?.length!==2)continue;
            const own=c.competitors.find(t=>String(t.team?.id)===id),other=c.competitors.find(t=>String(t.team?.id)!==id);
            if(!own||!other)continue;const f=score(own.score),a=score(other.score);if(f===null||a===null)continue;
            rows.push({key:event.id,date:event.date,opponent:other.team.displayName||'Opponent',for:f,against:a});
          }
          team=MatchdayContext.rollup(p.names[i],rows,'Available season results');
          sources.push({name:'ESPN season results',url,fetchedAt:history.at,updated:history.updated,stale:Boolean(history.stale),cached:Boolean(history.cached),backup:true});
        }catch{}
        if(p.sport!=='soccer'&&team.record){const parts=team.record.split('–');team.record=p.sport==='nfl'?`${parts[0]}–${parts[2]}–${parts[1]}`:`${parts[0]}–${parts[2]}`;team.recordLabel=p.sport==='nfl'?'W–L–T':'W–L';}
        teams.push(team);
      }
      if(teams.every(t=>!t.played))return null;
      return {ok:true,partial:teams.some(t=>!t.played),title:m.title,teams,sources,notice:'Free history backup · available completed games',injuryNotice:'Current injury reports unavailable from this feed'};
    }

    async function personnel(m,data) {
      if(!historyResource||data?.source!=='ESPN'||!data.lineups||data.stale)return null;
      const p=plan(m);if(p?.sport!=='soccer')return null;
      const start=new Date(m.start_date),year=start.getUTCFullYear()-(!['bra.1','usa.1','chn.1'].includes(p.league)&&start.getUTCMonth()<6?1:0),teams={};
      for(const side of ['home','away']){
        const id=data.lineups[side]?.teamId;if(!/^\d+$/.test(id||''))continue;
        const r=await historyResource('espn-roster',`${p.path}-${id}-${year}`,ROOT+p.path+'/teams/'+id+'/roster?season='+year,{ttl:6*3600000,maxStale:24*3600000,parse:text=>{
          const d=JSON.parse(text);if(String(d.team?.id)!==id||d.season?.year!==year||!Array.isArray(d.athletes))throw new Error('Season roster mismatch');
          const players=d.athletes.slice(0,80).filter(a=>/^\d+$/.test(String(a.id))).map(a=>{
            const stats=(a.statistics?.splits?.categories||[]).flatMap(c=>c.stats||[]),n=name=>score(stats.find(s=>s.name===name)?.value),appearances=n('appearances'),subs=n('subIns');
            return {id:String(a.id),name:String(a.displayName||'').slice(0,150),appearances,starts:appearances!==null&&subs!==null&&subs<=appearances?appearances-subs:null,goals:n('totalGoals'),assists:n('goalAssists'),shots:n('totalShots')};
          });
          if(new Set(players.map(p=>p.id)).size!==players.length)throw new Error('Duplicate roster players');
          return {teamId:id,players};
        }});
        if(!r.stale)teams[side]={...r.data,at:r.at};
      }
      return Object.keys(teams).length?{ok:true,source:'ESPN season roster',teams}:null;
    }
    async function details(m,{live=false}={}) {
      if(!historyResource)return null;
      const p=plan(m);if(!p||p.sport==='soccer')return null;
      const board=await getBoard(p),match=matchEvent(m,board.data);if(!match)return null;
      const quick=live&&p.sport==='hockey';
      const r=await historyResource(quick?'espn-hockey-live':'espn-details',p.path+'-'+match.event.id,ROOT+p.path+'/summary?event='+match.event.id,{ttl:quick?25000:5*60000,maxStale:quick?65000:5*60000,parse:text=>{
        const d=JSON.parse(text),h=d.header,c=h?.competitions?.[0];
        if(String(h?.id)!==String(match.event.id)||h.league?.slug!==p.league||h.competitions?.length!==1||String(c?.id)!==String(match.event.id)||Math.abs(Date.parse(c?.date)-p.start)>1800000||!Number.isFinite(Date.parse(c?.date)))throw new Error('Match details identity mismatch');
        if(c.competitors?.length!==2||!['home','away'].every(s=>c.competitors.filter(t=>t.homeAway===s&&String(t.team?.id)===String(match[s].team.id)).length===1))throw new Error('Match details team mismatch');
        return {phase:c.status?.type?.state||'unknown',period:c.status?.period,clock:c.status?.displayClock,homeScore:score(c.competitors.find(t=>t.homeAway==='home')?.score),awayScore:score(c.competitors.find(t=>t.homeAway==='away')?.score),boxscore:{teams:(d.boxscore?.teams||[]).slice(0,2)},injuries:(d.injuries||[]).slice(0,2),plays:[...(d.scoringPlays||[]),...(d.plays||[]),...(d.drives?.previous||[]).flatMap(r=>r.plays||[])].slice(-200)};
      }});
      return r.stale?null:{...r,matched:match};
    }
    return {enrich,cached,getMatch,compare,timeline,personnel,details};
  }
  globalThis.MatchdayLiveBackup=Object.freeze({create,plan,teamMatches,matchEvent,board,choose,slim});
})();
