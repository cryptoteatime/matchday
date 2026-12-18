(() => {
  'use strict';
  const text=v=>typeof v==='string'?v.slice(0,300):typeof v==='number'&&Number.isFinite(v)?String(v):'';
  const nonempty=v=>v!==null&&v!==undefined&&v!=='';
  function mergeStats(...groups){
    const rows=new Map();for(const group of groups)for(const row of Array.isArray(group)?group:[]){
      const name=text(row.name),value=text(row.value),key=name.toLowerCase().replace(/[^a-z0-9]/g,'');if(!key||value===''||/^(?:null|undefined|NaN)$/i.test(value)||rows.has(key))continue;rows.set(key,{name,value});
    }return [...rows.values()];
  }
  const empty=name=>({name,scope:'History unavailable',played:null,record:null,recent:[],interruptions:[],matchStats:[],injuries:null});
  function compose(m,game,...parts){
    const fragments=parts.filter(p=>p&&typeof p==='object'),sport=game?.sport||fragments.find(p=>p.kind==='tennis')?.kind||globalThis.MatchdaySports?.sportOf(m),names=String(m.title||game?.title||'').split(/\s+(?:at|vs\.?|@)\s+/i),homeIndex=game?.homeIndex??(/\s(?:at|@)\s/i.test(m.title)?1:0),sides=homeIndex===1?['away','home']:['home','away'];
    if(sport!=='tennis'&&globalThis.MatchdayContext&&sides.some(s=>Array.isArray(m.details?.[s+'_last_games']))){
      const teams=sides.map((s,i)=>MatchdayContext.rollup(names[i],(m.details[s+'_last_games']||[]).filter(r=>Number.isFinite(Date.parse(r.date))&&Date.parse(r.date)<Date.parse(m.start_date)&&typeof r.points==='number'&&typeof r.opponent_points==='number').map(r=>({date:r.date,opponent:typeof r.opponent_name==='string'?r.opponent_name:'Opponent',for:r.points,against:r.opponent_points})),'Recent games only'));
      if(teams.some(t=>t.played))fragments.push({ok:true,teams,notice:'Available recent games; season coverage may be incomplete',sources:[{name:'Kalshi recent-game feed',url:game?.url||'https://kalshi.com',fetchedAt:game?.receivedAt}]});
    }
    const availability=sport==='basketball'&&globalThis.MatchdayNBAAvailability?.comparison({...m,type:m.type||'basketball_game'},game?.nbaAvailability);if(availability)fragments.unshift(availability);
    const page=game?.soccerPage;if(page?.players&&Number.isFinite(page.playersAt)&&Date.now()>=page.playersAt&&Date.now()-page.playersAt<=360000)fragments.unshift({ok:true,teams:sides.map((s,i)=>({...empty(names[i]),scope:'Available match data',players:page.players[s]||[]})),sources:[{name:'Sofascore player match stats',url:page.url,fetchedAt:page.playersAt}]});
    if(page?.lineups&&Number.isFinite(page.lineupsAt)&&Date.now()>=page.lineupsAt&&Date.now()-page.lineupsAt<=6*3600000)fragments.unshift({ok:true,teams:sides.map((s,i)=>({...empty(names[i]),scope:'Available match data',lineup:page.lineups[s]})),sources:[{name:'Sofascore lineups',url:page.url,fetchedAt:page.lineupsAt}]});
    const sources=fragments.flatMap(p=>p.sources||[]),current=names.map(()=>[]);
    if(game){
      sides.forEach((s,i)=>{if(!game.future&&Number.isFinite(game[s+'Score']))current[i].push({name:'Score',value:game[s+'Score']});});
      if(sport==='tennis')for(let i=0;i<2;i++){
        for(const [key,name] of [['sets','Sets'],['games','Games in set'],['points','Points']]){const value=game.tennisBoard?.[key]?.[i];if(nonempty(value))current[i].push({name,value});}
      }
      if(sport==='tennis'&&!game.tennisBoard){const sets=/^(\d+)\s*[–-]\s*(\d+)\s+sets/.exec(game.score||'');if(sets)for(let i=0;i<2;i++)current[i].push({name:'Sets',value:sets[i+1]});}
      if(current.some(r=>r.length))sources.push({name:(game.scoreSource||'Kalshi')+' current scoreboard',url:game.url,fetchedAt:game.receivedAt,stale:Boolean(game.delayed||Date.now()-game.receivedAt>65000)});
      const data=game.soccerStats||game.soccerEvents;
      if(sport==='soccer'&&globalThis.MatchdaySoccerEvents){const rows=MatchdaySoccerEvents.pickStats([game.soccerStats,game.soccerEvents].filter(Boolean));for(const [k,label] of [['onTarget','On target'],['shots','Total shots'],['possession','Possession'],['xg','Expected goals']])sides.forEach((s,i)=>{if(Number.isFinite(rows[k]?.[s]))current[i].push({name:label,value:rows[k][s]+(k==='possession'?'%':'')});});if(data?.ok)sources.push({name:data.source||'Match statistics',url:data.sourceUrl||data.url||game.url,fetchedAt:data.at,stale:Boolean(data.stale)});}
      const hockey=game.hockeyLive;
      if(sport==='hockey'&&hockey?.ok){
        sides.forEach((s,i)=>{if(Number.isInteger(hockey.shots?.[s]))current[i].push({name:'Shots on goal',value:hockey.shots[s]});});
        const state=globalThis.MatchdayHockeyModel?.state(game,hockey);if(state){const pp=MatchdayHockeyModel.advantage(state);sides.forEach((s,i)=>{current[i].push({name:'Skaters on ice',value:state[s+'Skaters']},{name:'Goalie',value:state[s+'Goalie']?'In net':'Pulled'},{name:'Power play',value:pp===s?'Yes':'No'});});}
        const names={sog:'Shots on goal',powerPlay:'Power play goals / chances',hits:'Hits',blockedShots:'Blocked shots',pim:'Penalty minutes',faceoffWinningPctg:'Faceoff win %',giveaways:'Giveaways',takeaways:'Takeaways'};
        for(const row of hockey.teamStats||[])sides.forEach((s,i)=>{const n=row[s+'Value'];if(nonempty(n))current[i].push({name:names[row.category]||row.category,value:row.category==='faceoffWinningPctg'&&Number.isFinite(n)?(n*100).toFixed(1)+'%':n});});sources.push(...(hockey.sources||[]).map(s=>({...s,stale:Boolean(s.stale||s.name==='NHL game statistics'&&Date.now()-s.fetchedAt>65000)})));
      }
    }
    const teams=names.map((name,i)=>{
      const entries=fragments.map(p=>p.teams?.[i]).filter(Boolean),history=entries.find(t=>t.record||(t.recent||[]).length||t.played>0)||entries[0]||empty(name),result={...empty(name),...history};
      for(const entry of entries)for(const [key,value] of Object.entries(entry))if(!nonempty(result[key])&&nonempty(value))result[key]=value;
      result.name=result.name||name;result.recent=Array.isArray(result.recent)?result.recent:[];result.interruptions=Array.isArray(result.interruptions)?result.interruptions:[];
      const normalize=rows=>(rows||[]).map(row=>({...row,name:sport==='hockey'&&/^shots$/i.test(row.name)?'Shots on goal':sport==='soccer'&&/^shots on goal$/i.test(row.name)?'On target':sport==='soccer'&&/^ball possession$/i.test(row.name)?'Possession':row.name}));
      result.matchStats=mergeStats(current[i],...entries.map(t=>normalize(t.matchStats)));
      for(const key of ['injuries','players']){const value=entries.find(t=>Array.isArray(t[key])&&t[key].length)?.[key];if(value)result[key]=value;}
      result.availability=entries.find(t=>t.availability)?.availability;
      result.lineup=entries.find(t=>t.lineup)?.lineup||result.lineup;
      const lineup=(game?.soccerStats||game?.soccerEvents)?.lineups?.[sides[i]];
      if(!result.lineup&&Array.isArray(lineup?.players)&&lineup.players.some(p=>p.starter))result.lineup={starters:lineup.players.filter(p=>p.starter).map(p=>({id:p.id,name:p.name,position:typeof p.position==='string'?p.position:''}))};
      result.historyAvailable=Boolean(result.record||result.recent.length||result.played>0);return result;
    });
    if(sport==='hockey')for(const t of teams){delete t.leagueRank;delete t.leagueRankLabel;delete t.leagueRankSource;}
    const ranks=game?.leagueRanks;if(['soccer','hockey'].includes(sport)&&ranks&&Number.isFinite(ranks.at)&&Date.now()>=ranks.at&&Date.now()-ranks.at<6*3600000&&ranks.teams?.length===2){teams.forEach((t,i)=>{const r=ranks.teams[i];if(!r)return;t.leagueRank=r;t.leagueRankLabel=r.league||ranks.league;t.leagueRankSource=r.source||ranks.source;if(sport==='soccer'&&(!t.historyAvailable||/recent games only/i.test(t.scope||''))&&r.played>0&&Number.isFinite(r.scored)&&Number.isFinite(r.allowed)){t.played=r.played;t.averageFor=r.scored/r.played;t.averageAgainst=r.allowed/r.played;t.record=r.record;t.recordLabel='W–D–L';t.scope='League standings · includes live matches';t.historyAvailable=true;}});if(ranks.source==='Sofascore'){if(ranks.url)sources.push({name:'Sofascore league standings',url:ranks.url,fetchedAt:ranks.at});else for(const r of ranks.teams.filter(Boolean))sources.push({name:r.league+' standings',url:r.url,fetchedAt:r.at});}}
    const first=fragments.find(p=>p.ok)||fragments[0]||{},partial=!teams.every(t=>t.historyAvailable),unique=new Map();
    for(const s of sources)if(s?.url&&/^https:\/\//.test(s.url))unique.set(s.url+'|'+s.name,s);
    const soccer=game?.soccerStats||game?.soccerEvents,soccerEvents=(soccer?.events||[]).slice(0,80).map(e=>({time:e.minute||'',text:[soccer.teams?.[e.side],e.kind,...(e.players||[])].filter(Boolean).join(' · ')}));
    return {...first,ok:true,partial,sport,title:m.title||game?.title,kind:sport==='tennis'?'tennis':first.kind,teams,live:game?.tennisLive||first.live,estimate:game?.winEstimate||first.estimate,notice:!partial&&first.notice==='Available match data · history incomplete'?null:first.notice||(partial?'Available match data · history incomplete':null),matchStage:game?.stage||null,start:m.start_date||game?.start,league:m.details?.league||game?.league||'',matchEvents:fragments.find(p=>p.matchEvents?.length)?.matchEvents||game?.hockeyLive?.events||soccerEvents,sources:[...unique.values()]};
  }
  globalThis.MatchdayComparison=Object.freeze({compose,mergeStats});
})();
