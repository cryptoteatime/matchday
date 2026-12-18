(() => {
  'use strict';
  const TTL=6*3600000;
  function table(data,year){
    const s=data?.season;
    if(s?.year!==year||!Number.isFinite(Date.parse(s.startDate))||!Number.isFinite(Date.parse(s.endDate)))throw Error('Standings season unavailable');
    // A group/conference position must never be presented as an overall rank.
    const groups=data.children;if(!Array.isArray(groups)||groups.length!==1||groups[0].standings?.season!==year)throw Error('Overall league table unavailable');
    const entries=groups[0].standings.entries;if(!Array.isArray(entries)||entries.length<2||entries.length>40)throw Error('League table unavailable');
    const teams=entries.map(e=>{const stat=n=>e.stats?.find(v=>v.name===n)?.value;return {name:e.team?.displayName,rank:stat('rank'),points:stat('points'),played:stat('gamesPlayed')};});
    if(teams.some(t=>typeof t.name!=='string'||!Number.isInteger(t.rank)||t.rank<1||t.rank>teams.length||!Number.isInteger(t.played)||t.played<1||!Number.isFinite(t.points)))throw Error('Incomplete league table');
    return {season:year,start:s.startDate,end:s.endDate,label:s.displayName||data.name,teams};
  }
  function usable(value,now=Date.now()) {return value&&Number.isFinite(value.at)&&now>=value.at&&now-value.at<TTL&&Array.isArray(value.teams)&&value.teams.length===2&&value.teams.some(t=>t&&Number.isInteger(t.rank)&&t.rank>0);}
  function nhlRanks(rows,m,at,now){
    if(!Array.isArray(rows)||rows.length<2||rows.length>40||!Number.isFinite(at)||now<at||now-at>=TTL)return null;
    const names=String(m.title||'').split(/\s+(?:at|vs\.?|@)\s+/i),start=Date.parse(m.start_date);if(names.length!==2||!Number.isFinite(start))return null;
    const date=new Date(start),year=date.getUTCFullYear()-(date.getUTCMonth()<7?1:0),season=year*10000+year+1;
    const identity=MatchdayContext.identity,aliases={newyorki:'NYI',newyorkr:'NYR',utah:'UTA'},validRank=v=>Number.isInteger(v)&&v>0&&v<=40;
    const matched=names.map(name=>{const id=identity(name),abbr=aliases[id]||(/^[A-Z]{2,3}$/.test(name)?name:null);
      const found=rows.filter(r=>r&&((abbr&&r.teamAbbrev?.default===abbr)||[r.teamName?.default,r.placeName?.default].some(n=>n&&identity(n)===id)));
      if(found.length!==1)return null;const r=found[0],day=Date.parse(r.date);
      if(r.seasonId!==season||r.gameTypeId!==2||!Number.isFinite(day)||day>now||now-day>3*86400000||!validRank(r.leagueSequence)||!Number.isInteger(r.gamesPlayed)||r.gamesPlayed<1||!Number.isFinite(r.points)||r.points<0)return null;
      const group=(label,rank)=>typeof label==='string'&&label.length>0&&label.length<=40&&validRank(rank)?{name:label,rank}:undefined;
      return {name,rank:r.leagueSequence,points:r.points,played:r.gamesPlayed,conference:group(r.conferenceName,r.conferenceSequence),division:group(r.divisionName,r.divisionSequence)};
    });
    if(matched.every(t=>!t)||matched[0]&&matched[1]&&matched[0].rank===matched[1].rank)return null;
    return {at,league:'NHL',season:String(season),source:'NHL',url:'https://www.nhl.com/standings',teams:matched};
  }
  function create({resource,now=Date.now,fallback=()=>null}){
    async function get(m){
      if(MatchdaySports.sportOf(m)==='hockey'){
        if(m.details?.league!=='NHL')return null;
        const r=await resource('nhl','standings','https://api-web.nhle.com/v1/standings/now',{ttl:3*3600000,parse:text=>{const d=JSON.parse(text);if(!Array.isArray(d.standings))throw Error('NHL standings unavailable');return d.standings;}});
        return r.stale?null:nhlRanks(r.data,m,r.at,now());
      }
      const backup=fallback(m);if(usable(backup,now()))return backup;
      const p=MatchdayLiveBackup.plan(m);if(!p||p.sport!=='soccer'||/^(?:uefa|afc)\./.test(p.league))return null;
      const d=new Date(p.start),year=['bra.1','usa.1','chn.1','arg.1','ecu.1','per.1'].includes(p.league)?d.getUTCFullYear():d.getUTCFullYear()-(d.getUTCMonth()<6?1:0);
      const url='https://site.api.espn.com/apis/v2/sports/'+p.path+'/standings?season='+year;
      const r=await resource('espn-standings',p.path+'-'+year,url,{ttl:TTL,maxStale:TTL,parse:text=>table(JSON.parse(text),year)});
      if(r.stale||now()-r.at<0||now()-r.at>=TTL||p.start<Date.parse(r.data.start)||p.start>=Date.parse(r.data.end))return null;
      const teams=p.names.map(name=>{const found=r.data.teams.filter(t=>MatchdayLiveBackup.teamMatches(name,{displayName:t.name,location:t.name},p.sport,p.league));return found.length===1?{...found[0],name}:null;});
      if(teams.some(t=>!t)||teams[0].rank===teams[1].rank)return null;
      return {at:r.at,league:m.details.league,season:r.data.label,url,teams};
    }
    async function enrich(entries){let budget=3;const leagues=new Set();for(const {milestone:m,game} of entries){if(game.sport==='hockey'){try{game.leagueRanks=await get(m)||undefined;}catch{}continue;}if(game.sport!=='soccer')continue;const backup=fallback(m);if(usable(backup,now())){game.leagueRanks=backup;continue;}const key=MatchdayLiveBackup.plan(m)?.path;if(!key)continue;if(!leagues.has(key)){if(!budget)continue;budget--;leagues.add(key);}try{game.leagueRanks=await get(m)||undefined;}catch{}}}
    return {get,enrich};
  }
  globalThis.MatchdayLeagueRanks=Object.freeze({create,table,nhlRanks,usable,TTL});
})();
