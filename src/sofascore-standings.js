(() => {
 'use strict';const TTL=6*3600000;
 const withSize=(team,rows,table)=>rows.length>=4&&table.querySelectorAll('a[href^="/football/team/"]').length===rows.length&&rows.every(r=>r.rank<=rows.length)?{...team,leagueSize:rows.length}:team;
 const savedSize=t=>Number.isInteger(t.leagueSize)&&t.leagueSize>=4&&t.leagueSize<=60&&t.rank<=t.leagueSize?{leagueSize:t.leagueSize}:{};
 function rowsFor(table){
  const rows=[];for(const a of table.querySelectorAll('a[href^="/football/team/"]')){
   const row=a.firstElementChild;if(!row)continue;
   const name=a.querySelector('img[alt]')?.getAttribute('alt'),rank=Number(row.querySelector('[class~="w_2xl"]')?.textContent.trim()),cells=[...row.querySelectorAll(':scope > div > bdi')].map(e=>e.textContent.trim());
   if(!name||!Number.isInteger(rank)||rank<1||rank>60||cells.length<7)continue;
   const [played,wins,draws,losses]=cells.slice(0,4).map(Number),goals=/^(\d+):(\d+)$/.exec(cells[5]),points=Number(cells.at(-1));
   if(![played,wins,draws,losses,points].every(Number.isInteger)||played<1||wins+draws+losses!==played||!goals)continue;
   rows.push({name,rank,played,points,scored:Number(goals[1]),allowed:Number(goals[2]),record:`${wins}–${draws}–${losses}`});
  }return rows.length>=2&&new Set(rows.map(t=>t.rank)).size===rows.length?rows:[];
 }
 function collect(doc,href,at=Date.now()){
  const meta=MatchdaySofascore.describe(doc,href),panel=MatchdaySofascore.pane(doc,'standings');if(!meta||!panel||panel.hidden||panel.closest('[aria-hidden="true"]'))return null;
  const selected=panel.querySelector('[role="tab"][id$="-tab-total"][aria-selected="true"]'),table=selected&&doc.getElementById(selected.getAttribute('aria-controls'));if(!table)return null;
  const rows=rowsFor(table);if(!rows.length)return null;
  const teams=['home','away'].map(side=>{const found=rows.filter(t=>MatchdaySofascore.sameClub(t.name,meta.identity[side]));return found.length===1?withSize(found[0],rows,table):null;});if(teams.some(t=>!t)||MatchdaySofascore.sameClub(teams[0].name,teams[1].name))return null;
  const league=doc.querySelector('main a[href*="/football/tournament/"]')?.textContent.trim()||meta.identity.competition||'League';return {...meta,at,league:league.slice(0,160),source:'Sofascore',teams};
 }
 function clean(raw,href,now=Date.now()){
  const page=MatchdaySofascore.url(href),i=raw?.identity;
  if(!page||page!==MatchdaySofascore.url(raw?.url)||!Number.isFinite(raw.at)||raw.at>now||now-raw.at>=TTL||!i||!Number.isFinite(i.start)||Math.abs(i.start-now)>36*3600000||!['home','away'].every(s=>typeof i[s]==='string'&&i[s].length>0&&i[s].length<=120)||!Array.isArray(raw.teams)||raw.teams.length!==2||raw.teams.some((t,n)=>!MatchdaySofascore.sameClub(t?.name,i[n?'away':'home'])||!Number.isInteger(t.rank)||t.rank<1||t.rank>60||!Number.isInteger(t.played)||t.played<1||!Number.isInteger(t.points)||![t.scored,t.allowed].every(v=>Number.isInteger(v)&&v>=0&&v<500)))return null;
  return {url:page,at:raw.at,identity:{home:i.home,away:i.away,start:i.start,...(typeof i.competition==='string'&&i.competition.length<=240?{competition:i.competition}:{})},league:String(raw.league||'League').slice(0,160),source:'Sofascore',teams:raw.teams.map(t=>({name:t.name,rank:t.rank,played:t.played,points:t.points,scored:t.scored,allowed:t.allowed,...savedSize(t),record:/^\d+–\d+–\d+$/.test(t.record||'')?t.record:null}))};
 }
 function teamUrl(value){try{const u=new URL(value);return u.origin==='https://www.sofascore.com'&&!u.search&&!u.hash&&!u.username&&!u.password&&/^\/football\/team\/[a-z0-9-]+\/\d{1,12}\/?$/.test(u.pathname)?u.origin+u.pathname.replace(/\/$/,''):null;}catch{return null;}}
 function seasonCurrent(label,now){const year=new Date(now).getUTCFullYear(),month=new Date(now).getUTCMonth(),m=/^(\d{2}|\d{4})(?:\/(\d{2}|\d{4}))?$/.exec(label||'');if(!m)return false;const a=Number(m[1])+(m[1].length===2?2000:0),b=m[2]?Number(m[2])+(m[2].length===2?2000:0):a;return b>=year&&a<=year&&b-a<=1&&(month<6||b!==year||a===year);}
 function cleanTeam(raw,href,now=Date.now()){
  const page=teamUrl(href),t=raw?.team;if(!page||page!==teamUrl(raw?.url)||!Number.isFinite(raw.at)||raw.at>now||now-raw.at>=TTL||!seasonCurrent(raw.season,now)||typeof raw.league!=='string'||!raw.league.trim()||raw.league.length>160||/\bcup\b|champions|europa|beker|taça|copa|knockout/i.test(raw.league)||typeof raw.name!=='string'||!raw.name||raw.name.length>120||!t||!MatchdaySofascore.sameClub(raw.name,t.name)||!Number.isInteger(t.rank)||t.rank<1||t.rank>60||!Number.isInteger(t.played)||t.played<1||t.played>70||!Number.isInteger(t.points)||![t.scored,t.allowed].every(v=>Number.isInteger(v)&&v>=0&&v<500))return null;
  const record=/^(\d+)–(\d+)–(\d+)$/.exec(t.record||'');if(!record||record.slice(1).reduce((a,n)=>a+Number(n),0)!==t.played)return null;
  return {url:page,at:raw.at,name:raw.name,gender:['Male','Female'].includes(raw.gender)?raw.gender:null,league:raw.league,season:raw.season,source:'Sofascore',team:{name:t.name,rank:t.rank,played:t.played,points:t.points,scored:t.scored,allowed:t.allowed,...savedSize(t),record:t.record}};
 }
 function collectTeam(doc,href,at=Date.now()){
  const page=teamUrl(href),panel=MatchdaySofascore.pane(doc,'standings');if(!page||!panel||panel.hidden||panel.closest('[aria-hidden="true"]'))return null;
  let meta;for(const script of doc.querySelectorAll('script[type="application/ld+json"]')){if(script.textContent.length>200000)continue;try{const e=JSON.parse(script.textContent);if(e['@type']==='SportsTeam'&&e.sport==='Football'&&teamUrl(e.url)===page)meta=e;}catch{}}
  if(!meta)return null;const controls=[...panel.querySelectorAll('[role="combobox"]')],label=c=>doc.getElementById(c.getAttribute('aria-labelledby'))?.textContent.trim(),league=controls.find(c=>label(c)==='tournaments')?.textContent.trim(),season=controls.find(c=>label(c)==='seasons')?.textContent.trim();
  const selected=panel.querySelector('[role="tab"][id$="-tab-total"][aria-selected="true"]'),table=selected&&doc.getElementById(selected.getAttribute('aria-controls'));if(!table)return null;const rows=rowsFor(table),found=rows.filter(t=>MatchdaySofascore.sameClub(t.name,meta.name));if(found.length!==1)return null;
  return cleanTeam({url:page,at,name:meta.name,gender:meta.gender,league,season,team:withSize(found[0],rows,table)},page,at);
 }
 globalThis.MatchdaySofaStandings=Object.freeze({TTL,collect,clean,teamUrl,seasonCurrent,cleanTeam,collectTeam});
})();
