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
  function usable(value,now=Date.now()) {return value&&Number.isFinite(value.at)&&now>=value.at&&now-value.at<TTL&&Array.isArray(value.teams)&&value.teams.length===2;}
  function create({resource,now=Date.now}){
    async function get(m){
      const p=MatchdayLiveBackup.plan(m);if(!p||p.sport!=='soccer'||/^(?:uefa|afc)\./.test(p.league))return null;
      const d=new Date(p.start),year=['bra.1','usa.1','chn.1','arg.1','ecu.1','per.1'].includes(p.league)?d.getUTCFullYear():d.getUTCFullYear()-(d.getUTCMonth()<6?1:0);
      const url='https://site.api.espn.com/apis/v2/sports/'+p.path+'/standings?season='+year;
      const r=await resource('espn-standings',p.path+'-'+year,url,{ttl:TTL,maxStale:TTL,parse:text=>table(JSON.parse(text),year)});
      if(r.stale||now()-r.at<0||now()-r.at>=TTL||p.start<Date.parse(r.data.start)||p.start>=Date.parse(r.data.end))return null;
      const teams=p.names.map(name=>{const found=r.data.teams.filter(t=>MatchdayLiveBackup.teamMatches(name,{displayName:t.name,location:t.name},p.sport,p.league));return found.length===1?{...found[0],name}:null;});
      if(teams.some(t=>!t)||teams[0].rank===teams[1].rank)return null;
      return {at:r.at,league:m.details.league,season:r.data.label,url,teams};
    }
    async function enrich(entries){let budget=3;const leagues=new Set();for(const {milestone:m,game} of entries){if(game.sport!=='soccer')continue;const key=MatchdayLiveBackup.plan(m)?.path;if(!key)continue;if(!leagues.has(key)){if(!budget)continue;budget--;leagues.add(key);}try{game.leagueRanks=await get(m)||undefined;}catch{}}}
    return {get,enrich};
  }
  globalThis.MatchdayLeagueRanks=Object.freeze({create,table,usable,TTL});
})();
