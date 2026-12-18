(() => {
 'use strict';
 const KEY='matchdaySofaPages',TTL=360000;
 const key=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,''),aliases={almokawloon:'arabcontractors',modern:'modernsport',universitariodedeportes:'universitario',elmahallah:'ghazlelmahalla',elmahalla:'ghazlelmahalla',madeira:'maritimo',csmaritimo:'maritimo',kbeerschotva:'beerschot',clubbruggekviinxt:'clubnxtu23',clubbruggekvii:'clubnxtu23',clubbruggeii:'clubnxtu23',clubnxt:'clubnxtu23'},club=s=>aliases[key(s)]||globalThis.MatchdayContext?.identity(s)||key(s);
 const searchTitle=title=>String(title||'').split(/(\s+(?:vs\.?|at|@)\s+)/i).map((s,i)=>i===1?s:({madeira:'CS Marítimo',elmahallah:'Ghazl El Mahalla FC',elmahalla:'Ghazl El Mahalla FC',kbeerschotva:'Beerschot',clubbruggekviinxt:'Club NXT U23',clubbruggekvii:'Club NXT U23',clubbruggeii:'Club NXT U23',clubnxt:'Club NXT U23'}[key(s)]||s)).join('');
 const searchQueries=title=>[...new Set([searchTitle(title),...searchTitle(title).split(/\s+(?:vs\.?|at|@)\s+/i)].map(s=>s.trim()).filter(Boolean))].slice(0,3);
 function sameClub(a,b){
  if(club(a)===club(b))return true;
  if(aliases[key(a)]||aliases[key(b)])return false;
  const flags=n=>String(n).toLowerCase().match(/\b(?:women|ladies|reserves?|u[ -]?\d{2}|ii|iii)\b/g)?.join('|')||'';
  if(flags(a)!==flags(b))return false;
  const tokens=n=>String(n).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').split(' ').filter(t=>t&&!/^(?:fc|afc|cf|sc|ac|fk|club|de|the|al)$/.test(t));
  const x=tokens(a),y=tokens(b),short=x.length<=y.length?x:y,long=x.length<=y.length?y:x;
  return short.length>0&&short.some(t=>t.length>=4&&!/^(?:city|united|athletic|sporting|racing|real|saint)$/.test(t))&&short.every(t=>long.includes(t));
 }
 function searchResults(doc,href){
  if(!directoryUrl(href))return [];const rows=[];
  for(const a of doc.querySelectorAll('[role="dialog"] a[data-id][href*="/football/match/"]')){
   let link;try{link=url(new URL(a.getAttribute('href'),href).href);}catch{}const images=[...a.querySelectorAll('img[alt]')],id=/#id:(\d+)$/.exec(link||'')?.[1];
   if(!id||id!==a.getAttribute('data-id')||images.length<2)continue;
   const [home,away]=images.slice(0,2).map(e=>e.getAttribute('alt'));if(!home||!away||home.length>120||away.length>120||sameClub(home,away))continue;
   rows.push({url:link,home,away,today:[...a.querySelectorAll('span')].some(n=>n.textContent.trim()==='Today')});if(rows.length>=40)break;
  }return rows;
 }
 function searchTeams(doc,href){
  if(!directoryUrl(href)||!globalThis.MatchdaySofaStandings)return [];const rows=[];
  for(const a of doc.querySelectorAll('[role="dialog"] a[href*="/football/team/"]')){let page;try{page=MatchdaySofaStandings.teamUrl(new URL(a.getAttribute('href'),href).href);}catch{}const name=a.querySelector('img[alt]')?.getAttribute('alt');if(page&&name&&name.length<=120&&/\bFootball\b/.test(a.textContent)&&!rows.some(r=>r.url===page))rows.push({name,url:page});if(rows.length>=20)break;}return rows;
 }
 function teamFixtures(doc,href,expected,at=Date.now()){
  const page=globalThis.MatchdaySofaStandings?.teamUrl(href);if(!page||!expected||page!==expected.url)return null;let verified=false;
  for(const script of doc.querySelectorAll('script[type="application/ld+json"]')){if(script.textContent.length>200000)continue;try{const t=JSON.parse(script.textContent);if(t['@type']==='SportsTeam'&&t.sport==='Football'&&MatchdaySofaStandings.teamUrl(t.url)===page&&sameClub(t.name,expected.name))verified=true;}catch{}}if(!verified)return null;
  const rows=directory(doc,'https://www.sofascore.com/football',at)?.rows||[];
  return {at,rows:rows.map(r=>{const labels=[...doc.querySelectorAll('main a[data-id][aria-labelledby]')].filter(a=>{try{return url(new URL(a.getAttribute('href'),href).href)===r.url;}catch{return false;}}).map(a=>doc.getElementById(a.getAttribute('aria-labelledby'))?.textContent||'');return {...r,live:labels.some(s=>/\bLive\s*$/.test(s)),inactive:labels.length>0&&labels.every(s=>/\bEnded\b|\bPostponed\b|\bCancelled\b/.test(s))};})};
 }
 function url(value){try{const u=new URL(value),event=/(?:^#|,)id:(\d{1,12})(?:,|$)/.exec(u.hash);return u.origin==='https://www.sofascore.com'&&!u.search&&!u.username&&!u.password&&/^\/football\/match\/[a-z0-9-]+\/[a-zA-Z0-9]+\/?$/.test(u.pathname)&&(!u.hash||/^#(?:id:\d{1,12}(?:,tab:(?:statistics|lineups|standings))?|tab:(?:statistics|lineups|standings))$/.test(u.hash))?u.origin+u.pathname.replace(/\/$/,'')+(event?'#id:'+event[1]:''):null;}catch{return null;}}
 function directoryUrl(value){try{const u=new URL(value),date=/^\/football\/(\d{4}-\d{2}-\d{2})$/.exec(u.pathname);return u.origin==='https://www.sofascore.com'&&!u.search&&!u.hash&&!u.username&&!u.password&&(['/','/football','/football/'].includes(u.pathname)||Boolean(date&&new Date(date[1]).toISOString().slice(0,10)===date[1]));}catch{return false;}}
 function describe(doc,href){
  const page=url(href);if(!page)return null;
  for(const script of doc.querySelectorAll('script[type="application/ld+json"]')){if(script.textContent.length>100000)continue;try{const e=JSON.parse(script.textContent);if(e['@type']==='SportsEvent'&&e.sport==='Football'&&['home','away'].every(s=>typeof e[s+'Team']?.name==='string'&&e[s+'Team'].name.length>0&&e[s+'Team'].name.length<=120)&&/(?:Z|[+-]\d{2}:\d{2})$/.test(e.startDate||'')&&Number.isFinite(Date.parse(e.startDate)))return {url:page,teamPages:['home','away'].map(side=>({name:e[side+'Team'].name,url:globalThis.MatchdaySofaStandings?.teamUrl(e[side+'Team'].url)})).filter(t=>t.url),identity:{home:e.homeTeam.name,away:e.awayTeam.name,start:Date.parse(e.startDate),...(typeof e.description==='string'?{competition:e.description.slice(0,240)}:{})}};}catch{}}
  return null;
 }
 function directory(doc,href,at=Date.now()){
  if(!directoryUrl(href))return null;const rows=new Map();
  for(const a of doc.querySelectorAll('main a[data-id][href*="/football/match/"]')){let link;try{link=url(new URL(a.getAttribute('href'),href).href);}catch{}const id=/#id:(\d+)$/.exec(link||'')?.[1],label=a.querySelector('button[aria-label^="Favourite "]')?.getAttribute('aria-label'),names=label?.slice(10).split(' - ')||[...a.querySelectorAll('bdi[class~="textStyle_body.medium"]')].map(n=>n.textContent.trim());
   if(!id||id!==a.getAttribute('data-id')||names?.length!==2||names.some(n=>!n.trim()||n.length>120)||club(names[0])===club(names[1]))continue;rows.set(link,{url:link,home:names[0].trim(),away:names[1].trim()});if(rows.size>=600)break;
  }return {at,rows:[...rows.values()]};
 }
 const pane=(doc,name)=>doc.getElementById('tabpanel-'+name)||doc.querySelector('[role="tabpanel"][id$="-tabpanel-'+name+'"]');
 function lineups(doc){
  const panel=pane(doc,'lineups');if(!panel||panel.hidden||panel.closest('[aria-hidden="true"]'))return null;
  const result={};
  for(const [side,position] of [['home','left'],['away','right']]){
   const halves=panel.querySelectorAll('.FootballTerrainHalf__root--side_'+position);if(halves.length!==1)continue;
   const starters=[];
   for(const label of halves[0].querySelectorAll('span[class~="textStyle_table.small"][class~="c_onColor.primary"]')){
    const number=label.firstElementChild?.textContent.trim(),name=Array.from(label.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim().replace(/^\(c\)\s*/, '');
    if(/^\d{1,3}$/.test(number||'')&&name&&name.length<=100)starters.push({name,number:Number(number),position:''});
   }
   if(starters.length===11&&new Set(starters.map(p=>p.number)).size===11)result[side]={starters};
  }
  return Object.keys(result).length?result:null;
 }
 const clockText=s=>{const raw=String(s).trim(),added=/^(\d{1,3})['′]\+(\d{1,2}):([0-5]\d)$/.exec(raw);return added?String(Number(added[1])+Number(added[2]))+':'+added[3]:/^\d{1,3}:[0-5]\d$/.test(raw)?raw:null;};
 const number=v=>/^(?:\d+)(?:\.\d+)?%?$/.test(String(v).trim())?Number(String(v).trim().replace('%','')):null;
 function collect(doc,href,at=Date.now()){
  const page=url(href);if(!page)return null;
  let event;for(const script of doc.querySelectorAll('script[type="application/ld+json"]')){if(script.textContent.length>100000)continue;try{const d=JSON.parse(script.textContent);if(d['@type']==='SportsEvent'&&d.sport==='Football'&&d.homeTeam?.name&&d.awayTeam?.name)event=d;}catch{}}
  if(!event||!/(?:Z|[+-]\d{2}:\d{2})$/.test(event.startDate||''))return null;
  const links=Array.from(doc.querySelectorAll('a[href]')),teamLink=t=>{try{const path=new URL(t.url).pathname;return links.find(a=>new URL(a.getAttribute('href'),page).pathname===path);}catch{return null;}},home=teamLink(event.homeTeam),away=teamLink(event.awayTeam),header=home?.parentElement;
  if(!header||!away||!header.contains(away))return null;
  const scores=[...new Set(Array.from(header.querySelectorAll('span'),n=>n.textContent.trim()).filter(s=>/^\d{1,2}\s*-\s*\d{1,2}$/.test(s)))],clocks=[...new Set(Array.from(header.querySelectorAll('div,span'),n=>clockText(n.textContent)).filter(Boolean))];
  const liveLabels=Array.from(header.querySelectorAll('[class~="c_status.live"]'),n=>n.textContent.trim()),halftime=liveLabels.includes('Halftime');
  if(scores.length!==1||(halftime?clocks.length!==0:clocks.length!==1))return null;
  const identity={home:event.homeTeam.name,away:event.awayTeam.name,start:Date.parse(event.startDate),score:scores[0].split('-').map(s=>Number(s.trim())),minute:halftime?45:Number(clocks[0].split(':')[0]),...(typeof event.description==='string'?{competition:event.description.slice(0,240)}:{})},result={schema:1,url:page,at,identity};
  const allPane=pane(doc,'ALL'),metrics={'Ball possession':'possession','Total shots':'shots','Shots on target':'onTarget','Expected goals':'xg','Expected goals (xG)':'xg'};
  if(allPane&&!allPane.hidden&&!allPane.closest('[aria-hidden="true"]')&&Array.from(pane(doc,'statistics')?.querySelectorAll('[role="tab"][aria-selected="true"]')||[]).some(n=>n.textContent.trim()==='All')){
   const stats={home:{},away:{}};
   for(const label of allPane.querySelectorAll('span')){const metric=metrics[label.textContent.trim()];if(!metric)continue;for(let p=label,n=0;p&&n<7;p=p.parentElement,n++){
    const children=Array.from(p.children);if(children.length!==3||!children[1].contains(label))continue;
    const h=number(children[0].textContent),a=number(children[2].textContent);if(h===null||a===null)continue;stats.home[metric]=h;stats.away[metric]=a;break;
   }}
   for(const bar of allPane.querySelectorAll('[role="progressbar"][aria-valuetext]')){
    const label=doc.getElementById(bar.getAttribute('aria-labelledby'))?.textContent||bar.getAttribute('aria-label')||'',n=number(bar.getAttribute('aria-valuetext'));
    for(const [metric,k] of Object.entries(metrics))for(const side of ['home','away'])if(label===metric+', '+identity[side]&&n!==null)stats[side][k]=n;
   }
   if(Object.keys(stats.home).length)result.stats=stats;
  }
  if(halftime){result.live=true;result.phase='halftime';}else if(liveLabels.some(label=>clockText(label)===clocks[0])){result.live=true;result.clock=clocks[0];}
  const period=Array.from(doc.querySelectorAll('main [class~="c_status.live"]'),n=>/^(1st|2nd) half \d+ - \d+$/.exec(n.textContent.trim())).filter(Boolean);if(period.length===1)result.period=period[0][1]==='1st'?1:2;
  const xi=lineups(doc);if(xi)result.lineups=xi;
  for(const table of doc.querySelectorAll('table')){
   const headings=Array.from(table.querySelectorAll('thead th')).flatMap(n=>Array(Math.min(4,n.colSpan||1)).fill(n.querySelector('.sr_true')?.textContent.trim()||n.textContent.trim())),goals=headings.indexOf('Goals'),minutes=headings.indexOf('Minutes played');if(goals<0||minutes<0)continue;
   const players={home:[],away:[]},teamIds=Object.fromEntries(['home','away'].map(side=>[side,/\/(\d+)\/?$/.exec(event[side+'Team']?.url||'')?.[1]]));
   for(const row of Array.from(table.querySelectorAll('tbody tr')).slice(0,60)){
    const cells=Array.from(row.querySelectorAll('td')),link=row.querySelector('a[href^="/football/player/"]'),team=link?.querySelector('img[alt]')?.getAttribute('alt')||cells[0]?.querySelector('img[alt]')?.getAttribute('alt'),imageTeam=[...link?.querySelectorAll('img[src]')||[]].map(n=>/\/team\/(\d+)\/image(?:\/|$)/.exec(n.getAttribute('src'))?.[1]).filter(Boolean),side=teamIds.home&&imageTeam.includes(teamIds.home)?'home':teamIds.away&&imageTeam.includes(teamIds.away)?'away':sameClub(team,identity.home)?'home':sameClub(team,identity.away)?'away':null;
    if(!side||!link)continue;const id=/\/(\d+)\/?$/.exec(link.getAttribute('href'))?.[1],name=(link.querySelector('span[class~="textStyle_body.medium"]')?.textContent||link.textContent).trim(),rating=row.querySelector('[data-rating]')?.getAttribute('data-rating')||cells.map(c=>/Rating\s+(\d(?:\.\d+)?)(?:$|\s)/.exec(c.textContent)?.[1]).find(Boolean),min=/^(\d{1,3})['′]$/.exec(cells[minutes]?.textContent.trim()||'')?.[1];
    if(id&&name){const assists=headings.indexOf('Assists'),position=headings.indexOf('Position'),fields=['Tackles (won)','Accurate passes','Duels (won)','Ground duels (won)','Aerial duels (won)'],details=fields.flatMap(label=>{const index=headings.indexOf(label),value=index>=0?cells[index]?.textContent.trim():'';return value&&/^[\d\s/()%.-]{1,60}$/.test(value)?[{name:label,value}]:[];});players[side].push({id,name,goals:number(cells[goals]?.textContent),minutes:min?Number(min):null,rating:rating||null,...(assists>=0?{assists:number(cells[assists]?.textContent)}:{}),...(position>=0&&/^[GDMF]$/.test(cells[position]?.textContent.trim()||'')?{position:cells[position].textContent.trim()}:{}),...(details.length?{details}:{})});}
   }if(players.home.length||players.away.length)result.players=players;
  }
  return result.stats||result.players||result.lineups||result.live?result:null;
 }
 function clean(raw,href,now,replay=false){
  const page=url(href),i=raw?.identity;if(!page||url(raw?.url)!==page||raw?.schema!==1||!Number.isFinite(raw.at)||raw.at>now||now-raw.at>(replay?7*86400000:300000)||!i||!['home','away'].every(s=>typeof i[s]==='string'&&i[s].length>0&&i[s].length<=120)||club(i.home)===club(i.away)||!Number.isFinite(i.start)||Math.abs(i.start-raw.at)>12*3600000||!Array.isArray(i.score)||i.score.length!==2||!i.score.every(n=>Number.isInteger(n)&&n>=0&&n<100)||!Number.isInteger(i.minute)||i.minute<0||i.minute>150)return null;
  const out={schema:1,url:page,at:raw.at,identity:{home:i.home,away:i.away,start:i.start,score:[...i.score],minute:i.minute,...(typeof i.competition==='string'&&i.competition.length<=240?{competition:i.competition}:{})}};
  if(raw.live===true&&/^\d{1,3}:[0-5]\d$/.test(raw.clock||'')&&Number(raw.clock.split(':')[0])===i.minute){out.live=true;out.clock=raw.clock;}
  if(raw.live===true&&raw.phase==='halftime'&&i.minute===45&&!raw.clock){out.live=true;out.phase='halftime';}
  if(out.live&&[1,2].includes(raw.period))out.period=raw.period;
  if(raw.stats){out.stats={home:{},away:{}};for(const k of ['onTarget','shots','possession','xg'])for(const side of ['home','away']){const n=raw.stats[side]?.[k];if(typeof n==='number'&&Number.isFinite(n)&&n>=0&&(k==='possession'?n<=100:k==='xg'?n<=30:Number.isInteger(n)&&n<200))out.stats[side][k]=n;}
   for(const s of ['home','away'])if(out.stats[s].onTarget>out.stats[s].shots)delete out.stats[s].onTarget;
   if(['home','away'].some(s=>!Object.keys(out.stats[s]).length))delete out.stats;
  }
  if(raw.players){out.players={};for(const side of ['home','away'])out.players[side]=(Array.isArray(raw.players[side])?raw.players[side]:[]).slice(0,40).filter(p=>/^\d{1,12}$/.test(p?.id||'')&&typeof p.name==='string'&&p.name.length>0&&p.name.length<=100).map(p=>({id:p.id,name:p.name,goals:Number.isInteger(p.goals)&&p.goals>=0&&p.goals<20?p.goals:null,minutes:Number.isInteger(p.minutes)&&p.minutes>=0&&p.minutes<=150?p.minutes:null,rating:/^(?:[0-9](?:\.\d)?|10(?:\.0)?)$/.test(p.rating||'')?String(p.rating):null}));}
  if(raw.players)for(const side of ['home','away'])for(const p of out.players[side]){const original=raw.players[side].find(v=>v.id===p.id);if(Number.isInteger(original.assists)&&original.assists>=0&&original.assists<20)p.assists=original.assists;if(/^[GDMF]$/.test(original.position||''))p.position=original.position;const details=(Array.isArray(original.details)?original.details:[]).slice(0,5).filter(d=>['Tackles (won)','Accurate passes','Duels (won)','Ground duels (won)','Aerial duels (won)'].includes(d?.name)&&typeof d.value==='string'&&/^[\d\s/()%.-]{1,60}$/.test(d.value));if(details.length)p.details=details.map(d=>({name:d.name,value:d.value}));}
  if(raw.lineups){out.lineups={};for(const side of ['home','away']){const players=raw.lineups[side]?.starters;if(!Array.isArray(players)||players.length!==11||new Set(players.map(p=>p?.number)).size!==11||!players.every(p=>typeof p?.name==='string'&&p.name.trim()&&p.name.length<=100&&Number.isInteger(p.number)&&p.number>=0&&p.number<1000))continue;out.lineups[side]={starters:players.map(p=>({name:p.name,number:p.number,position:''}))};}if(!Object.keys(out.lineups).length)delete out.lineups;}
  return out.stats||out.players||out.lineups||out.live?out:null;
 }
 function matches(m,row){
  const i=row.identity,names=String(m.title||'').split(/\s+(?:at|vs\.?|@)\s+/i),homeFirst=!/\s(?:at|@)\s/i.test(m.title);
  if(names.length!==2||!i||!Number.isFinite(Date.parse(m.start_date))||!Number.isFinite(i.start)||Math.abs(Date.parse(m.start_date)-i.start)>60000)return false;
  const women=/\bwomen\b|\bliga f\b/i.test(m.details?.league||''),verifiedWomen=women&&(row.provisional===true||/\bwomen\b/i.test(i.competition||''));
  const name=s=>{let v=String(s);if(verifiedWomen)v=v.replace(/\bwomen(?:'s)?\b/gi,'').trim();const k=club(v);return k==='adelaide'?'adelaideunited':verifiedWomen&&k==='newcastleunitedjets'?'newcastle':k;};
  return [0,1].every(n=>{const a=names[homeFirst?n:1-n],b=i[n?'away':'home'];return club(a)===club(b)||name(a)===name(b)||sameClub(a,b);});
 }
 function create({storage,tabs,runtime,publish=()=>{},now=Date.now,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
  let state={entries:[],standings:[],links:[],directory:[],lookups:[],worker:null,clubStandings:[],clubLookups:[],clubRefs:[]},queue=Promise.resolve(),flight,lastCandidates=[];
  const validLink=r=>r&&url(r.url)&&['home','away'].every(s=>typeof r.identity?.[s]==='string'&&r.identity[s].length>0&&r.identity[s].length<=120)&&Number.isFinite(r.identity.start)&&Number.isFinite(r.at)&&r.at<=now()&&now()-r.at<36*3600000;
  const ready=storage.get(KEY).then(async v=>{const s=v[KEY];if(s?.schema===1){state.standings=(s.standings||[]).map(r=>globalThis.MatchdaySofaStandings?.clean(r,r.url,now())).filter(Boolean).slice(-80);state.entries=(s.entries||[]).filter(r=>clean(r,r.url,now(),true)).slice(0,60);state.links=(s.links||[]).filter(validLink).slice(-200);state.directory=(s.directory||[]).filter(r=>url(r.url)&&typeof r.home==='string'&&typeof r.away==='string').slice(0,600);state.lookups=(s.lookups||[]).filter(r=>typeof r.id==='string'&&Number.isFinite(r.start)&&Number.isFinite(r.next)&&r.next<now()+3600000).slice(-200);state.clubStandings=(s.clubStandings||[]).map(r=>globalThis.MatchdaySofaStandings?.cleanTeam(r,r.url,now())).filter(Boolean).slice(-120);state.clubLookups=(s.clubLookups||[]).filter(r=>globalThis.MatchdaySofaStandings?.teamUrl(r.url)&&Number.isFinite(r.next)&&r.next<now()+3600000).slice(-120);state.clubRefs=(s.clubRefs||[]).filter(r=>typeof r.id==='string'&&Number.isFinite(r.start)&&Number.isFinite(r.at)&&now()-r.at<24*3600000&&Array.isArray(r.refs)&&r.refs.every(t=>typeof t.name==='string'&&globalThis.MatchdaySofaStandings?.teamUrl(t.url))).slice(-80);state.worker=s.worker||null;if(s.progress&&typeof s.progress.stage==='string')state.progress=s.progress;for(const k of ['lastRun','lastUpcomingRun','lastClubRun','directoryAt','directoryNext'])state[k]=Number.isFinite(s[k])?s[k]:0;if(s.directoryView&&Number.isFinite(s.directoryView.at)&&['expanded','collapsed'].every(k=>Number.isInteger(s.directoryView[k])&&s.directoryView[k]>=0&&s.directoryView[k]<=400))state.directoryView={at:s.directoryView.at,expanded:s.directoryView.expanded,collapsed:s.directoryView.collapsed,live:s.directoryView.live===true};if(state.worker&&tabs?.retireLegacy&&state.worker.transport!=='window'){await tabs.retireLegacy(state.worker);state.worker=null;await save();}}}).catch(()=>{}),save=()=>storage.set({[KEY]:{schema:1,...state}});
  async function closeOwned(){const w=state.worker;if(!w)return;try{const t=await tabs.get(w.id);if(!t.active&&(['directory','search'].includes(w.kind)?directoryUrl(t.url):pageUrl(t.url)===pageUrl(w.url)))await tabs.remove(w.id);}catch{}state.worker=null;await save();}
  const own=(sender,nonce)=>sender.id===runtime.id&&sender.frameId===0&&sender.tab?.id===state.worker?.id&&nonce===state.worker?.nonce;
  async function permit(sender,nonce,wait=false){await ready;if(!own(sender,nonce))return false;if(wait){await pause(50);if(!own(sender,nonce))return false;}const w=state.worker;try{const t=await tabs.get(w.id);return !t.active&&(['directory','search'].includes(w.kind)?directoryUrl(t.url):pageUrl(t.url)===pageUrl(w.url));}catch{return false;}}
  function forGame(m,g){const rows=state.entries.filter(r=>matches(m,r));if(rows.length!==1||g?.sport!=='soccer'||!g.live||g.delayed||g.extended||g.scoreConflict)return null;const r=rows[0];
   const current=(t,i)=>Number.isFinite(t)&&now()>=t&&now()-t<=TTL&&i?.score[0]===g.homeScore&&i.score[1]===g.awayScore&&Math.abs(i.minute-(g.elapsedMinutes??i.minute))<=5;
   const stats=current(r.statsAt,r.statsIdentity)&&r.stats,players=current(r.playersAt,r.playersIdentity)&&r.players,lineups=r.lineups&&Number.isFinite(r.lineupsAt)&&now()>=r.lineupsAt&&now()-r.lineupsAt<=6*3600000?r.lineups:null;if(!stats&&!players&&!lineups)return null;
   return {url:r.url,identity:r.identity,...(stats?{statsData:{ok:true,source:'Sofascore page',sourceUrl:r.url,at:r.statsAt,stats:r.stats,observation:{home:r.statsIdentity.score[0],away:r.statsIdentity.score[1]}}}:{}),...(players?{players:r.players,playersAt:r.playersAt}:{}),...(lineups?{lineups,lineupsAt:r.lineupsAt}:{})};
  }
  function scoreForGame(m,g){
   if(!g||g.sport!=='soccer'||g.future&&!g.awaitingStart||g.extended||g.scoreConflict||g.paused&&(!g.delayed||g.pauseLabel&&g.pauseLabel!=='DATA DELAYED')||Date.parse(m.start_date)>now())return null;
   const rows=state.entries.filter(r=>matches(m,r));if(rows.length!==1)return null;const r=rows[0],i=r.scoreIdentity;
   const checked=r.scoreCheckedAt??r.scoreAt,halftime=r.scorePhase==='halftime';
   if(!i||!clean({...r,at:r.scoreAt,identity:i,live:true,phase:r.scorePhase,stats:undefined,players:undefined},r.url,now(),true)||!Number.isFinite(checked)||checked<r.scoreAt||now()<checked||now()-checked>(halftime?180000:90000))return null;
   if(halftime&&now()-r.scoreAt>25*60000)return null;
   const primary= g.live&&!g.delayed&&g.score&&Number.isFinite(g.total)&&g.scoreSource!=='Sofascore page';
   if(primary){
    // Prefer an observed advance, never a regressing score/half or an older source.
    const primaryHalf=/halftime/i.test(g.stage||'')?1.5:g.soccerPeriod===1?1:g.soccerPeriod===2?2:null,sourceHalf=halftime?1.5:r.scorePeriod|| (i.minute<45?1:2);
    if(g.homeScore>i.score[0]||g.awayScore>i.score[1]||primaryHalf!==null&&sourceHalf<primaryHalf||Number.isFinite(g.scoreUpdatedAt)&&g.scoreUpdatedAt>checked)return null;
    const progressed=primaryHalf!==null&&sourceHalf>primaryHalf||Number.isFinite(g.elapsedMinutes)&&i.minute>g.elapsedMinutes||i.score[0]>g.homeScore||i.score[1]>g.awayScore;
    if(!progressed)return null;
   }
   const minute=i.minute,homeFirst=g.homeIndex!==1,period=halftime?1:r.scorePeriod||(minute<45?1:2);
   return {live:true,paused:false,pauseLabel:'',future:false,awaitingStart:false,delayed:false,retained:false,scoreNote:'',homeScore:i.score[0],awayScore:i.score[1],total:i.score[0]+i.score[1],score:(homeFirst?i.score:[...i.score].reverse()).join(' – '),elapsedMinutes:minute,remaining:halftime?2700:minute>=90?null:(90-minute)*60,stage:halftime?'Halftime':(period===1?'1st':'2nd')+" - "+minute+"'",stoppage:!halftime&&((period===1&&minute>=45)||(period===2&&minute>=90)),soccerPeriod:period,announcedAdded:null,projectionEndMinutes:minute>=90?null:90,scoreSource:'Sofascore page',scoreSourceAt:r.scoreAt,scoreUpdatedAt:r.scoreAt,scoreCheckedAt:checked,receivedAt:r.scoreAt,feedTimeUnknown:false};
  }

  function ranksForGame(m){const rows=state.standings.filter(r=>matches(m,r)&&now()>=r.at&&now()-r.at<6*3600000);if(rows.length===1){const r=rows[0],teams=/\s(?:at|@)\s/i.test(m.title)?[...r.teams].reverse():r.teams,names=m.title.split(/\s+(?:at|vs\.?|@)\s+/i);return {at:r.at,league:r.league,url:r.url,source:'Sofascore',teams:teams.map((t,i)=>({...t,name:names[i]}))};}
   const link=state.links.find(r=>r.id===m.id&&matches(m,r)),names=m.title.split(/\s+(?:at|vs\.?|@)\s+/i),providerNames=link?[link.identity.home,link.identity.away]:[...names];if(/\s(?:at|@)\s/i.test(m.title))providerNames.reverse();
   const teams=names.map((name,i)=>{const ref=refsFor(m,link).find(t=>sameClub(t.name,providerNames[i])),found=state.clubStandings.filter(r=>ref&&now()>=r.at&&now()-r.at<6*3600000&&r.url===ref.url&&(!ref.gender||r.gender===ref.gender)).sort((a,b)=>b.at-a.at);if(!found.length)return null;const r=found[0];return {...r.team,name,league:r.league,season:r.season,source:r.source,url:r.url,at:r.at};});
   return teams.some(Boolean)?{at:Math.min(...teams.filter(Boolean).map(t=>t.at)),league:'League standings',source:'Sofascore',teams}:null;
  }
  function validateRanks(m,ranks){
   if(!ranks?.teams?.some(t=>globalThis.MatchdaySofaStandings?.teamUrl(t?.url)))return ranks;
   const link=state.links.find(r=>r.id===m.id&&matches(m,r)),names=m.title.split(/\s+(?:at|vs\.?|@)\s+/i),providerNames=link?[link.identity.home,link.identity.away]:[...names];if(/\s(?:at|@)\s/i.test(m.title))providerNames.reverse();
   const teams=ranks.teams.map((t,i)=>{if(!globalThis.MatchdaySofaStandings?.teamUrl(t?.url))return t;const ref=refsFor(m,link).find(r=>sameClub(r.name,providerNames[i]));return ref&&ref.url===t.url&&(!ref.gender||state.clubStandings.some(r=>r.url===ref.url&&r.gender===ref.gender))?t:null;});
   return teams.some(Boolean)?{...ranks,teams}:null;
  }
  const refsFor=(m,link=state.links.find(r=>r.id===m.id&&matches(m,r)))=>{const refs=[...(link?.teamPages||[]),...(state.clubRefs.find(r=>r.id===m.id&&r.start===Date.parse(m.start_date)&&now()-r.at<24*3600000)?.refs||[])];return refs.filter((r,i)=>!refs.slice(0,i).some(t=>sameClub(t.name,r.name))).slice(0,2);};
  async function rememberClubs(m,refs){await ready;const names=m.title.split(/\s+(?:vs\.?|at|@)\s+/i);if(!Array.isArray(refs)||refs.length>2||refs.some(t=>!globalThis.MatchdaySofaStandings?.teamUrl(t.url)||!names.some(n=>sameClub(n,t.name))))return false;const old=state.clubRefs.find(r=>r.id===m.id&&r.start===Date.parse(m.start_date)&&now()-r.at<24*3600000);if(old&&JSON.stringify(old.refs.map(t=>({name:t.name,url:t.url})))===JSON.stringify(refs.map(t=>({name:t.name,url:t.url}))))return true;state.clubRefs=state.clubRefs.filter(r=>r.id!==m.id);state.clubRefs.push({id:m.id,start:Date.parse(m.start_date),at:now(),refs:refs.map(t=>({name:t.name,url:t.url,gender:/women|ladies|liga f/i.test(m.title+' '+(m.details?.league||''))?'Female':'Male'}))});state.clubRefs=state.clubRefs.slice(-80);await save();return true;}
  function needsClubDiscovery(m){const attempt=state.lookups.find(r=>r.id===m.id),link=state.links.find(r=>r.id===m.id&&matches(m,r));return refsFor(m,link).length<2&&Boolean((attempt?.searchAt&&now()-attempt.searchAt>=120000)||(link&&now()-link.at>=120000));}
  async function receiveClub(raw,sender,nonce){await ready;if(!own(sender,nonce)||!await permit(sender,nonce)||state.worker.kind!=='team')return false;const value=globalThis.MatchdaySofaStandings?.cleanTeam(raw,sender.url,now()),target=state.worker.target;if(!value||value.at<state.worker.at||value.url!==target.url||target.gender&&value.gender!==target.gender||!sameClub(value.name,target.name))return false;const work=queue.then(async()=>{const old=state.clubStandings.find(r=>r.url===value.url);if(old&&JSON.stringify({...old,at:0})===JSON.stringify({...value,at:0})&&now()-old.at<3600000)return true;state.clubStandings=state.clubStandings.filter(r=>r.url!==value.url&&now()-r.at<6*3600000);state.clubStandings.push(value);state.clubStandings=state.clubStandings.slice(-120);await save();await publish();return true;});queue=work.catch(()=>{});return work;}
  async function receiveStandings(raw,sender){await ready;if(sender.id!==runtime.id||sender.frameId!==0||!Number.isInteger(sender.tab?.id))return false;const value=globalThis.MatchdaySofaStandings?.clean(raw,sender.url,now());if(!value)return false;const work=queue.then(async()=>{const old=state.standings.find(r=>r.url===value.url&&r.identity.start===value.identity.start);if(old&&JSON.stringify({...old,at:0})===JSON.stringify({...value,at:0})&&now()-old.at<3600000)return true;state.standings=state.standings.filter(r=>r.url!==value.url&&now()-r.at<6*3600000);state.standings.push(value);state.standings=state.standings.slice(-80);await save();await publish();return true;});queue=work.catch(()=>{});return work;}
  async function receive(raw,sender,nonce){await ready;if(sender.id!==runtime.id||sender.frameId!==0||!Number.isInteger(sender.tab?.id))return false;const value=clean(raw,sender.url,now());if(!value)return false;const confirmed=value.live&&await permit(sender,nonce);
   const work=queue.then(async()=>{let row=state.entries.find(r=>r.url.split('#')[0]===value.url.split('#')[0]&&r.identity.start===value.identity.start);if(!row){row={...value};state.entries.push(row);}let changed=value.url.includes('#id:')&&row.url!==value.url;if(value.url.includes('#id:'))row.url=value.url;if(value.live&&(!row.scoreAt||JSON.stringify(value.identity)!==JSON.stringify(row.scoreIdentity)||row.scorePhase!==value.phase||row.scorePeriod!==value.period)){row.scoreAt=value.at;row.scoreCheckedAt=value.at;row.scoreIdentity={...value.identity,score:[...value.identity.score]};row.clock=value.clock;row.scorePhase=value.phase;row.phase=value.phase;row.scorePeriod=value.period;changed=true;}
    if(confirmed&&own(sender,nonce)&&state.worker.kind==='match'&&value.at>=state.worker.at&&url(state.worker.url)===value.url&&matches(state.worker.target,value)&&row.proofNonce!==nonce){row.scoreCheckedAt=value.at;row.proofNonce=nonce;changed=true;}for(const k of ['stats','players','lineups'])if(value[k]&&(!row[k+'At']||JSON.stringify(value[k])!==JSON.stringify(row[k])||JSON.stringify(value.identity.score)!==JSON.stringify(row[k+'Identity']?.score))){row[k]=value[k];row[k+'At']=value.at;row[k+'Identity']={...value.identity,score:[...value.identity.score]};changed=true;}
    row.identity=value.identity;row.at=value.at;state.entries=state.entries.filter(r=>now()-r.at<12*3600000).slice(-60);if(changed){await save();await publish();}return true;});queue=work.catch(()=>{});return work;
  }
  async function lookup(data,sender,nonce){await ready;if(!await permit(sender,nonce))return false;const w=state.worker;
   if(['directory','search','club-fixtures'].includes(w.kind)){
    if(!(w.kind==='club-fixtures'?globalThis.MatchdaySofaStandings?.teamUrl(sender.url)===w.url:directoryUrl(sender.url))||!data||!Number.isFinite(data.at)||data.at<w.at||data.at>now()||!Array.isArray(data.rows)||data.rows.length>600)return false;
    const rows=data.rows.filter(r=>url(r?.url)===r.url&&/#id:\d+$/.test(r.url)&&['home','away'].every(k=>typeof r[k]==='string'&&r[k].length>0&&r[k].length<=120)&&club(r.home)!==club(r.away));
    if(data.view&&['expanded','collapsed'].every(k=>Number.isInteger(data.view[k])&&data.view[k]>=0&&data.view[k]<=400))state.directoryView={at:data.at,expanded:data.view.expanded,collapsed:data.view.collapsed,live:data.view.live===true};
    if(['search','club-fixtures'].includes(w.kind)&&w.target){const names=w.target.title.split(/\s+(?:vs\.?|at|@)\s+/i);if(rows.some(r=>!sameClub(names[0],r.home)||!sameClub(names[1],r.away)))return false;const attempt=state.lookups.find(r=>r.id===w.target.id);if(attempt&&rows.length===1){attempt.next=now();attempt.teamPages=[];}else if(attempt&&w.kind==='search'&&Array.isArray(data.teamPages)){attempt.teamPages=data.teamPages.filter(t=>globalThis.MatchdaySofaStandings?.teamUrl(t?.url)===t.url&&typeof t.name==='string'&&t.name.length<=120&&names.some(n=>sameClub(n,t.name))).slice(0,2).map(t=>({name:t.name,url:t.url}));attempt.teamTried=[];}}
    if(rows.length){state.directory=[...new Map([...state.directory.filter(r=>Number.isFinite(r.at)&&now()-r.at<=300000),...rows.map(r=>({url:r.url,home:r.home,away:r.away,at:data.at}))].map(r=>[r.url,r])).values()].slice(-600);state.directoryAt=data.at;}await save();return true;
   }
   if(url(sender.url)!==url(w.url)||url(data?.url)!==url(w.url)||!validLink({...data,at:now()})||!w.target||!matches(w.target,data))return false;
   state.links=state.links.filter(r=>r.id!==w.target.id||r.identity.start!==Date.parse(w.target.start_date));state.links.push({id:w.target.id,url:url(data.url),identity:{home:data.identity.home,away:data.identity.away,start:data.identity.start,...(typeof data.identity.competition==='string'?{competition:data.identity.competition}:{})},at:now(),teamPages:(data.teamPages||[]).filter(t=>globalThis.MatchdaySofaStandings?.teamUrl(t.url)&&[data.identity.home,data.identity.away].some(n=>sameClub(n,t.name))).slice(0,2)});state.links=state.links.slice(-200);await save();return true;
  }
  const eligible=e=>{const g=e.game,start=Date.parse(e.milestone.start_date);if(g.sport==='soccer'&&g.future&&g.needsStandings&&!g.paused&&start>now()&&start-now()<=24*3600000)return true;return g.sport==='soccer'&&(!g.future||g.awaitingStart)&&!g.extended&&!g.scoreConflict&&start<=now()&&start>=now()-6*3600000&&(g.awaitingStart||(g.live&&!g.paused&&!g.delayed)||(g.delayed&&(!g.paused||g.pauseLabel==='DATA DELAYED')));};
  const pageUrl=u=>url(u)||globalThis.MatchdaySofaStandings?.teamUrl(u);
  function job(w){return {type:'matchday:sofa-probe',nonce:w.nonce,kind:w.kind||'match',target:w.target};}
  async function readerReady(sender){await ready;const w=state.worker;if(!w||now()-w.at>30000||!await permit(sender,w.nonce)||!(['directory','search'].includes(w.kind)?directoryUrl(sender.url):pageUrl(sender.url)===pageUrl(w.url)))return null;return job(w);}
  async function dispatch(){const w=state.worker;if(!w||now()-w.at>30000)return false;try{const t=await tabs.get(w.id);if(t.active||!(['directory','search'].includes(w.kind)?directoryUrl(t.url):pageUrl(t.url)===pageUrl(w.url)))return false;await tabs.sendMessage(w.id,job(w));return true;}catch{return false;}}
  async function progress(sender,nonce,stage){await ready;if(!own(sender,nonce)||!['started','permitted','search-open','search-input','search-results','metadata','identity-rejected','Standings','Statistics','Lineups','Player stats','done','ReferenceError','TypeError','Error'].includes(stage))return false;state.progress={at:now(),kind:state.worker.kind,title:state.worker.target?.title||'',stage};await save();return true;}
  async function inspect(){await ready;return {progress:state.progress||null,candidates:lastCandidates,directory:{rows:state.directory.length,...(state.directoryView||{}),at:state.directoryAt||0},worker:state.worker?{kind:state.worker.kind,at:state.worker.at,title:state.worker.target?.title||'',url:state.worker.url}:null,links:state.links.map(r=>({title:r.identity.home+' vs '+r.identity.away,url:r.url,start:r.identity.start})),clubs:state.clubStandings.map(r=>({name:r.name,rank:r.team.rank,league:r.league,at:r.at,url:r.url})),matches:state.entries.map(r=>({title:r.identity.home+' vs '+r.identity.away,url:r.url,at:r.at,statsAt:r.statsAt||0,playersAt:r.playersAt||0,lineupsAt:r.lineupsAt||0,stats:r.stats||null,players:r.players?{home:r.players.home?.length||0,away:r.players.away?.length||0}:null,lineups:r.lineups?{home:r.lineups.home?.starters?.length||0,away:r.lineups.away?.starters?.length||0}:null})),standings:state.standings.map(r=>({title:r.identity.home+' vs '+r.identity.away,at:r.at,teams:r.teams.map(t=>({name:t.name,rank:t.rank}))})),attempts:state.lookups.map(r=>({at:r.at,next:r.next,searchAt:r.searchAt||0}))};}
  async function tick(active,{hidden=[],priority=[]}={}){await ready;lastCandidates=active.filter(e=>e.game.sport==='soccer').slice(0,100).map(e=>({title:e.milestone.title,start:e.milestone.start_date,live:e.game.live===true,future:e.game.future===true,paused:e.game.paused===true,delayed:e.game.delayed===true,extended:e.game.extended===true,scoreConflict:e.game.scoreConflict===true,eligible:eligible(e),next:state.lookups.find(r=>r.id===e.milestone.id)?.next||0}));if(!tabs?.create)return;if(state.worker){if(now()-state.worker.at>30000)await closeOwned();else try{const t=await tabs.get(state.worker.id);if(!t.active&&(['directory','search'].includes(state.worker.kind)?directoryUrl(t.url):pageUrl(t.url)===pageUrl(state.worker.url)))await tabs.sendMessage(t.id,{type:'matchday:sofa-probe',nonce:state.worker.nonce,kind:state.worker.kind||'match',target:state.worker.target});else if(t.active){state.worker=null;await save();}}catch{}return;}
   if(hidden.includes('soccer')||!active.some(eligible)){await tabs.release?.();return;}
   if(tabs.reconcile){const keep=active.filter(eligible).flatMap(e=>[...state.links.filter(r=>r.id===e.milestone.id&&matches(e.milestone,r)),...state.entries.filter(r=>matches(e.milestone,r))].map(r=>r.url));await tabs.reconcile(keep);}
   if(now()-(state.lastRun||0)<15000)return;
   const attemptAt=e=>state.entries.find(r=>matches(e.milestone,r))?.attempt||state.links.find(r=>r.id===e.milestone.id&&matches(e.milestone,r))?.attempt||state.lookups.find(r=>r.id===e.milestone.id&&r.start===Date.parse(e.milestone.start_date))?.at||0;
   // Cold/new fixtures get a turn even with several entered matches. Priority
   // breaks ties within an attempt window rather than starving older work.
   const continuation=e=>{const attempt=state.lookups.find(r=>r.id===e.milestone.id&&r.start===Date.parse(e.milestone.start_date));return attempt&&attempt.next<=now()&&now()-(state.directoryAt||0)<=300000&&state.directory.filter(r=>now()-r.at<=300000&&matches(e.milestone,{provisional:true,identity:{home:r.home,away:r.away,start:Date.parse(e.milestone.start_date)}})).length===1?0:1;};
   const soon=e=>Math.max(0,Math.floor((Date.parse(e.milestone.start_date)-now())/(2*3600000)));
   const known=e=>state.entries.some(r=>matches(e.milestone,r))||state.links.some(r=>r.id===e.milestone.id&&matches(e.milestone,r)),pregameTurn=now()-(state.lastUpcomingRun||0)>=120000;
   const lane=e=>e.game.future?(continuation(e)===0||pregameTurn?1:3):(known(e)?2:0);
   const candidates=active.filter(eligible).sort((a,b)=>lane(a)-lane(b)||continuation(a)-continuation(b)||(a.game.future&&b.game.future?soon(a)-soon(b):0)||Math.floor(attemptAt(a)/120000)-Math.floor(attemptAt(b)/120000)||Number(priority.includes(b.game.id))-Number(priority.includes(a.game.id))||attemptAt(a)-attemptAt(b));
   let task,dirty=false;const needsDirectory=now()-(state.directoryAt||0)>300000&&(typeof tabs.reconcile==='function'||candidates.some(e=>!state.entries.some(r=>matches(e.milestone,r))&&!state.links.some(r=>r.id===e.milestone.id&&matches(e.milestone,r))&&!state.lookups.some(r=>r.id===e.milestone.id&&r.start===Date.parse(e.milestone.start_date)&&r.next>now())));
   if(needsDirectory&&now()>=(state.directoryNext||0)){task={kind:'directory',url:'https://www.sofascore.com/football'};state.directoryNext=now()+300000;}
   if(!task&&now()-(state.lastClubRun||0)>=30000){for(const e of [...candidates].sort((a,b)=>Number(priority.includes(b.game.id))-Number(priority.includes(a.game.id))||Number(a.game.future)-Number(b.game.future))){const m=e.milestone,full=state.standings.some(r=>matches(m,r)),link=state.links.find(r=>r.id===m.id&&matches(m,r));if(full)continue;const ref=refsFor(m,link).find(t=>globalThis.MatchdaySofaStandings?.teamUrl(t.url)&&!state.clubStandings.some(r=>r.url===t.url&&now()-r.at<6*3600000&&(!t.gender||r.gender===t.gender))&&!state.clubLookups.some(r=>r.url===t.url&&r.next>now()));if(!ref)continue;task={kind:'team',url:ref.url,target:{name:ref.name,url:ref.url,...(ref.gender?{gender:ref.gender}:{})}};state.clubLookups=state.clubLookups.filter(r=>r.url!==ref.url);state.clubLookups.push({url:ref.url,next:now()+1800000});state.lastClubRun=now();break;}}
   for(const e of task?[]:candidates){const m=e.milestone,start=Date.parse(m.start_date),row=state.entries.find(r=>matches(m,r)),link=state.links.find(r=>r.id===m.id&&matches(m,r)),attempt=state.lookups.find(r=>r.id===m.id&&r.start===start),query=searchTitle(m.title);
    if(row||link){if(now()-(row?.attempt||link?.attempt||0)<(e.game.future?1800000:120000)||link?.teamPages?.length===2&&row?.statsAt&&row?.playersAt&&now()-row.statsAt<90000&&now()-row.playersAt<90000)continue;task={kind:'match',url:link?.url||row.url,target:{id:m.id,title:m.title,start_date:m.start_date,details:{league:m.details?.league||''}}};if(row)row.attempt=now();if(link)link.attempt=now();break;}
    const team=Array.isArray(attempt?.teamPages)&&attempt.teamPages.find(t=>globalThis.MatchdaySofaStandings?.teamUrl(t?.url)===t.url&&typeof t.name==='string'&&m.title.split(/\s+(?:vs\.?|at|@)\s+/i).some(n=>sameClub(n,t.name))&&!(Array.isArray(attempt.teamTried)?attempt.teamTried:[]).includes(t.url));
    if(team){attempt.teamTried=[...(Array.isArray(attempt.teamTried)?attempt.teamTried:[]),team.url].slice(-2);attempt.at=now();task={kind:'club-fixtures',url:team.url,target:{id:m.id,title:m.title,start_date:m.start_date,details:{league:m.details?.league||''},club:team}};break;}
    if(attempt&&attempt.next>now()&&Number.isFinite(attempt.searchAt)&&(attempt.query||m.title)===query)continue;
    const directoryFresh=now()-(state.directoryAt||0)<=300000;
    const rows=attempt&&attempt.next>now()?[]:state.directory.filter(r=>directoryFresh&&now()-r.at<=300000&&matches(m,{provisional:true,identity:{home:r.home,away:r.away,start}}));
    state.lookups=state.lookups.filter(r=>r.id!==m.id||r.start!==start);state.lookups.push({id:m.id,start,at:now(),next:Math.max(attempt?.next||0,now()+600000),query,...(Number.isFinite(attempt?.searchAt)?{searchAt:attempt.searchAt}:{})});dirty=true;state.lookups=state.lookups.slice(-200);
    if(rows.length===1){task={kind:'match',url:rows[0].url,target:{id:m.id,title:m.title,start_date:m.start_date,details:{league:m.details?.league||''}}};break;}
    state.lookups.at(-1).searchAt=now();task={kind:'search',url:'https://www.sofascore.com/football',target:{id:m.id,title:m.title,start_date:m.start_date,details:{league:m.details?.league||''}}};break;
   }
   if(!task){if(dirty)await save();return;}state.lastRun=now();if(task.target&&Date.parse(task.target.start_date)>now())state.lastUpcomingRun=now();await save();let tab;
   try{const href=['directory','search','team','club-fixtures'].includes(task.kind)?task.url:task.url+(task.url.includes('#')?',tab:statistics':'#tab:statistics');tab=await tabs.create({url:href,active:false});state.worker={...task,id:tab.id,transport:tab.collectorWindow?'window':'tab',at:now(),nonce:String(now())+'-'+tab.id};await save();await dispatch();}catch{if(tab&&!tab.active)try{await tabs.remove(tab.id);}catch{}state.worker=null;}
  }
  function run(active,options){if(flight)return flight;flight=tick(active,options).catch(()=>{}).finally(()=>flight=undefined);return flight;}
  // Explicit setup/diagnostic read of the retained hub. This shares the same
  // worker/nonce ownership, never resets automatic retry or quota deadlines,
  // and does not navigate or fetch a different match.
  async function refreshDirectory(){await ready;if(flight||state.worker||!tabs?.create)return false;
   flight=(async()=>{const tab=await tabs.create({url:'https://www.sofascore.com/football',active:false});state.worker={kind:'directory',url:'https://www.sofascore.com/football',id:tab.id,transport:tab.collectorWindow?'window':'tab',at:now(),nonce:String(now())+'-'+tab.id};await save();try{await tabs.sendMessage(tab.id,{type:'matchday:sofa-probe',nonce:state.worker.nonce,kind:'directory'});}catch{}return true;})().finally(()=>{flight=undefined;});return flight;
  }
  async function done(sender,nonce){await ready;if(!own(sender,nonce)||!(['directory','search'].includes(state.worker.kind)?directoryUrl(sender.url):pageUrl(sender.url)===pageUrl(state.worker.url)))return false;await closeOwned();return true;}
  return {ready,receive,receiveStandings,receiveClub,validateRanks,rememberClubs,needsClubDiscovery,ranksForGame,forGame,scoreForGame,permit,readerReady,progress,inspect,known:m=>state.links.some(r=>r.id===m.id&&matches(m,r))||state.entries.some(r=>matches(m,r)),tick:run,lookup,done,refreshDirectory};
 }
 globalThis.MatchdaySofascore=Object.freeze({KEY,TTL,url,directoryUrl,directory,searchResults,searchTeams,teamFixtures,sameClub,searchTitle,searchQueries,describe,pane,collect,clean,matches,create});
})();
