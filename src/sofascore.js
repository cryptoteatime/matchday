(() => {
 'use strict';
 const KEY='matchdaySofaPages',TTL=360000;
 const key=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,''),club=s=>({universitariodedeportes:'universitario'}[key(s)]||globalThis.MatchdayContext?.identity(s)||key(s));
 function url(value){try{const u=new URL(value),event=/(?:^#|,)id:(\d{1,12})(?:,|$)/.exec(u.hash);return u.origin==='https://www.sofascore.com'&&!u.search&&!u.username&&!u.password&&/^\/football\/match\/[a-z0-9-]+\/[a-zA-Z0-9]+\/?$/.test(u.pathname)&&(!u.hash||/^#(?:id:\d{1,12}(?:,tab:(?:statistics|lineups))?|tab:(?:statistics|lineups))$/.test(u.hash))?u.origin+u.pathname.replace(/\/$/,'')+(event?'#id:'+event[1]:''):null;}catch{return null;}}
 function directoryUrl(value){try{const u=new URL(value),date=/^\/football\/(\d{4}-\d{2}-\d{2})$/.exec(u.pathname);return u.origin==='https://www.sofascore.com'&&!u.search&&!u.hash&&!u.username&&!u.password&&(['/','/football','/football/'].includes(u.pathname)||Boolean(date&&new Date(date[1]).toISOString().slice(0,10)===date[1]));}catch{return false;}}
 function describe(doc,href){
  const page=url(href);if(!page)return null;
  for(const script of doc.querySelectorAll('script[type="application/ld+json"]')){if(script.textContent.length>100000)continue;try{const e=JSON.parse(script.textContent);if(e['@type']==='SportsEvent'&&e.sport==='Football'&&['home','away'].every(s=>typeof e[s+'Team']?.name==='string'&&e[s+'Team'].name.length>0&&e[s+'Team'].name.length<=120)&&/(?:Z|[+-]\d{2}:\d{2})$/.test(e.startDate||'')&&Number.isFinite(Date.parse(e.startDate)))return {url:page,identity:{home:e.homeTeam.name,away:e.awayTeam.name,start:Date.parse(e.startDate),...(typeof e.description==='string'?{competition:e.description.slice(0,240)}:{})}};}catch{}}
  return null;
 }
 function directory(doc,href,at=Date.now()){
  if(!directoryUrl(href))return null;const rows=new Map();
  for(const a of doc.querySelectorAll('main a[data-id][href*="/football/match/"]')){let link;try{link=url(new URL(a.getAttribute('href'),href).href);}catch{}const id=/#id:(\d+)$/.exec(link||'')?.[1],label=a.querySelector('button[aria-label^="Favourite "]')?.getAttribute('aria-label'),names=label?.slice(10).split(' - ');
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
 const number=v=>/^(?:\d+)(?:\.\d+)?%?$/.test(String(v).trim())?Number(String(v).trim().replace('%','')):null;
 function collect(doc,href,at=Date.now()){
  const page=url(href);if(!page)return null;
  let event;for(const script of doc.querySelectorAll('script[type="application/ld+json"]')){if(script.textContent.length>100000)continue;try{const d=JSON.parse(script.textContent);if(d['@type']==='SportsEvent'&&d.sport==='Football'&&d.homeTeam?.name&&d.awayTeam?.name)event=d;}catch{}}
  if(!event||!/(?:Z|[+-]\d{2}:\d{2})$/.test(event.startDate||''))return null;
  const links=Array.from(doc.querySelectorAll('a[href]')),teamLink=t=>{try{const path=new URL(t.url).pathname;return links.find(a=>new URL(a.getAttribute('href'),page).pathname===path);}catch{return null;}},home=teamLink(event.homeTeam),away=teamLink(event.awayTeam),header=home?.parentElement;
  if(!header||!away||!header.contains(away))return null;
  const scores=[...new Set(Array.from(header.querySelectorAll('span'),n=>n.textContent.trim()).filter(s=>/^\d{1,2}\s*-\s*\d{1,2}$/.test(s)))],clocks=[...new Set(Array.from(header.querySelectorAll('div,span'),n=>n.textContent.trim()).filter(s=>/^\d{1,3}:\d{2}$/.test(s)))];
  const liveLabels=Array.from(header.querySelectorAll('[class~="c_status.live"]'),n=>n.textContent.trim()),halftime=liveLabels.includes('Halftime');
  if(scores.length!==1||(halftime?clocks.length!==0:clocks.length!==1))return null;
  const identity={home:event.homeTeam.name,away:event.awayTeam.name,start:Date.parse(event.startDate),score:scores[0].split('-').map(s=>Number(s.trim())),minute:halftime?45:Number(clocks[0].split(':')[0]),...(typeof event.description==='string'?{competition:event.description.slice(0,240)}:{})},result={schema:1,url:page,at,identity};
  const allPane=pane(doc,'ALL'),metrics={'Ball possession':'possession','Total shots':'shots','Shots on target':'onTarget','Expected goals':'xg'};
  if(allPane&&!allPane.hidden&&!allPane.closest('[aria-hidden="true"]')&&Array.from(pane(doc,'statistics')?.querySelectorAll('[role="tab"][aria-selected="true"]')||[]).some(n=>n.textContent.trim()==='All')){
   const stats={home:{},away:{}};
   for(const label of allPane.querySelectorAll('span')){const metric=metrics[label.textContent.trim()];if(!metric)continue;for(let p=label,n=0;p&&n<7;p=p.parentElement,n++){
    const children=Array.from(p.children);if(children.length!==3||!children[1].contains(label))continue;
    const h=number(children[0].textContent),a=number(children[2].textContent);if(h===null||a===null)continue;stats.home[metric]=h;stats.away[metric]=a;break;
   }}if(Object.keys(stats.home).length)result.stats=stats;
  }
  if(halftime){result.live=true;result.phase='halftime';}else if(liveLabels.includes(clocks[0])){result.live=true;result.clock=clocks[0];}
  const period=Array.from(doc.querySelectorAll('main [class~="c_status.live"]'),n=>/^(1st|2nd) half \d+ - \d+$/.exec(n.textContent.trim())).filter(Boolean);if(period.length===1)result.period=period[0][1]==='1st'?1:2;
  const xi=lineups(doc);if(xi)result.lineups=xi;
  for(const table of doc.querySelectorAll('table')){
   const headings=Array.from(table.querySelectorAll('thead th'),n=>n.textContent.trim()),goals=headings.indexOf('Goals'),minutes=headings.indexOf('Minutes played');if(goals<0||minutes<0)continue;
   const players={home:[],away:[]};
   for(const row of Array.from(table.querySelectorAll('tbody tr')).slice(0,60)){
    const cells=Array.from(row.querySelectorAll('td')),link=row.querySelector('a[href^="/football/player/"]'),team=cells[0]?.querySelector('img[alt]')?.getAttribute('alt'),side=club(team)===club(identity.home)?'home':club(team)===club(identity.away)?'away':null;
    if(!side||!link)continue;const id=/\/(\d+)\/?$/.exec(link.getAttribute('href'))?.[1],name=link.textContent.trim(),rating=/Rating\s+(\d(?:\.\d+)?)/.exec(cells.at(-1)?.textContent||'')?.[1],min=/^(\d{1,3})['′]$/.exec(cells[minutes]?.textContent.trim()||'')?.[1];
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
  return [0,1].every(n=>{const a=names[homeFirst?n:1-n],b=i[n?'away':'home'];return club(a)===club(b)||name(a)===name(b);});
 }
 function create({storage,tabs,runtime,publish=()=>{},now=Date.now}){
  let state={entries:[],links:[],directory:[],lookups:[],worker:null},queue=Promise.resolve(),flight;
  const validLink=r=>r&&url(r.url)&&['home','away'].every(s=>typeof r.identity?.[s]==='string'&&r.identity[s].length>0&&r.identity[s].length<=120)&&Number.isFinite(r.identity.start)&&Number.isFinite(r.at)&&r.at<=now()&&now()-r.at<36*3600000;
  const ready=storage.get(KEY).then(async v=>{const s=v[KEY];if(s?.schema===1){state.entries=(s.entries||[]).filter(r=>clean(r,r.url,now(),true)).slice(0,60);state.links=(s.links||[]).filter(validLink).slice(-200);state.directory=(s.directory||[]).filter(r=>url(r.url)&&typeof r.home==='string'&&typeof r.away==='string').slice(0,600);state.lookups=(s.lookups||[]).filter(r=>typeof r.id==='string'&&Number.isFinite(r.start)&&Number.isFinite(r.next)&&r.next<now()+3600000).slice(-200);state.worker=s.worker||null;for(const k of ['lastRun','directoryAt','directoryNext'])state[k]=Number.isFinite(s[k])?s[k]:0;if(s.directoryView&&Number.isFinite(s.directoryView.at)&&['expanded','collapsed'].every(k=>Number.isInteger(s.directoryView[k])&&s.directoryView[k]>=0&&s.directoryView[k]<=400))state.directoryView={at:s.directoryView.at,expanded:s.directoryView.expanded,collapsed:s.directoryView.collapsed,live:s.directoryView.live===true};if(state.worker&&tabs?.retireLegacy&&state.worker.transport!=='window'){await tabs.retireLegacy(state.worker);state.worker=null;await save();}}}).catch(()=>{}),save=()=>storage.set({[KEY]:{schema:1,...state}});
  async function closeOwned(){const w=state.worker;if(!w)return;try{const t=await tabs.get(w.id);if(!t.active&&(w.kind==='directory'?directoryUrl(t.url):url(t.url)===url(w.url)))await tabs.remove(w.id);}catch{}state.worker=null;await save();}
  const own=(sender,nonce)=>sender.id===runtime.id&&sender.frameId===0&&sender.tab?.id===state.worker?.id&&nonce===state.worker?.nonce;
  async function permit(sender,nonce){await ready;if(!own(sender,nonce))return false;const w=state.worker;try{const t=await tabs.get(w.id);return !t.active&&(w.kind==='directory'?directoryUrl(t.url):url(t.url)===url(w.url));}catch{return false;}}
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

  async function receive(raw,sender,nonce){await ready;if(sender.id!==runtime.id||sender.frameId!==0||!Number.isInteger(sender.tab?.id))return false;const value=clean(raw,sender.url,now());if(!value)return false;const confirmed=value.live&&await permit(sender,nonce);
   const work=queue.then(async()=>{let row=state.entries.find(r=>r.url.split('#')[0]===value.url.split('#')[0]&&r.identity.start===value.identity.start);if(!row){row={...value};state.entries.push(row);}let changed=value.url.includes('#id:')&&row.url!==value.url;if(value.url.includes('#id:'))row.url=value.url;if(value.live&&(!row.scoreAt||JSON.stringify(value.identity)!==JSON.stringify(row.scoreIdentity)||row.scorePhase!==value.phase||row.scorePeriod!==value.period)){row.scoreAt=value.at;row.scoreCheckedAt=value.at;row.scoreIdentity={...value.identity,score:[...value.identity.score]};row.clock=value.clock;row.scorePhase=value.phase;row.phase=value.phase;row.scorePeriod=value.period;changed=true;}
    if(confirmed&&own(sender,nonce)&&state.worker.kind==='match'&&value.at>=state.worker.at&&url(state.worker.url)===value.url&&matches(state.worker.target,value)&&row.proofNonce!==nonce){row.scoreCheckedAt=value.at;row.proofNonce=nonce;changed=true;}for(const k of ['stats','players','lineups'])if(value[k]&&(!row[k+'At']||JSON.stringify(value[k])!==JSON.stringify(row[k])||JSON.stringify(value.identity.score)!==JSON.stringify(row[k+'Identity']?.score))){row[k]=value[k];row[k+'At']=value.at;row[k+'Identity']={...value.identity,score:[...value.identity.score]};changed=true;}
    row.identity=value.identity;row.at=value.at;state.entries=state.entries.filter(r=>now()-r.at<12*3600000).slice(-60);if(changed){await save();await publish();}return true;});queue=work.catch(()=>{});return work;
  }
  async function lookup(data,sender,nonce){await ready;if(!await permit(sender,nonce))return false;const w=state.worker;
   if(w.kind==='directory'){
    if(!directoryUrl(sender.url)||!data||!Number.isFinite(data.at)||data.at<w.at||data.at>now()||!Array.isArray(data.rows)||data.rows.length>600)return false;
    const rows=data.rows.filter(r=>url(r?.url)===r.url&&/#id:\d+$/.test(r.url)&&['home','away'].every(k=>typeof r[k]==='string'&&r[k].length>0&&r[k].length<=120)&&club(r.home)!==club(r.away));
    if(data.view&&['expanded','collapsed'].every(k=>Number.isInteger(data.view[k])&&data.view[k]>=0&&data.view[k]<=400))state.directoryView={at:data.at,expanded:data.view.expanded,collapsed:data.view.collapsed,live:data.view.live===true};
    if(rows.length){state.directory=[...new Map([...state.directory.filter(r=>Number.isFinite(r.at)&&now()-r.at<=300000),...rows.map(r=>({url:r.url,home:r.home,away:r.away,at:data.at}))].map(r=>[r.url,r])).values()].slice(-600);state.directoryAt=data.at;}await save();return true;
   }
   if(url(sender.url)!==url(w.url)||url(data?.url)!==url(w.url)||!validLink({...data,at:now()})||!w.target||!matches(w.target,data))return false;
   state.links=state.links.filter(r=>r.id!==w.target.id||r.identity.start!==Date.parse(w.target.start_date));state.links.push({id:w.target.id,url:url(data.url),identity:{home:data.identity.home,away:data.identity.away,start:data.identity.start,...(typeof data.identity.competition==='string'?{competition:data.identity.competition}:{})},at:now()});state.links=state.links.slice(-200);await save();return true;
  }
  const eligible=e=>{const g=e.game,start=Date.parse(e.milestone.start_date);return g.sport==='soccer'&&(!g.future||g.awaitingStart)&&!g.extended&&!g.scoreConflict&&start<=now()&&start>=now()-6*3600000&&(g.awaitingStart||(g.live&&!g.paused&&!g.delayed)||(g.delayed&&(!g.paused||g.pauseLabel==='DATA DELAYED')));};
  async function tick(active,{hidden=[],priority=[]}={}){await ready;if(!tabs?.create)return;if(state.worker){if(now()-state.worker.at>30000)await closeOwned();else try{const t=await tabs.get(state.worker.id);if(!t.active&&(state.worker.kind==='directory'?directoryUrl(t.url):url(t.url)===url(state.worker.url)))await tabs.sendMessage(t.id,{type:'matchday:sofa-probe',nonce:state.worker.nonce,kind:state.worker.kind||'match'});else if(t.active){state.worker=null;await save();}}catch{}return;}
   if(hidden.includes('soccer')||!active.some(eligible)){await tabs.release?.();return;}
   if(tabs.reconcile){const keep=active.filter(eligible).flatMap(e=>[...state.links.filter(r=>r.id===e.milestone.id&&matches(e.milestone,r)),...state.entries.filter(r=>matches(e.milestone,r))].map(r=>r.url));await tabs.reconcile(keep);}
   if(now()-(state.lastRun||0)<60000)return;
   const attemptAt=e=>state.entries.find(r=>matches(e.milestone,r))?.attempt||state.links.find(r=>r.id===e.milestone.id&&matches(e.milestone,r))?.attempt||state.lookups.find(r=>r.id===e.milestone.id&&r.start===Date.parse(e.milestone.start_date))?.at||0;
   // Cold/new fixtures get a turn even with several entered matches. Priority
   // breaks ties within an attempt window rather than starving older work.
   const candidates=active.filter(eligible).sort((a,b)=>Math.floor(attemptAt(a)/120000)-Math.floor(attemptAt(b)/120000)||Number(priority.includes(b.game.id))-Number(priority.includes(a.game.id))||attemptAt(a)-attemptAt(b));
   let task,dirty=false;const needsDirectory=now()-(state.directoryAt||0)>300000&&(typeof tabs.reconcile==='function'||candidates.some(e=>!state.entries.some(r=>matches(e.milestone,r))&&!state.links.some(r=>r.id===e.milestone.id&&matches(e.milestone,r))&&!state.lookups.some(r=>r.id===e.milestone.id&&r.start===Date.parse(e.milestone.start_date)&&r.next>now())));
   if(needsDirectory&&now()>=(state.directoryNext||0)){task={kind:'directory',url:'https://www.sofascore.com/football'};state.directoryNext=now()+300000;}
   for(const e of task?[]:candidates){const m=e.milestone,start=Date.parse(m.start_date),row=state.entries.find(r=>matches(m,r)),link=state.links.find(r=>r.id===m.id&&matches(m,r)),attempt=state.lookups.find(r=>r.id===m.id&&r.start===start);
    if(row||link){if(now()-(row?.attempt||link?.attempt||0)<120000||row?.statsAt&&row?.playersAt&&now()-row.statsAt<90000&&now()-row.playersAt<90000)continue;task={kind:'match',url:link?.url||row.url,target:{id:m.id,title:m.title,start_date:m.start_date,details:{league:m.details?.league||''}}};if(row)row.attempt=now();if(link)link.attempt=now();break;}
    if(attempt&&attempt.next>now())continue;
    if(now()-(state.directoryAt||0)>300000){continue;}
    const rows=state.directory.filter(r=>now()-r.at<=300000&&matches(m,{provisional:true,identity:{home:r.home,away:r.away,start}}));
    state.lookups=state.lookups.filter(r=>r.id!==m.id||r.start!==start);state.lookups.push({id:m.id,start,at:now(),next:now()+600000});dirty=true;state.lookups=state.lookups.slice(-200);
    if(rows.length===1){task={kind:'match',url:rows[0].url,target:{id:m.id,title:m.title,start_date:m.start_date,details:{league:m.details?.league||''}}};break;}
   }
   if(!task){if(dirty)await save();return;}state.lastRun=now();await save();let tab;
   try{const href=task.kind==='directory'?task.url:task.url+(task.url.includes('#')?',tab:statistics':'#tab:statistics');tab=await tabs.create({url:href,active:false});state.worker={...task,id:tab.id,transport:tab.collectorWindow?'window':'tab',at:now(),nonce:String(now())+'-'+tab.id};await save();}catch{if(tab&&!tab.active)try{await tabs.remove(tab.id);}catch{}state.worker=null;}
  }
  function run(active,options){if(flight)return flight;flight=tick(active,options).catch(()=>{}).finally(()=>flight=undefined);return flight;}
  // Explicit setup/diagnostic read of the retained hub. This shares the same
  // worker/nonce ownership, never resets automatic retry or quota deadlines,
  // and does not navigate or fetch a different match.
  async function refreshDirectory(){await ready;if(flight||state.worker||!tabs?.create)return false;
   flight=(async()=>{const tab=await tabs.create({url:'https://www.sofascore.com/football',active:false});state.worker={kind:'directory',url:'https://www.sofascore.com/football',id:tab.id,transport:tab.collectorWindow?'window':'tab',at:now(),nonce:String(now())+'-'+tab.id};await save();try{await tabs.sendMessage(tab.id,{type:'matchday:sofa-probe',nonce:state.worker.nonce,kind:'directory'});}catch{}return true;})().finally(()=>{flight=undefined;});return flight;
  }
  async function done(sender,nonce){await ready;if(!own(sender,nonce)||!(state.worker.kind==='directory'?directoryUrl(sender.url):url(sender.url)===url(state.worker.url)))return false;await closeOwned();return true;}
  return {ready,receive,forGame,scoreForGame,permit,tick:run,lookup,done,refreshDirectory};
 }
 globalThis.MatchdaySofascore=Object.freeze({KEY,TTL,url,directoryUrl,directory,describe,pane,collect,clean,matches,create});
})();
