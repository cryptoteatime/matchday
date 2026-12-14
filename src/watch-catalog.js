(() => {
  'use strict';
  const SOURCES=[
    {id:'soda',host:'fantasticsoda.com',label:'Fantastic Soda'},
    {id:'daddy',host:'thedaddy.li',label:'DaddyLive'},
    {id:'streamic',host:'streamic.st',label:'Streamic'},
    {id:'sportsbite',host:'sportsbite.org',label:'SportsBite'},
    {id:'scorezone',host:'scorezonetv.live',label:'ScoreZone'},
    {id:'corner',host:'strmcrnr.st',label:'StreamCorner'},
    {id:'sportontv',host:'sportontv.stream',label:'SportOnTV'},
    {id:'streameast',host:'streameastol.cx',label:'StreamEast'}
  ];
  const key=s=>String(s||'').replace(/[øłßæœ]/gi,c=>({ø:'o',ł:'l',ß:'ss',æ:'ae',œ:'oe'}[c.toLowerCase()])).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const split=value=>{const s=String(value||'').trim(),versus=/\s+(?:vs\.?|v\.?|at|@)\s+/i;return s.split(versus.test(s)?versus:/[–—]/.test(s)?/\s*[–—]\s*/:/\s+-\s+/);};
  const decode=s=>String(s||'').replace(/&#(x[0-9a-f]+|\d+);|&(amp|nbsp|quot|apos|ndash|mdash);/gi,(_,n,e)=>n?String.fromCodePoint(Math.min(0x10ffff,n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n))):({amp:'&',nbsp:' ',quot:'"',apos:"'",ndash:'–',mdash:'—'}[e.toLowerCase()]));
  const text=s=>decode(String(s||'').replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
  const source=value=>SOURCES.find(s=>s.id===value||s.host===value||'https://'+s.host===value);
  function safeURL(value,provider){
    const p=source(provider);if(!p||typeof value!=='string'||value.length>1200)return null;
    let u;try{u=new URL(value,'https://'+p.host);}catch{return null;}
    if(u.origin!=='https://'+p.host||u.username||u.password||/\.(?:m3u8|mpd|mp4|ts)(?:$|[?#])/i.test(u.href)||/\/(?:api|embed|selfhost|stream|player)(?:\/|\.)/i.test(u.pathname))return null;
    if([...u.searchParams.keys()].some(k=>!/^(?:id|h|a|start|sport|lg|t|matchday)$/i.test(k)))return null;
    if(p.id==='soda'&&!/^#\/fizz\/(?:match\/[a-z0-9_-]{1,200})$/i.test(u.hash))return null;
    if(p.id==='daddy'&&!(u.pathname==='/watch.php'&&/^\d{1,6}$/.test(u.searchParams.get('id')||'')&&[...u.searchParams].length===1))return null;
    if(p.id==='streamic'&&!(u.pathname==='/'&&/^#[a-z0-9_-]{1,100}$/i.test(u.hash)&&!u.search))return null;
    if(p.id==='sportsbite'&&!/^\/watch\/[a-z0-9_-]{1,200}\/?$/i.test(u.pathname))return null;
    if(p.id==='scorezone'&&!(u.pathname==='/match.html'&&/^\d{1,15}$/.test(u.searchParams.get('id')||'')))return null;
    if(p.id==='streameast'&&(!/^\/watch\/[a-z0-9-]{1,180}-\d{4}-\d{2}-\d{2}\/?$/.test(u.pathname)||u.search||u.hash))return null;
    if(p.id==='corner'||p.id==='sportontv'){if(u.pathname==='/'&&!u.hash||/token|signature|auth|key=/i.test(u.href))return null;}
    return u.href;
  }
  const sport=value=>({nba:'basketball',basketball:'basketball',koszykowka:'basketball',soccer:'soccer',football:'soccer',pilkanozna:'soccer',pilkanoznawazne:'soccer',hockey:'hockey',icehockey:'hockey',hokej:'hockey',tennis:'tennis',tenis:'tennis',nfl:'nfl',americanfootball:'american',american:'american',ncaaf:'ncaaf',ncaafootball:'ncaaf'}[key(value)]||null);
  function entry(raw,provider,at=Date.now()){
    const p=source(provider),names=Array.isArray(raw?.teams)?raw.teams:split(raw?.title),s=sport(raw?.sport),start=raw?.start;
    const url=p&&safeURL(raw?.url,p.id);
    if(s==='basketball'&&(!globalThis.MatchdayTimStreams||!Array.isArray(names)||names.some(n=>!MatchdayTimStreams.nbaTeamKey(n))))return null;
    if(!url||!s||!Array.isArray(names)||names.length!==2||names.some(n=>typeof n!=='string'||!n.trim()||n.length>120)||new Set(names.map(key)).size!==2||!Number.isFinite(start)||Math.abs(start-at)>7*86400000)return null;
    return {provider:p.id,label:p.label,url,teams:names.map(n=>n.trim()),sport:s,start,league:typeof raw.league==='string'?raw.league.slice(0,100):'',seenAt:at};
  }
  function teamKey(n,g){
    if(g.sport==='soccer'&&typeof MatchdayLiveTV!=='undefined')return MatchdayLiveTV.teamKey(n,g);
    if(['nfl','hockey','basketball'].includes(g.sport)&&typeof MatchdayTimStreams!=='undefined')return MatchdayTimStreams.teamKey(n,g.sport,g.league);
    return key(n);
  }
  function matches(g,e,now=Date.now()){
    const names=split(g.title),start=Date.parse(g.start);
    if(!e||!['soccer','nfl','ncaaf','hockey','tennis','basketball'].includes(g.sport)||!(e.sport===g.sport||e.sport==='american'&&['nfl','ncaaf'].includes(g.sport))||names.length!==2||!Number.isFinite(start)||Math.abs(start-e.start)>30*60000||now-e.seenAt>6*3600000||e.seenAt>now+5000)return false;
    if(e.league&&g.league&&typeof MatchdayLiveTV!=='undefined'&&MatchdayLiveTV.leagueKey(e.league)!==MatchdayLiveTV.leagueKey(g.league))return false;
    const female=s=>/women|\(w\)|liga\s*f|femenin/i.test(s||'');
    if(g.sport==='soccer'&&female([g.league,g.title].join(' '))!==female([e.league,...e.teams].join(' ')))return false;
    const wanted=names.map(n=>teamKey(n,g));return new Set(wanted).size===2&&wanted.every(n=>e.teams.some(t=>teamKey(t,g)===n));
  }
  function findAll(g,entries,now=Date.now()) {
    const result=[];
    for(const p of SOURCES){const found=[...new Map(entries.filter(e=>e.provider===p.id&&matches(g,e,now)).map(e=>[[e.start,...e.teams.map(n=>teamKey(n,g)).sort()].join('|'),e])).values()];if(found.length===1)result.push({...found[0],start:g.start});}
    return result;
  }
  const find=(g,entries,now=Date.now())=>findAll(g,entries,now)[0]||null;
  function streamic(raw,now=Date.now()){
    if(!Array.isArray(raw)||raw.length>3000)throw Error('Streamic catalogue unavailable');
    return raw.map(e=>entry({title:typeof e.title==='string'?e.title:e.title?.pl?e.title.pl.home+' vs '+e.title.pl.away:'',sport:e.category,start:typeof e.startTime==='number'?e.startTime*1000:null,url:'https://streamic.st/#'+e.id},'streamic',now)).filter(Boolean);
  }
  function daddy(html,now=Date.now()){
    if(typeof html!=='string'||html.length>3000000||!html.includes('Schedule Time UK GMT'))throw Error('DaddyLive catalogue unavailable');
    const tokens=[...html.matchAll(/<div\b[^>]*class=["'](?:schedule__dayTitle|card__meta|schedule__event)["'][^>]*>/g)],out=[];let day,category='';
    for(let i=0;i<tokens.length;i++){
      const token=tokens[i],chunk=html.slice(token.index+token[0].length,tokens[i+1]?.index??html.length);
      if(token[0].includes('schedule__dayTitle')){day=text(chunk.split('</div>')[0]);category='';continue;}
      if(token[0].includes('card__meta')){category=text(chunk.split('</div>')[0]);continue;}
      const d=/\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})\b/i.exec(day||''),time=/data-time=["'](\d{2}):(\d{2})["']/.exec(chunk);
      const title=text(/class=["']schedule__eventTitle["'][^>]*>([\s\S]*?)<\/span>/.exec(chunk)?.[1]);
      const kind=/\bnba\b/i.test(category)?'basketball':/ncaaf|college.*football|football.*ncaa/i.test(category)?'ncaaf':/\bnfl\b/i.test(category)?'nfl':/hockey/i.test(category)?'hockey':/tennis/i.test(category)?'tennis':/soccer|premiership|championship|league (?:one|two)/i.test(category)?'soccer':null;
      if(!d||!time||!kind)continue;
      if(+time[1]>23||+time[2]>59)continue;
      const month=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(d[2].toLowerCase()),start=Date.UTC(+d[3],month,+d[1],+time[1],+time[2]);
      if(new Date(start).getUTCDate()!==+d[1]||new Date(start).getUTCMonth()!==month)continue;
      const titlePair=title.replace(/^[^:]{0,70}:\s*/,''),channel=/href=["'](?:https:\/\/thedaddy\.li)?(\/watch\.php\?id=\d{1,6})["']/.exec(chunk)?.[1];
      const e=entry({title:titlePair,sport:kind,start,url:channel},'daddy',now);if(e)out.push(e);
    }
    return out;
  }
  function streameast(html,now=Date.now()){
    if(typeof html!=='string'||html.length>3000000||!html.includes('data-c=')||!html.includes('data-t='))throw Error('StreamEast catalogue unavailable');
    const out=[],kinds={nba:'basketball',nfl:'nfl',nhl:'hockey',ncaa:'ncaaf',soccer:'soccer',tennis:'tennis'};
    for(const [,attrs,body] of [...html.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/gi)].slice(0,3000)){
      const kind=kinds[/\bdata-c=["']([a-z]+)["']/i.exec(attrs)?.[1]],stamp=/\bdata-t=["'](\d{10})["']/.exec(attrs)?.[1],iso=/<time\b[^>]*datetime=["']([^"']+)["']/i.exec(body)?.[1];
      const start=Date.parse(iso),title=text(/<span\b[^>]*class=["'][^"']*\bname\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i.exec(body)?.[1]),url=/<a\b[^>]*href=["']([^"']+)["']/i.exec(body)?.[1];
      if(!kind||!stamp||!/(?:Z|[+-]\d{2}:\d{2})$/i.test(iso||'')||!Number.isFinite(start)||start!==Number(stamp)*1000)continue;
      const label=text(/<span\b[^>]*class=["'][^"']*\btag\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i.exec(body)?.[1]),league=({UCL:'Champions League',UEL:'Europa League',NCAA:'NCAA Football'})[label]||label;
      const e=entry({title,sport:kind,league,start,url},'streameast',now);if(e)out.push(e);
    }
    return out;
  }
  function intent(g){return 'https://fantasticsoda.com/?matchday='+encodeURIComponent(JSON.stringify({title:g.title,sport:g.sport,league:g.league,start:g.start}))+'#/fizz/all';}
  function readIntent(url){try{const u=new URL(url);if(u.origin!=='https://fantasticsoda.com'||u.search.length>1200)return null;const g=JSON.parse(u.searchParams.get('matchday'));if(!g||typeof g.title!=='string'||g.title.length>250||split(g.title).length!==2||!['soccer','nfl','ncaaf','hockey','tennis','basketball'].includes(g.sport)||!Number.isFinite(Date.parse(g.start)))return null;return g;}catch{return null;}}
  function create({fetch:request,storage,now=()=>Date.now()}){
    let saved={feeds:{},learned:[]},flight,writes=Promise.resolve();const ready=storage.get('matchdayWatchCatalog').then(v=>{if(v.matchdayWatchCatalog?.version===1)saved=v.matchdayWatchCatalog;}).catch(()=>{});
    const persist=()=>{writes=writes.catch(()=>{}).then(()=>storage.set({matchdayWatchCatalog:{...saved,version:1}})).catch(()=>{});return writes;};
    async function remember(provider,raw){await ready;const p=source(provider);if(!p||!Array.isArray(raw)||raw.length>350)return false;
      const parsed=raw.map(e=>entry(e,p.id,now())).filter(Boolean);if(!parsed.length)return false;
      saved.learned=[...new Map([...saved.learned.filter(e=>now()-e.seenAt<6*3600000),...parsed].map(e=>[e.url,e])).values()].slice(0,1000);await persist();return true;
    }
    async function enrich(active){await ready;for(const {game:g} of active){delete g.extraBroadcast;delete g.extraBroadcasts;}
      const eligible=active.filter(({game:g})=>['soccer','nfl','ncaaf','hockey','tennis','basketball'].includes(g.sport)&&Date.parse(g.start)>now()-6*3600000&&Date.parse(g.start)<now()+36*3600000);
      if(!eligible.length)return;
      const feeds=[{id:'daddy',url:'https://thedaddy.li/',parse:daddy},{id:'streamic',url:'https://streamic.st/api/getEvents.php',parse:body=>streamic(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(body.trim()),c=>c.charCodeAt(0)))),now())},{id:'streameast',url:'https://streameastol.cx/',parse:streameast}];
      if(!flight)flight=Promise.all(feeds.map(async f=>{
        const old=saved.feeds[f.id];if(old&&now()-old.at<(old.failed?30:5)*60000||now()<(old?.blockedUntil||0))return;
        try{const r=await request(f.url,{credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});if(!r.ok){const error=Error('Catalogue unavailable');if(r.status===429){const retry=r.headers?.get('Retry-After'),seconds=Number(retry);error.blockedUntil=now()+Math.max(30*60000,retry&&Number.isFinite(seconds)?seconds*1000:Date.parse(retry)-now()||0);}throw error;}
          const body=await r.text();if(body.length>3000000)throw Error('Catalogue too large');saved.feeds[f.id]={at:now(),entries:f.parse(body,now())};
        }catch(error){saved.feeds[f.id]={at:now(),entries:[],failed:true,blockedUntil:error.blockedUntil||0};}
      })).then(persist).finally(()=>{flight=null;});await flight;
      const entries=[...saved.learned.filter(e=>now()-e.seenAt<6*3600000),...Object.values(saved.feeds).flatMap(f=>now()-f.at<10*60000&&!f.failed?f.entries||[]:[])];
      for(const {game:g} of eligible){const matches=findAll(g,entries,now());if(matches.length){g.extraBroadcasts=matches;g.extraBroadcast=matches[0];}}
    }
    return {remember,enrich};
  }
  globalThis.MatchdayWatchCatalog=Object.freeze({SOURCES,source,safeURL,entry,matches,find,findAll,streamic,daddy,streameast,intent,readIntent,create});
})();
