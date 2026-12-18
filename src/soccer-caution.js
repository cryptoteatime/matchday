(() => {
  'use strict';
  const DAY=86400000;
  const saudi=g=>g?.sport==='soccer'&&/\bsaudi\b|\broshn\b|^ksa\.\d$/i.test(g.league||'');
  const saudiPath=path=>/^\/markets\/KXSAUDIPL(?:GAME|TOTAL|SPREAD|TEAMTOTAL|BTTS|[12]H(?:TOTAL|SPREAD|BTTS)?|ADVANCE)(?:\/|$)/i.test(path||'');
  const name=n=>globalThis.MatchdayContext?.identity(n)==='neom'?'NEOM SC':String(n||'');
  function profile(m,g,data,now=Date.now()){
    if(g.sport!=='soccer'||data?.ok!==true||data.teams?.length!==2||!data.sources?.length)return null;
    const times=data.sources.map(s=>s.fetchedAt);if(data.sources.some(s=>s.stale)||times.some(t=>!Number.isFinite(t)||now-t<0||now-t>DAY))return null;
    const labels=String(m.title||g.title||'').split(/\s+(?:at|vs\.?|@)\s+/i);if(labels.length!==2)return null;
    const teams=data.teams.map((t,i)=>{
      const through=Date.parse(t.through);if(!globalThis.MatchdayContext||MatchdayContext.identity(labels[i])!==MatchdayContext.identity(t.name)||!Number.isInteger(t.played)||t.played<5||!Number.isFinite(t.averageFor)||t.averageFor<0||t.averageFor>20||!Number.isFinite(through)||through>=Math.min(now,Date.parse(m.start_date||g.start))||now-through>90*DAY)return null;
      const recent=(t.recent||[]).filter(r=>Number.isFinite(Date.parse(r.date))&&Date.parse(r.date)<Math.min(now,Date.parse(m.start_date||g.start))&&Number.isFinite(r.for)&&r.for>=0&&Number.isFinite(r.against)&&r.against>=0).slice(0,5);
      return {recentScored:recent.length===5?recent.reduce((n,r)=>n+r.for,0)/5:null,recentAllowed:recent.length===5?recent.reduce((n,r)=>n+r.against,0)/5:null,name:name(labels[i]),played:t.played,scored:t.averageFor,allowed:Number.isFinite(t.averageAgainst)&&t.averageAgainst>=0?t.averageAgainst:null,through:t.through,scope:String(t.scope||'Available completed games').slice(0,100)};
    });return teams.some(Boolean)?{at:Math.min(...times),teams}:null;
  }
  function summary(g,now=Date.now()){
    if(g?.sport!=='soccer')return {saudi:false,teams:[],high:[],open:[]};
    const p=g.soccerScoringProfile,labels=String(g.title||'').split(/\s+(?:at|vs\.?|@)\s+/i),ranks=g.leagueRanks,fresh=t=>Number.isFinite(t)&&now>=t&&now-t<6*3600000;
    const valid=t=>t&&typeof t.name==='string'&&Number.isInteger(t.played)&&t.played>=5&&Number.isFinite(t.scored)&&t.scored>=0&&t.scored<=20;
    const history=p&&Number.isFinite(p.at)&&now>=p.at&&now-p.at<=DAY?p.teams||[]:[];
    const table=fresh(ranks?.at)&&ranks?.teams?.length===2?ranks.teams.map((r,i)=>{
      if(!r||labels.length!==2||!globalThis.MatchdayContext||MatchdayContext.identity(r.name)!==MatchdayContext.identity(labels[i])||r.at!==undefined&&!fresh(r.at)||!Number.isInteger(r.played)||r.played<5||!Number.isInteger(r.rank)||r.rank<1)return null;
      const leagueSize=Number.isInteger(r.leagueSize)&&r.leagueSize>=4&&r.leagueSize<=60&&r.rank<=r.leagueSize?r.leagueSize:null;
      return {name:name(labels[i]),rank:r.rank,league:r.league||ranks.league,leagueSize,played:r.played,scored:Number.isInteger(r.scored)&&r.scored>=0?r.scored/r.played:null,allowed:Number.isInteger(r.allowed)&&r.allowed>=0?r.allowed/r.played:null,scope:'League standings · includes live matches',includesLive:true,at:r.at??ranks.at,through:null};
    }):[];
    const indexed=labels.length===2?labels.map((label,i)=>{
      const old=history.find(t=>valid(t)&&MatchdayContext.identity(t.name)===MatchdayContext.identity(label)),row=table[i],fallback=valid(row)?row:null,t=old&&(!fallback||old.played>=fallback.played-1&&!/recent games only/i.test(old.scope||''))?old:fallback;if(!valid(t))return null;
      return {...t,...(row?{rank:row.rank,leagueSize:row.leagueSize,league:row.league}:{}),allowed:Number.isFinite(t.allowed)?t.allowed:null,recentScored:Number.isFinite(t.recentScored)?t.recentScored:null,recentAllowed:Number.isFinite(t.recentAllowed)?t.recentAllowed:null};
    }):[];
    const teams=indexed.map((t,i)=>{if(!t)return null;const other=table[1-i];return {...t,opponent:other&&other.leagueSize&&other.rank>other.leagueSize*.75?{name:other.name,rank:other.rank,leagueSize:other.leagueSize,league:other.league}:null};}).filter(Boolean);
    const high=teams.filter(t=>t.scored>=2),open=teams.filter(t=>t.allowed!==null&&t.scored+t.allowed>=3.5);
    return {saudi:saudi(g),teams,high,open};
  }
  globalThis.MatchdaySoccerCaution=Object.freeze({saudi,saudiPath,name,profile,summary});
})();
