(() => {
  'use strict';
  const ROOT='https://api-web.nhle.com/v1/',integer=n=>typeof n==='number'&&Number.isInteger(n)&&n>=0?n:null;
  const seconds=v=>{const m=/^(\d{1,2}):([0-5]\d)$/.exec(String(v||''));return m?Number(m[1])*60+Number(m[2]):null;};
  const identity=n=>MatchdayContext.identity(n),labels=m=>String(m.title||'').split(/\s+(?:at|vs\.?|@)\s+/i),order=m=>/\s(?:at|@)\s/i.test(m.title)?['away','home']:['home','away'];
  // The official score endpoint currently supplies nicknames and abbreviations,
  // while Kalshi uses cities. Explicit NHL aliases avoid substring matching.
  const clubs={anaheim:'ANA',boston:'BOS',buffalo:'BUF',calgary:'CGY',carolina:'CAR',chicago:'CHI',colorado:'COL',columbus:'CBJ',dallas:'DAL',detroit:'DET',edmonton:'EDM',florida:'FLA',losangeles:'LAK',minnesota:'MIN',montreal:'MTL',nashville:'NSH',newjersey:'NJD',newyorki:'NYI',newyorkr:'NYR',ottawa:'OTT',philadelphia:'PHI',pittsburgh:'PIT',sanjose:'SJS',seattle:'SEA',stlouis:'STL',tampabay:'TBL',toronto:'TOR',utah:'UTA',vancouver:'VAN',vegas:'VGK',washington:'WSH',winnipeg:'WPG',newyorkislanders:'NYI',newyorkrangers:'NYR'};
  function team(label,t){const key=identity(label),city=Object.keys(clubs).find(k=>clubs[k]===t.abbrev),name=t.commonName?.default||t.name?.default;
    return Boolean(clubs[key]&&clubs[key]===t.abbrev)||[t.abbrev,t.placeName?.default,name,[t.placeName?.default,name].filter(Boolean).join(' '),city&&name?city+name:null].filter(Boolean).some(v=>identity(v)===key);
  }
  function match(m,rows){
    if(m.details?.league!=='NHL'||MatchdaySports.sportOf(m)!=='hockey'||labels(m).length!==2)return null;
    const found=(rows||[]).filter(r=>integer(r.id)>0&&Number.isFinite(Date.parse(r.startTimeUTC))&&Math.abs(Date.parse(r.startTimeUTC)-Date.parse(m.start_date))<=1800000&&integer(r.homeTeam?.id)>0&&integer(r.awayTeam?.id)>0&&r.homeTeam.id!==r.awayTeam.id&&order(m).every((s,i)=>team(labels(m)[i],r[s+'Team'])));
    return found.length===1?found[0]:null;
  }
  function onIce(code){
    if(!/^[01][3-6][3-6][01]$/.test(String(code||'')))return null;
    const [a,b,c,d]=String(code).split('').map(Number);if(!a&&!d||a&&b>5||d&&c>5)return null;
    return {awayGoalie:Boolean(a),awaySkaters:b,homeSkaters:c,homeGoalie:Boolean(d)};
  }
  function parse(m,matched,d,at){
    if(!matched||d.id!==matched.id||!Number.isFinite(Date.parse(d.startTimeUTC))||Math.abs(Date.parse(d.startTimeUTC)-Date.parse(m.start_date))>1800000||!['home','away'].every(s=>d[s+'Team']?.id===matched[s+'Team'].id))return null;
    const period=d.periodDescriptor?.number,clock=integer(d.clock?.secondsRemaining)??seconds(d.clock?.timeRemaining),remaining=Number.isInteger(period)&&period>=1&&period<=3&&clock!==null&&clock<=1200?(3-period)*1200+clock:null;
    const live=['LIVE','CRIT'].includes(d.gameState),intermission=d.clock?.inIntermission===true;
    let state=live&&!intermission?onIce(d.situation?.situationCode):null,stateSource=state?'NHL current situation':null;
    // A goal's empty-net flag or the preceding penalty situation is historical.
    // A recent ordinary play is only a last-observed on-ice state and expires fast.
    const last=d.plays?.at(-1),lastClock=seconds(last?.timeRemaining);
    if(!state&&live&&!intermission&&last?.periodDescriptor?.number===period&&lastClock!==null&&clock!==null&&lastClock>=clock&&lastClock-clock<=15&&['shot-on-goal','missed-shot','blocked-shot','faceoff','hit','takeaway','giveaway','stoppage'].includes(last.typeDescKey)){
      state=onIce(last.situationCode);if(state)stateSource='NHL recent on-ice event';
    }
    return {ok:true,source:'NHL',at,live,intermission,remaining,homeScore:integer(d.homeTeam.score),awayScore:integer(d.awayTeam.score),shots:{home:integer(d.homeTeam.sog),away:integer(d.awayTeam.sog)},state,stateSource,stateAt:state?at-(stateSource==='NHL recent on-ice event'?(lastClock-clock)*1000:0):null,stateEvent:stateSource==='NHL recent on-ice event'?[last.eventId,period,lastClock,last.situationCode].join('|'):null,gameId:d.id,teamIds:{home:d.homeTeam.id,away:d.awayTeam.id}};
  }
  function espn(r){
    if(!r?.matched||r.stale)return null;const d=r.data,period=d.period,clock=seconds(d.clock),remaining=Number.isInteger(period)&&period>=1&&period<=3&&clock!==null?(3-period)*1200+clock:null;
    const shots={};for(const side of ['home','away']){const id=String(r.matched[side]?.team?.id),team=(d.boxscore?.teams||[]).filter(t=>String(t.team?.id)===id);const stat=team.length===1?team[0].statistics?.find(s=>s.name==='shotsTotal'||s.name==='shotsOnGoal'):null;const v=stat?.displayValue;shots[side]=v!==undefined&&/^\d+$/.test(String(v))?Number(v):null;}
    if(Object.values(shots).every(n=>n===null))return null;
    return {ok:true,source:'ESPN',at:r.at,live:d.phase==='in',remaining,homeScore:d.homeScore,awayScore:d.awayScore,shots,state:null,stateAt:null,events:[],sources:[{name:'ESPN hockey statistics',url:r.url,fetchedAt:r.at}]};
  }
  function create({resource,liveBackup,storage,now=()=>Date.now()}){
    let observations={},writes=Promise.resolve();const ready=storage?.get('matchdayHockeyState').then(v=>{const d=v.matchdayHockeyState;if(d?.schema===1)observations=d.entries||{};}).catch(()=>{})||Promise.resolve();
    const board=m=>{
      const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(m.start_date)),day=['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');
      return resource('nhl-live','board-'+day,ROOT+'score/'+day,{ttl:25000,maxStale:120000,parse:text=>{const d=JSON.parse(text);if(!Array.isArray(d.games))throw Error('NHL scoreboard unavailable');return d.games;}});
    };
    async function native(m,{details=false}={}){
      if(m.details?.league!=='NHL'||MatchdaySports.sportOf(m)!=='hockey')return null;
      const slate=await board(m),matched=match(m,slate.data);if(!matched)return null;
      const url=ROOT+'gamecenter/'+matched.id+'/play-by-play';
      let r;try{r=await resource('nhl-live','live-'+matched.id,url,{ttl:25000,maxStale:120000,parse:text=>{
        const d=JSON.parse(text),result=parse(m,matched,d,now());if(!result)throw Error('NHL game identity mismatch');
        const roster=new Map((d.rosterSpots||[]).map(p=>[p.playerId,[p.firstName?.default,p.lastName?.default].filter(Boolean).join(' ')]));
        const events=(d.plays||[]).filter(p=>['goal','penalty','goalie-change'].includes(p.typeDescKey)).slice(-40).reverse().map(p=>({time:`P${p.periodDescriptor?.number||'?'} · ${p.timeInPeriod||''}`,text:[p.typeDescKey,roster.get(p.details?.scoringPlayerId||p.details?.committedByPlayerId),p.details?.descKey].filter(Boolean).join(' · ')}));
        return {...result,events};
      }});}catch{r={data:parse(m,matched,matched,slate.at),at:slate.at,stale:slate.stale,url:slate.url};}
      const current=parse(m,matched,matched,slate.at);
      if(r.stale&&!slate.stale&&current&&Object.values(current.shots).some(Number.isInteger))r={data:current,at:slate.at,stale:false,url:slate.url};
      if(!r.data)return null;const result={...r.data,at:r.at,stale:Boolean(r.stale),sources:[{name:'NHL game statistics',url:r.url,fetchedAt:r.at,stale:Boolean(r.stale)}]};
      if(['OFF','FINAL'].includes(matched.gameState)){result.live=false;result.state=null;result.stateSource=null;result.stateAt=null;}
      if(current?.state&&!slate.stale&&now()-slate.at<=35000&&current.homeScore===result.homeScore&&current.awayScore===result.awayScore&&Number.isFinite(current.remaining)&&Math.abs(current.remaining-result.remaining)<=15){result.state=current.state;result.stateSource=current.stateSource;result.stateAt=slate.at;}
      if(result.stateSource==='NHL recent on-ice event'){
        await ready;const old=observations[result.gameId];
        if(old?.event===result.stateEvent&&Number.isFinite(old.at)&&old.at<=now())result.stateAt=Math.min(result.stateAt,old.at);
        else{observations[result.gameId]={event:result.stateEvent,at:result.stateAt};const entries=Object.entries(observations).filter(([,r])=>Number.isFinite(r.at)&&now()-r.at<1800000).sort((a,b)=>b[1].at-a[1].at).slice(0,100);observations=Object.fromEntries(entries);if(storage){writes=writes.catch(()=>{}).then(()=>storage.set({matchdayHockeyState:{schema:1,entries:observations}}));await writes.catch(()=>{});}}
      }
      if(details)try{
        const rail=await resource('nhl-live','stats-'+matched.id,ROOT+'gamecenter/'+matched.id+'/right-rail',{ttl:60000,maxStale:3600000,parse:text=>{const d=JSON.parse(text);if(d.id!==undefined&&d.id!==matched.id||!Array.isArray(d.teamGameStats))throw Error('NHL team statistics unavailable');return d.teamGameStats.filter(s=>['sog','powerPlay','hits','blockedShots','pim','faceoffWinningPctg','giveaways','takeaways'].includes(s.category));}});
        result.teamStats=rail.data;result.sources.push({name:'NHL team statistics',url:rail.url,fetchedAt:rail.at,stale:Boolean(rail.stale)});
      }catch{}
      return result;
    }
    async function get(m,options){let result;try{result=await native(m,options);}catch{}if(result)return result;
      if(m.details?.league!=='NHL')return null;
      try{return espn(await liveBackup?.details(m,{live:true}));}catch{return null;}
    }
    return {get};
  }
  globalThis.MatchdayHockeyFeed=Object.freeze({create,match,parse,onIce,espn});
})();
