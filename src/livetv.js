(() => {
  'use strict';
  const ORIGIN='https://livetv.sx';
  const descriptors={
    'Champions League':'Football. Champions League','UEFA Champions League':'Football. Champions League','Europa League':'Football. Europa League','Conference League':'Football. Europa Conference League',
    'AFC Champions League':'Football. AFC Champions League Elite','AFC Champions League Elite':'Football. AFC Champions League Elite','AFC Champions League Two':'Football. AFC Champions League Two',
    'Brasileiro Serie A':'Football. Brazil. Serie A',EPL:'Football. England. Premier League','English Premier League':'Football. England. Premier League','La Liga':'Football. Spain. Primera Division','Spanish Liga F':'Football. Spain. Women. Primera Division','Serie A':'Football. Italy. Serie A',Bundesliga:'Football. Germany. Bundesliga','German Bundesliga':'Football. Germany. Bundesliga','Ligue 1':'Football. France. Ligue 1',MLS:'Football. USA. MLS',
    'EFL Championship':'Football. England. Championship',Championship:'Football. England. Championship','EFL League One':'Football. England. League One','EFL League Two':'Football. England. League Two','English National League':'Football. England. National League','Scottish Premiership':'Football. Scotland. Premiership','Serie B':'Football. Italy. Serie B','Serie C':'Football. Italy. Serie C','Egyptian Premier League':'Football. Egypt. Premier League','South African Premiership':'Football. South Africa. PSL','Colombian Liga DIMAYOR':'Football. Colombia. Primera A','Indian Super League':'Football. India. Super League','Japan J1 League':'Football. Japan. J League','Japan J2 League':'Football. Japan. J2 League','Chinese Super League':'Football. China. Super League','China Super League':'Football. China. Super League','Slovakian Cup':'Football. Slovakia. Cup','Slovenian Cup':'Football. Slovenia. Cup','Serbian SuperLiga':'Football. Serbia. Superliga','Ukrainian Premier League':'Football. Ukraine. Premier League','USL Super League Women':'Football. USA. Women. USL',
    'La Liga 2':'Football. Spain. Segunda Division','Ligue 2':'Football. France. Ligue 2',Eredivisie:'Football. Netherlands. Eredivisie','Primeira Liga':'Football. Portugal. Primeira Liga','Greece Super League':'Football. Greece. Super League',
    NBA:'Basketball. NBA',NHL:'Ice Hockey. NHL',NFL:'American Football. NFL','NCAA Football':'American Football. NCAA'
  };
  const decode=s=>String(s||'').replace(/&(?:amp|nbsp|ndash|mdash|quot|apos);|&#(?:x[0-9a-f]+|\d+);/gi,m=>{const simple={'&amp;':'&','&nbsp;':' ','&ndash;':'–','&mdash;':'—','&quot;':'"','&apos;':"'"};if(simple[m.toLowerCase()])return simple[m.toLowerCase()];const n=m[2].toLowerCase()==='x'?parseInt(m.slice(3,-1),16):Number(m.slice(2,-1));return n<=0x10ffff?String.fromCodePoint(n):'';});
  const key=s=>decode(s).replace(/[øłßæœðþ]/gi,c=>({ø:'o',ł:'l',ß:'ss',æ:'ae',œ:'oe',ð:'d',þ:'th'}[c.toLowerCase()])).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const female=s=>/\bwomen\b|\(w\)|liga\s*f\b|femenin/i.test(s||'');
  const brazil={interrs:'internacional',internacionalrs:'internacional',scinternacionalrs:'internacional',sportclubinternacional:'internacional',vitoriaba:'vitoria',ecvitoriaba:'vitoria',ecvitoria:'vitoria',vitoriasalvador:'vitoria',botafogorj:'botafogo',saopaolo:'saopaulo'};
  const afc={alquadisiya:'alqadsiah',alqadisiyah:'alqadsiah',newcastlejets:'newcastle',kashiwareysol:'kashiwa',tractortabriz:'tractor',alquwaaljawiya:'airforce'};
  const scopedAliases={
    'Football. South Africa. PSL':{goldenarrows:'arrows',polokwanecity:'polokwane'},
    'Football. Italy. Serie B':{juvestabia:'stabia',suedtirol:'sudtirol',sudtirolbolzano:'sudtirol',lrvicenza:'vicenza',vicenzavirtus:'vicenza',virtusentella:'entella'},
    'Football. Egypt. Premier League':{elqanah:'alqanah',elmasry:'almasry'},
    'Football. Champions League':{borussiadortmund:'dortmund',feyenoordrotterdam:'feyenoord',como1907:'como',lasklinz:'lask',realmadridrm:'realmadrid',psv:'eindhoven',psveindhoven:'eindhoven',rbleipzig:'leipzig',aek:'aekathens',bodoglimt:'bodoeglimt'},
    'Football. England. Championship':{westhamunited:'westham',swanseacity:'swansea',queensparkrangers:'qpr',oxfordunited:'oxford',norwichcity:'norwich',charltonathletic:'charlton',lincolncity:'lincoln',cardiffcity:'cardiff',derbycounty:'derby'},
    'Football. England. League One':{bradfordcity:'bradford',leicestercity:'leicester',burtonalbion:'burton',peterboroughunited:'peterborough'},
    'Football. England. League Two':{northamptontown:'northampton',crawleytown:'crawley',cambridgeunited:'cambridge',colchesterunited:'colchester',newportcounty:'newport'}
  };
  const canonicalCompetition=s=>String(s||'').replace(/^Football\. AFC Champions League 2$/i,'Football. AFC Champions League Two').trim();
  const team=(s,women,competition)=>{
    competition=canonicalCompetition(competition);
    if(competition==='Basketball. NBA'&&globalThis.MatchdayTimStreams)return MatchdayTimStreams.teamKey(s,'basketball','NBA');
    const id=key(String(s||'').replace(women?/\(w\)|\bwomen(?:'s)?\b/gi:/$^/g,'').replace(/\b(?:FC|CF|SC|AFC)\b/gi,'').replace(/\bUtd\b/gi,'United'));
    if(/^Football\. AFC Champions League(?: Elite| Two)?$/.test(competition))return afc[id]||id;
    if(key(competition)===key('Football. Brazil. Serie A'))return brazil[id]||id;
    return scopedAliases[competition]?.[id]||id;
  };
  const path=p=>typeof p==='string'&&/^\/enx\/eventinfo\/(\d{1,15})_[a-z0-9_-]*\/?$/i.test(p)?p:null;
  const attrs=tag=>Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(([,k,a,b,c])=>[k.toLowerCase(),decode(a??b??c)]));
  function listings(html,{sport}={}){
    if(typeof html!=='string'||html.length>3000000)throw new Error('LiveTV listings unavailable');
    // The soccer schedule includes other-sport sidebar widgets. Only its unprefixed
    // competition icons inherit Football; explicit other-sport icons never do.
    const soccerPage=sport==='soccer'&&/<title[^>]*>\s*Football\s*\//i.test(html);
    const found=new Map(),rows=[],root={competition:'',links:[],text:''};let anchor=null;
    const finish=row=>{
      const day=/\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+at\b/i.exec(row.text);
      const date=day?{day:+day[1],month:['january','february','march','april','may','june','july','august','september','october','november','december'].indexOf(day[2].toLowerCase())+1}:null;
      for(const link of row.links){
        const title=decode(link.text).trim(),teams=title.split(/[–—]/.test(title)?/\s*[–—]\s*/:/\s+-\s+/).map(s=>s.trim());
        if(teams.length!==2||teams.some(t=>!t)||!path(link.path)||!link.competition)continue;
        const id=/eventinfo\/(\d+)_/.exec(link.path)[1],entry={id,path:link.path,competition:link.competition,teams,...(date?{date}:{} )},old=found.get(id);
        if(!old)found.set(id,entry);
        else if(key(old.competition)===key(entry.competition)){
          // Keep the descriptive path, but preserve the full schedule's calendar date.
          if(date)old.date=date;
          if(/\/\d+_+\/?$/.test(old.path)&&!/\/\d+_+\/?$/.test(entry.path))old.path=entry.path;
        }
      }
    };
    const clean=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
    for(const token of clean.matchAll(/<\/?([a-z][\w:-]*)\b[^>]*>|([^<]+)/gi)){
      const raw=token[0],tag=token[1]?.toLowerCase(),row=rows.at(-1)||root;
      if(!tag){row.text+=decode(token[2]||'')+' ';if(anchor)anchor.text+=token[2]||'';continue;}
      const close=raw.startsWith('</');
      if(tag==='tr'){anchor=null;if(close){const done=rows.pop();if(done)finish(done);}else rows.push({competition:'',links:[],text:''});continue;}
      if(tag==='img'&&!close){const alt=attrs(raw).alt;if(alt){let comp=canonicalCompetition(alt);if(soccerPage&&!/^(?:Football|Ice Hockey|American Football|Basketball|Tennis|Volleyball|Handball|Cricket|Chess|Billiard|Table Tennis|Futsal|Racing)\./i.test(comp))comp='Football. '+comp;row.competition=comp;}continue;}
      if(tag==='a'){if(close)anchor=null;else {const p=path(attrs(raw).href);anchor=p?{path:p,competition:row.competition,text:''}:null;if(anchor)row.links.push(anchor);}}
    }
    for(const row of rows)finish(row);finish(root);
    return [...found.values()];
  }
  function matches(game,entry){
    const descriptor=descriptors[game.league]||(game.sport==='soccer'?'Football. '+game.league:null);
    const sport=game.league==='NBA'?'basketball':game.league==='NHL'?'hockey':game.league==='NFL'?'nfl':game.league==='NCAA Football'?'ncaaf':'soccer';
    if(game.sport!==sport||!descriptor||!Array.isArray(entry.teams)||entry.teams.length!==2||!(key(canonicalCompetition(entry.competition))===key(descriptor)||game.league==='Serie C'&&/^Football\. Italy\. Serie C\. Group [ABC]$/.test(entry.competition))||!path(entry.path))return false;
    if(entry.date){const start=Date.parse(game.start);if(!Number.isFinite(start)||![-1,0,1].some(offset=>{const d=new Date(start+offset*86400000);return d.getUTCDate()===entry.date.day&&d.getUTCMonth()+1===entry.date.month;}))return false;}
    const women=female(descriptor);
    if(female(entry.competition)!==women)return false;
    const names=String(game.title||'').split(/\s+(?:at|vs\.?|@)\s+/i).map(n=>team(n,women,descriptor));
    return names.length===2&&new Set(names).size===2&&names.every(n=>n&&entry.teams.some(t=>team(t,women,descriptor)===n));
  }
  function detail(html,entry){
    if(typeof html!=='string'||html.length>3000000)return null;
    const docs=[];for(const [,raw] of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{const v=JSON.parse(raw),values=Array.isArray(v)?v:Array.isArray(v?.['@graph'])?v['@graph']:[v];docs.push(...values.filter(d=>d&&typeof d==='object'));}catch{}}
    if(!docs.some(d=>d['@type']==='VideoObject'&&d.isAccessibleForFree===true))return null;
    const broadcasts=docs.filter(d=>d['@type']==='BroadcastEvent'&&typeof d.isLiveBroadcast==='boolean'&&d.broadcastOfEvent?.['@type']==='SportsEvent');
    const videos=docs.filter(d=>d['@type']==='VideoObject'&&d.isAccessibleForFree===true);
    const zoned=s=>typeof s==='string'&&/(?:Z|[+-]\d{2}:\d{2})$/i.test(s)&&Number.isFinite(Date.parse(s));
    const scheduled=b=>b.isLiveBroadcast===false&&videos.some(v=>v.publication?.['@type']==='BroadcastEvent'&&v.publication.isLiveBroadcast===false&&v.publication.eventStatus==='https://schema.org/EventScheduled'&&zoned(v.publication.startDate)&&Date.parse(v.publication.startDate)===Date.parse(b.startDate));
    if(!broadcasts.length||broadcasts.some(b=>!zoned(b.startDate)||(!b.isLiveBroadcast&&!scheduled(b))||/EventCancelled|EventPostponed|EventRescheduled|EventCompleted/i.test([b.eventStatus,b.broadcastOfEvent.eventStatus].join(' ')))||new Set(broadcasts.map(b=>b.isLiveBroadcast)).size!==1)return null;
    const events=broadcasts.map(d=>d.broadcastOfEvent);
    const metas=[...html.matchAll(/<meta\b[^>]+>/gi)].map(([tag])=>Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)].map(([,k,v])=>[k.toLowerCase(),decode(v)])));
    const stamps=metas.filter(m=>m.property==='event:start_time').map(m=>typeof m.content==='string'&&/(?:Z|[+-]\d{2}:\d{2})$/i.test(m.content)?Date.parse(m.content):NaN);
    if(stamps.length!==1||!Number.isFinite(stamps[0])||broadcasts.some(b=>Date.parse(b.startDate)!==stamps[0])||!events.length)return null;
    const women=female(entry.competition),expected=entry.teams.map(t=>team(t,women,entry.competition));
    if(new Set(expected).size!==2||events.some(e=>typeof e.startDate!=='string'||!/(?:Z|[+-]\d{2}:\d{2})$/i.test(e.startDate)||Date.parse(e.startDate)!==stamps[0]||!Array.isArray(e.competitor)||e.competitor.length!==2||!expected.every(n=>e.competitor.some(t=>team(t?.name,women,entry.competition)===n))))return null;
    return {start:stamps[0],teams:entry.teams,path:entry.path,scheduled:broadcasts[0].isLiveBroadcast===false};
  }
  function create({fetch:request,storage,now=Date.now}){
    let saved={version:3,at:0,entries:[],details:{}},flight;const ready=storage.get('matchdayLiveTV').then(s=>{const v=s.matchdayLiveTV;if(v&&Number.isFinite(v.at)&&Array.isArray(v.entries))saved=v.version===3?{...v,details:v.details||{}}:{version:3,at:0,entries:[],details:{},blockedUntil:v.blockedUntil||0};}).catch(()=>{});
    const persist=()=>storage.set({matchdayLiveTV:saved}).catch(()=>{});
    async function get(url){if(now()<(saved.blockedUntil||0))throw new Error('LiveTV cooling down');const r=await request(url,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(5000)});if(r.status===429){const retry=r.headers?.get('Retry-After'),n=Number(retry);saved.blockedUntil=now()+Math.max(5*60000,retry&&Number.isFinite(n)?n*1000:Math.max(0,Date.parse(retry)-now())||0);await persist();}if(!r.ok)throw new Error('LiveTV listing unavailable');return r.text();}
    async function refresh(soccer,force){await ready;if(flight)await flight;
      const due=(at,ttl)=>!at||now()-at>=(force?30000:ttl);
      if(now()<(saved.blockedUntil||0))return;
      if(!due(saved.at,5*60000)&&(!soccer||!due(saved.soccerAt,5*60000)))return;
      if(!flight)flight=(async()=>{
        const jobs=[];
        if(due(saved.at,5*60000))jobs.push((async()=>{saved.at=now();try{saved.homeEntries=listings(await get(ORIGIN+'/enx/'));saved.homeGoodAt=now();}catch{if(!saved.homeGoodAt||now()-saved.homeGoodAt>15*60000)saved.homeEntries=[];}})());
        if(soccer&&due(saved.soccerAt,5*60000))jobs.push((async()=>{saved.soccerAt=now();try{saved.soccerEntries=listings(await get(ORIGIN+'/enx/allupcomingsports/1/'),{sport:'soccer'});saved.soccerGoodAt=now();}catch{if(!saved.soccerGoodAt||now()-saved.soccerGoodAt>15*60000)saved.soccerEntries=[];}})());
        await Promise.all(jobs);
        const merged=new Map();for(const e of [...(saved.soccerEntries||[]),...(saved.homeEntries||[])]){const old=merged.get(e.id);if(!old)merged.set(e.id,e);else if(key(old.competition)===key(e.competition)&&/\/\d+_+\/?$/.test(old.path))old.path=e.path;}
        saved.entries=[...merged.values()];await persist();
      })().finally(()=>{flight=null;});await flight;
    }
    return {async enrich(active,{force=false}={}){
      for(const {game:g} of active)delete g.liveTvBroadcast;
      const eligible=active.filter(({game:g})=>['soccer','hockey','nfl','ncaaf','basketball'].includes(g.sport)&&String(g.title||'').split(/\s+(?:at|vs\.?|@)\s+/i).length===2&&!g.kalshiBroadcast&&!g.polyBroadcast&&!g.timBroadcast&&Date.parse(g.start)>now()-18*3600000&&Date.parse(g.start)<now()+36*3600000);
      if(!eligible.length)return;await refresh(eligible.some(({game:g})=>g.sport==='soccer'),force);if(now()<(saved.blockedUntil||0))return;
      const planned=eligible.map(({game:g})=>({game:g,candidates:saved.entries.filter(e=>matches(g,e))})).filter(p=>p.candidates.length>0&&p.candidates.length<=2);
      const pending=[...new Map(planned.flatMap(p=>p.candidates).filter(e=>!saved.details[e.id]||now()-(saved.details[e.id].retryAt||saved.details[e.id].at)>=(saved.details[e.id].value?30*60000:force?30000:2*60000)).map(e=>[e.id,e])).values()];
      // Discover new listings before renewing old ones, so the request cap cannot starve later games.
      pending.sort((a,b)=>(saved.details[a.id]?1:0)-(saved.details[b.id]?1:0)||(saved.details[a.id]?.at||0)-(saved.details[b.id]?.at||0));
      // One bounded queue covers busy soccer nights; successful links do not vanish
      // merely because another game is ahead in this refresh's verification queue.
      const deadline=Date.now()+10000;let next=0;
      await Promise.all(Array.from({length:Math.min(2,pending.length)},async()=>{
        while(next<Math.min(12,pending.length)&&Date.now()<deadline&&now()>=(saved.blockedUntil||0)){
          const e=pending[next++],old=saved.details[e.id];let value=null;
          try{value=detail(await get(ORIGIN+e.path),e);saved.details[e.id]={at:now(),value};}
          catch{saved.details[e.id]=old?.value?{...old,retryAt:now()}:{at:now(),value:null};}
        }
      }));
      if(now()>=(saved.blockedUntil||0))for(const {game:g,candidates} of planned){
        const items=candidates.map(e=>saved.details[e.id]);
        if(items.some(v=>!v||now()-v.at>=(v.value?6*3600000:2*60000)))continue;
        const verified=items.filter(v=>v.value&&Math.abs(v.value.start-Date.parse(g.start))<=30*60000);
        if(verified.length===1)g.liveTvBroadcast={source:'LiveTV',path:verified[0].value.path,start:g.start,scheduled:verified[0].value.scheduled,checkedAt:verified[0].at};
      }
      const ids=Object.keys(saved.details).sort((a,b)=>saved.details[b].at-saved.details[a].at);for(const id of ids.slice(150))delete saved.details[id];await persist();
    }};
  }
  globalThis.MatchdayLiveTV={listings,matches,detail,create,leagueKey:label=>key(Object.entries(descriptors).find(([n])=>key(n)===key(label))?.[1]||canonicalCompetition(label)),teamKey:(name,game)=>team(name,female(descriptors[game.league]),descriptors[game.league]||'Football. '+game.league)};
})();
