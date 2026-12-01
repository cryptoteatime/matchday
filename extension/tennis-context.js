(() => {
  'use strict';
  const ROOT='https://www.tennisexplorer.com',DAY=86400000;
  const decode=s=>String(s||'').replace(/&#(x[0-9a-f]+|\d+);/gi,(_,v)=>{const n=v[0].toLowerCase()==='x'?parseInt(v.slice(1),16):Number(v);return n<=0x10ffff?String.fromCodePoint(n):'';}).replace(/&(amp|nbsp|quot|apos|ndash|mdash);/g,(_,v)=>({amp:'&',nbsp:' ',quot:'"',apos:"'",ndash:'–',mdash:'—'}[v]));
  const text=s=>decode(String(s||'').replace(/<sup\b[^>]*>[\s\S]*?<\/sup>/gi,'').replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
  const key=s=>text(s).replace(/\s*\(\d{4}\)\s*$/,'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const surname=s=>key(text(s).replace(/(?:\s+[A-Z]\.)+$/,''));
  const words=s=>text(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/[\s-]+/).filter(Boolean);
  const nameMatches=(wanted,shown)=>{
    if(key(wanted)===surname(shown)||words(wanted).sort().join('')===words(shown).sort().join(''))return true;
    const abbr=/^(.+?)\s+((?:[A-Z]\.\s*)+)$/.exec(text(shown));if(!abbr)return false;
    const w=words(wanted),family=words(abbr[1]),same=arr=>arr.join(' ')===family.join(' ');
    const given=same(w.slice(-family.length))?w.slice(0,-family.length):same(w.slice(0,family.length))?w.slice(family.length):[];
    return given.length>0&&given.map(n=>n[0]).join('').startsWith(key(abbr[2]));
  };
  const profileMatches=(wanted,full)=>{full=text(full).replace(/\s*\(\d{4}\)\s*$/,'');const words=full.split(/\s+/);return nameMatches(wanted,full)||words.some((_,i)=>key(words.slice(0,i+1).join(' '))===key(wanted));};
  const safePlayer=p=>/^\/player\/[a-z0-9-]+\/?$/.test(p||'')?p.replace(/\/?$/,'/'):null;
  function withMarketPlayers(m,event){
    const main=m.details?.main_game_event_ticker;
    if(m.type!=='tennis_tournament_singles'||!['men','women'].includes(m.details?.gender)||!main||event?.event_ticker!==main||event.markets?.length!==2)return m;
    const full=event.markets.map(p=>p.event_ticker===main&&p.ticker?.startsWith(main+'-')&&typeof p.yes_sub_title==='string'?p.yes_sub_title.trim():null),short=String(m.title||'').split(/\s+vs\.?\s+/i);
    if(short.length!==2||full.some(n=>!n||words(n).length<2||n.length>150)||new Set(full.map(key)).size!==2)return m;
    const matches=(wanted,name)=>{const w=words(wanted).join(' '),n=words(name).join(' ');return w===n||words(wanted).sort().join(' ')===words(name).sort().join(' ')||n.startsWith(w+' ')||n.endsWith(' '+w);};
    const ordered=short.map(n=>full.filter(p=>matches(n,p)));if(ordered.some(p=>p.length!==1)||ordered[0][0]===ordered[1][0])return m;
    return {...m,verifiedPlayerNames:ordered.map(p=>p[0])};
  }
  function playerSearch(html,name,gender){
    const data=JSON.parse(bounded(html));if(data.nodata===true)return [];
    if(!Array.isArray(data.links))throw Error('Player directory unavailable');
    const names=words(name).sort().join(' '),found=new Map();
    for(const row of data.links){
      const path=typeof row.url==='string'&&/^[a-z0-9-]{1,100}$/.test(row.url)?safePlayer('/player/'+row.url+'/'):null,shown=text(row.name).replace(/\s*\([A-Z]{2,3}\)\s*$/,'').replace(/\s*\(\d{4}\)\s*$/,'').replace(/,/g,' ');
      if(row.type==='p'&&row.sex===(gender==='men'?'man':'woman')&&path&&words(shown).sort().join(' ')===names)found.set(path,{path,name:shown.replace(/\s+/g,' ').trim()});
    }
    return [...found.values()];
  }
  function bounded(html){if(typeof html!=='string'||html.length>3000000)throw Error('Tennis history feed unavailable');return html;}
  function index(html){
    bounded(html);const entries=new Map();
    for(const [,id,label] of html.matchAll(/<a\b[^>]*href="\/match-detail\/\?id=(\d{1,12})"[^>]*>([^<]+)<\/a>/g)){
      const names=text(label).split(/\s+-\s+/);if(names.length===2&&!names.some(n=>n.includes('/')))entries.set(id,{id,names});
    }
    for(const [,id,first,next,second] of html.matchAll(/<tr\b[^>]*id="([rs]\d+)"[^>]*>([\s\S]*?)<\/tr>\s*<tr\b[^>]*id="([rs]\d+b)"[^>]*>([\s\S]*?)<\/tr>/g)){
      if(next!==id+'b')continue;
      const names=[first,second].map(row=>text(/<td\b[^>]*class="t-name"[^>]*>[\s\S]*?<a\b[^>]*href="\/player\/[a-z0-9-]+\/?"[^>]*>([\s\S]*?)<\/a>/.exec(row)?.[1]));
      const match=/href="\/match-detail\/\?id=(\d{1,12})"/.exec(first)?.[1];if(match&&names.every(Boolean)&&!names.some(n=>n.includes('/')))entries.set(match,{id:match,names});
    }
    return [...entries.values()];
  }
  function matchPage(html,m,now=Date.now()){
    bounded(html);const players=[...html.matchAll(/<th\b[^>]*class="plName"[^>]*>[\s\S]*?<a\b[^>]*href="(\/player\/[a-z0-9-]+\/?)"[^>]*>([^<]+)<\/a>[\s\S]*?<\/th>/g)].map(([,path,name])=>({path:safePlayer(path),name:text(name)}));
    const head=/<h1\b[^>]*>[\s\S]*?<\/h1>\s*<div\b[^>]*>([\s\S]*?)<iframe/i.exec(html)?.[1]||'';
    const tour=/<a\b[^>]*href="([^"?]+\/\d{4}\/(atp-men|wta-women)\/)"[^>]*>([\s\S]*?)<\/a>/.exec(head),date=/\b(\d{2})\.(\d{2})\.(\d{4})\b/.exec(text(head));
    let stamp=date?Date.UTC(+date[3],+date[2]-1,+date[1]):NaN;
    const relative=/^(Today|Yesterday|Tomorrow)\b/i.exec(text(head));
    if(!date&&relative){
      // Resolve relative dates only from a fresh, explicitly dated GMT-offset
      // header. Never treat an undated page as today's match by assumption.
      const header=/(\d{1,2})\.(\d{1,2})\.\s*\d{1,2}:\d{2},\s*<span\b[^>]*class="timezone"[^>]*>GMT([+-]\d{1,2})/i.exec(html),offset=header?Number(header[3]):NaN,local=new Date(now+offset*3600000);
      if(header&&Math.abs(offset)<=14&&local.getUTCDate()===Number(header[1])&&local.getUTCMonth()+1===Number(header[2]))stamp=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+({today:0,yesterday:-1,tomorrow:1}[relative[1].toLowerCase()]));
    }
    const start=Date.parse(m.start_date),gender=m.details?.gender;
    if(players.length!==2||players.some(p=>!p.path)||players[0].path===players[1].path||!tour||!Number.isFinite(stamp)||Math.abs(stamp-start)>2*DAY||!['men','women'].includes(gender)||tour[2]!== (gender==='men'?'atp-men':'wta-women'))throw Error('Tennis match identity could not be verified');
    const names=String(m.title||'').split(/\s+(?:vs\.?|at|@)\s+/i);
    // Full profile names are surname-first. Validate each against its displayed match abbreviation.
    const ordered=names.map(n=>players.filter(p=>profileMatches(n,p.name)));
    if(names.length!==2||ordered.some(p=>p.length!==1)||ordered[0][0].path===ordered[1][0].path)throw Error('Tennis player identity is ambiguous');
    const canon=v=>text(v).toLowerCase().replace(/\b(?:atp|wta|itf)\b/g,'').split(/\W+/).filter(Boolean).sort().join('');
    if(!/^ITF$/i.test(m.details?.tour||'')&&canon(m.details?.tournament_name)!==canon(tour[3]))throw Error('Tennis tournament coverage does not match');
    return {players:ordered.map(p=>p[0]),tournament:text(tour[3]),surface:/,\s*(hard|clay|grass|indoors)\b/i.exec(text(head))?.[1]||null};
  }
  const container=(html,id)=>new RegExp('<(?:div|table)\\b[^>]*id="'+id+'"[^>]*>([\\s\\S]*?)<\\/(?:div|table)>').exec(html)?.[1]||'';
  function profile(html,path,year,gender){
    bounded(html);const header=/<table\b[^>]*class="plDetail"[^>]*>([\s\S]*?)<\/table>/.exec(html)?.[1]||'',name=text(/<h3[^>]*>([\s\S]*?)<\/h3>/.exec(header)?.[1]);
    if(!name||!(gender==='men'?/Sex:\s*man\b/:/Sex:\s*woman\b/).test(text(header)))throw Error('Tennis player profile unavailable');
    const rank=Number(/Current\/Highest rank - singles:\s*(\d+)/.exec(text(header))?.[1])||null;
    const rows=[],body=container(html,'matches-'+year+'-1-data');
    if(!body)throw Error('Tennis season history unavailable');
    let tournament='';for(const [,row] of body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)){
      if(/class="head flags"/.test('<tr '+row)||/colspan="3"/.test(row)){tournament=text(/<a\b[^>]*>([\s\S]*?)<\/a>/.exec(row)?.[1]);continue;}
      const day=/<td\b[^>]*class="first time"[^>]*>(\d{1,2})\.(\d{1,2})\./.exec(row);
      const namesCell=/<td\b[^>]*class="t-name"[^>]*>([\s\S]*?)<\/td>/.exec(row)?.[1]||'';
      const names=[...namesCell.matchAll(/<a\b[^>]*href="(\/player\/[a-z0-9-]+\/?)"[^>]*>([\s\S]*?)<\/a>/g)].map(([,p,n])=>({path:safePlayer(p),name:text(n)}));
      const score=/<a\b[^>]*href="\/match-detail\/\?id=(\d+)"[^>]*>([\s\S]*?)<\/a>/.exec(row);
      if(!day||names.length!==2||!score||names.filter(n=>n.path===path).length!==1)continue;
      const date=`${year}-${day[2].padStart(2,'0')}-${day[1].padStart(2,'0')}`,stamp=Date.parse(date);
      if(!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==date)continue;
      const own=names.findIndex(n=>n.path===path),raw=text(score[2]),interrupt=/ret\.?|w\s*\/\s*o|walkover|cancel|abandon|def\./i.test(raw);
      // TennisExplorer lists the winner first; a normal completed score must agree.
      const sets=[...raw.matchAll(/\b(\d{1,2})-(\d{1,2})\b/g)].map(([,a,b])=>[+a,+b]);
      const w=sets.filter(([a,b])=>a>b).length,l=sets.filter(([a,b])=>b>a).length;
      if(interrupt||!sets.length||w<2||w<=l||sets.some(([a,b])=>a===b))continue;
      const surface=/title="(hard|clay|grass|indoors)"/i.exec(row)?.[1]?.toLowerCase()||null;
      rows.push({key:score[1],date,opponent:names[1-own].name,opponentPath:names[1-own].path,result:own===0?'W':'L',score:sets.map(([a,b])=>own===0?`${a}–${b}`:`${b}–${a}`).join(' '),surface,tournament});
    }
    const interruptions=[];for(const [,row] of container(html,'playerInjuries').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)){
      const cells=[...row.matchAll(/<td\b(?:[^>"']|"[^"]*"|'[^']*')*>([\s\S]*?)<\/td>/g)].map(([,v])=>text(v));if(cells.length!==3)continue;
      const d=/^(\d{2})\.(\d{2})\.(\d{4})/.exec(cells[0]);if(!d)continue;
      interruptions.push({date:`${d[3]}-${d[2]}-${d[1]}`,period:cells[0],tournament:cells[1],reason:cells[2]});
    }
    return {name,rank,rows,interruptions};
  }
  async function compare(m,{resource,now}){
    if(m.type!=='tennis_tournament_singles')throw Error('Doubles player comparisons are not available yet');
    const names=String(m.title||'').split(/\s+(?:vs\.?|at|@)\s+/i),start=Date.parse(m.start_date),year=new Date(start).getUTCFullYear();
    if(names.length!==2||!Number.isFinite(start)||new Set(names.map(key)).size!==2)throw Error('Tennis matchup unavailable');
    const get=(id,path,parse,ttl)=>resource('tennis-explorer',id,ROOT+path,{parse,ttl,maxStale:DAY});
    const board=await get('index','/matches/',index,10*60000),pick=rows=>rows.filter(e=>names.every(n=>e.names.some(p=>nameMatches(n,p))));let candidates=pick(board.data);
    if(!candidates.length){
      // A game may still be live after the source's daily schedule rolls over.
      // Reuse date-scoped caches; never rely exclusively on the current index.
      for(const delta of [0,1]){
        const day=new Date(start+delta*DAY),date=day.toISOString().slice(0,10),query=new URLSearchParams({type:'all',year:String(day.getUTCFullYear()),month:String(day.getUTCMonth()+1),day:String(day.getUTCDate())});
        const r=await get('index-'+date,'/matches/?'+query,index,10*60000);candidates=pick(r.data);if(candidates.length)break;
      }
    }
    if(candidates.length>3)throw Error('Tennis match history could not be matched safely');
    const verified=[];
    for(const e of candidates){try{const r=await get('match-'+e.id+'-'+key([m.id,m.start_date,m.title,m.details?.tournament_name,m.details?.gender].join(' ')),'/match-detail/?id='+e.id,h=>matchPage(h,m,now()),3600000);verified.push(r);}catch{}}
    let match=verified[0],profileOnly=false;
    if(!verified.length&&Array.isArray(m.verifiedPlayerNames)&&m.verifiedPlayerNames.length===2){
      const players=[];
      for(const name of m.verifiedPlayerNames){
        const q=new URLSearchParams({s:name,t:'p',all:'1'}),r=await get('search-'+m.details.gender+'-'+key(name),'/res/ajax/search.php?'+q,h=>playerSearch(h,name,m.details.gender),6*3600000);
        if(r.data.length!==1)throw Error('Tennis player identity is ambiguous');players.push(r.data[0]);
      }
      if(players[0].path===players[1].path)throw Error('Tennis player identity is ambiguous');
      const surface=/^(hard|clay|grass|indoors)$/i.test(m.details?.surface||'')?m.details.surface.toLowerCase():null;match={data:{players,surface}};profileOnly=true;
    }else if(verified.length!==1)throw Error(candidates.length?'Tennis match history could not be matched safely':'Player history unavailable for this match');
    const loaded=await Promise.allSettled(match.data.players.map(p=>get('player-'+p.path+'-'+year,p.path+'?annual='+year,h=>profile(h,p.path,year,m.details.gender),6*3600000)));
    const profiles=loaded.map((r,i)=>r.status==='fulfilled'&&key(r.value.data.name)===key(match.data.players[i].name)?r.value:null);if(profiles.every(r=>!r))throw Error('Player profiles unavailable');
    const cutoff=new Date(Math.min(start,now())).toISOString().slice(0,10);
    const teams=profiles.map((r,i)=>{
      if(!r)return {name:match.data.players[i].name,scope:'History unavailable',recent:[],interruptions:[],played:null};
      const rows=[...new Map(r.data.rows.filter(g=>g.date<cutoff).map(g=>[g.key,g])).values()].sort((a,b)=>b.date.localeCompare(a.date)),wins=rows.filter(g=>g.result==='W').length;
      const surface=match.data.surface,surfaceRows=rows.filter(g=>g.surface===surface),sw=surfaceRows.filter(g=>g.result==='W').length;
      return {name:r.data.name,rank:r.data.rank,scope:year+' singles · completed results',played:rows.length,record:rows.length?`${wins}–${rows.length-wins}`:null,recordLabel:'W–L',recent:rows.slice(0,5),through:rows[0]?.date||null,surface,surfaceRecord:surfaceRows.length?`${sw}–${surfaceRows.length-sw}`:null,interruptions:r.data.interruptions.filter(g=>g.date<cutoff).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3)};
    });
    // Accept a meeting only when both independently fetched player logs agree
    // on its event id, date and opposite outcomes. Names alone are insufficient.
    const meetings=profiles.every(Boolean)?profiles[0].data.rows.filter(g=>g.date<cutoff&&g.opponentPath===match.data.players[1].path).filter(g=>profiles[1].data.rows.some(other=>other.key===g.key&&other.date===g.date&&other.opponentPath===match.data.players[0].path&&other.result!==g.result)):[];
    const unique=[...new Map(meetings.map(g=>[g.key,g])).values()].sort((a,b)=>b.date.localeCompare(a.date));
    const headToHead={played:unique.length,wins:[unique.filter(g=>g.result==='W').length,unique.filter(g=>g.result==='L').length],through:unique[0]?.date||null,scope:year+' verified completed meetings'};
    return {kind:'tennis',teams,headToHead:profiles.every(Boolean)?headToHead:null,notice:(profileOnly?'Players matched by full Kalshi winner-market names; fixture details could not be matched in the history schedule. ':'')+'Results through the previous day; retirements and walkovers excluded from W–L. Rankings are the provider’s current snapshot.',injuryNotice:'Reported interruptions are historical retirements/walkovers, not proof of a current injury. No verified live medical report.',partial:profiles.some(r=>!r),sources:profiles.filter(Boolean).map(r=>({name:'TennisExplorer player history',url:r.url,fetchedAt:r.at,stale:Boolean(r.stale),cached:Boolean(r.cached)}))};
  }
  globalThis.MatchdayTennisContext={index,matchPage,profile,compare,withMarketPlayers,playerSearch};
})();
