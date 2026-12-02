(() => {
  'use strict';
  const CHANNEL='UCnj0TjaM0wyxkAWW_nz8_1g';
  const FEED='https://www.youtube.com/feeds/videos.xml?channel_id='+CHANNEL;
  const aliases={tractortabriz:'tractor',alquwaaljawiya:'airforce',alahlisaudi:'alahli'};
  const identity=value=>{const key=String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b(fc|sc|pfc|fsc|club)\b/g,'').replace(/[^a-z0-9]/g,'');return aliases[key]||key;};
  const decode=value=>value.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(x[0-9a-f]+|\d+);/gi,(_,n)=>{const code=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n);return code<=0x10ffff?String.fromCodePoint(code):'';});
  const field=(xml,name)=>decode(new RegExp('<'+name+'>([\\s\\S]*?)</'+name+'>').exec(xml)?.[1]||'');
  function parse(xml) {
    if(typeof xml!=='string'||xml.length>1000000)throw new Error('Invalid broadcast feed');
    return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0,100).flatMap(([,entry])=>{
      const id=field(entry,'yt:videoId'),channel=field(entry,'yt:channelId'),title=field(entry,'title'),updated=field(entry,'updated'),published=field(entry,'published');
      return channel===CHANNEL&&/^[a-zA-Z0-9_-]{11}$/.test(id)&&Number.isFinite(Date.parse(updated))?[{id,title,updated,published}]:[];
    });
  }
  const supported=m=>/^AFC Champions League(?: Elite| Two)?$/.test(m.details?.league||'');
  function match(m,entries,now=Date.now()) {
    const start=Date.parse(m.start_date),names=String(m.title||'').split(/\s+(?:at|vs\.?|@)\s+/i).map(identity);
    if(!supported(m)||names.length!==2||names.some(n=>!n)||!Number.isFinite(start)||Math.abs(now-start)>30*3600000)return null;
    const wantedTwo=/ Two$/.test(m.details.league);
    const candidates=entries.filter(e=>{
      // Feed entries are listings, not proof the stream is currently live or available in this region.
      if(!/^(?:🔴\s*)?LIVE\s*\||\|\s*Full Match\s*\|/i.test(e.title)||/highlights|press conference|watchalong/i.test(e.title))return false;
      if(!e.title.includes('AFC Champions League '+(wantedTwo?'Two':'Elite')))return false;
      if(!Number.isFinite(Date.parse(e.published)))return false;
      if(Math.abs(Date.parse(e.updated)-start)>12*3600000||Date.parse(e.published)>start+12*3600000)return false;
      const pair=e.title.split('|').map(s=>s.trim()).find(s=>/\s+vs\.?\s+/i.test(s));
      const teams=pair?.split(/\s+vs\.?\s+/i).map(identity);
      return teams?.length===2&&names.every(n=>teams.includes(n));
    });
    return candidates.length===1?{id:candidates[0].id,source:'The AFC Hub',start:m.start_date}:null;
  }
  function kalshi(m,live){return live?.milestone_id===m.id&&live.details?.stream?.available===true?{source:'Kalshi',start:m.start_date}:null;}
  function link(game) {
    if(game.kalshiBroadcast?.source==='Kalshi'&&Date.parse(game.kalshiBroadcast.start)===Date.parse(game.start)&&Math.abs(Date.now()-Date.parse(game.start))<18*3600000&&/^https:\/\/(?:www\.)?kalshi\.com\/markets\/[a-z0-9_-]+\/[a-z0-9_-]+\/[a-z0-9_-]+$/i.test(game.url||''))
      return {url:game.url,label:'Kalshi',title:'Kalshi reports a stream available for this match. Opens the game page; select Stream view if needed.'};
    const poly=game.polyBroadcast;
    if(poly?.source==='Polymarket US'&&/^[a-z0-9][a-z0-9-]{0,199}$/.test(poly.slug||'')&&/^[a-z0-9][a-z0-9-]{0,199}$/.test(poly.league||'')&&Date.parse(poly.start)===Date.parse(game.start)&&Math.abs(Date.now()-Date.parse(poly.start))<18*3600000)
      return {url:`https://polymarket.us/sports/${poly.league}/${poly.slug}`,label:'Polymarket',title:'Polymarket lists a stream for this match. Opens Polymarket US; account eligibility and successful playback are required.'};
    const tim=game.timBroadcast;
    if(tim?.source==='Tim Streams'&&/^[a-z0-9][a-z0-9_-]{0,199}$/i.test(tim.slug||'')&&Date.parse(tim.start)===Date.parse(game.start)&&Date.parse(tim.start)>Date.now()-18*3600000&&Date.parse(tim.start)<Date.now()+48*3600000)
      return {url:'https://tim-streams.com/watch/'+encodeURIComponent(tim.slug),label:'Tim Streams',title:'Matching Tim Streams listing. Opens the original site; playback and availability are unverified.'};
    if(game.live===false&&['NHL','NFL','NCAA Football','NBA'].includes(game.league))
      return {url:'https://tim-streams.com/streams',label:'Tim Streams',title:'Tim Streams schedule. A direct listing for this game is not published or could not be verified yet; check closer to kickoff.'};
    const tv=game.liveTvBroadcast;
    if(tv?.source==='LiveTV'&&/^\/enx\/eventinfo\/\d{1,15}_[a-z0-9_-]*\/?$/i.test(tv.path||'')&&Date.parse(tv.start)===Date.parse(game.start)&&Date.parse(tv.start)>Date.now()-18*3600000&&Date.parse(tv.start)<Date.now()+36*3600000)
      return {url:'https://livetv.sx'+tv.path,label:'LiveTV',title:tv.scheduled?'Scheduled LiveTV broadcast listing. Opens the match page; playback may start closer to kickoff and availability is unverified.':'Matching LiveTV broadcast listing. Opens the match page; playback and availability are unverified.'};
    const atp=game.atpBroadcast;
    if(game.sport==='tennis'&&game.league==='ATP Challenger'&&atp?.source==='ATP Challenger TV'&&Date.parse(atp.start)===Date.parse(game.start)&&/^\/en\/atp-challenger-tour\/challenger-tv\/challenger-tv-search-results\/\d{4}-\d{1,8}-(?:m|q)s\d{3}-[a-z0-9-]+\/\d{4}\/\d{1,8}\/all\/?$/.test(atp.path||''))
      return {url:'https://www.atptour.com'+atp.path,label:'ATP TV',title:'Official ATP Challenger TV match listing. Opens ATP using your browser login; may be live or a replay, and playback availability varies.'};
    if(game.sport==='tennis'&&game.league==='ATP Challenger')
      return {url:'https://www.atptour.com/en/atp-challenger-tour/challenger-tv',label:'ATP TV',title:'Official Challenger TV schedule. A direct listing for this match has not been verified; ATP login and working playback may be required.'};
    if(game.broadcast?.source==='The AFC Hub'&&/^[a-zA-Z0-9_-]{11}$/.test(game.broadcast.id||'')&&Number.isFinite(Date.parse(game.broadcast.start))&&Math.abs(Date.now()-Date.parse(game.broadcast.start))<30*3600000)
      return {url:'https://www.youtube.com/watch?v='+game.broadcast.id,label:'YouTube',title:'Official AFC Hub broadcast listing. Availability varies by country; this may be a replay.'};
    if(typeof MatchdayWatchCatalog!=='undefined'){
      const extra=game.extraBroadcast,url=extra&&MatchdayWatchCatalog.safeURL(extra.url,extra.provider);
      if(url&&Date.parse(extra.start)===Date.parse(game.start)&&Date.parse(game.start)>Date.now()-6*3600000&&Date.parse(game.start)<Date.now()+36*3600000)
        return {url,label:MatchdayWatchCatalog.source(extra.provider).label,title:'Matching '+MatchdayWatchCatalog.source(extra.provider).label+' listing. Opens the original site; working playback and availability are unverified.'};
    }
    // Upcoming listings are often published close to kickoff. This is a directory,
    // never an assertion that this specific game already has a working stream.
    if(game.live===false&&['NHL','NFL','NCAA Football','NBA','EPL','English Premier League','MLS'].includes(game.league))
      return {url:'https://tim-streams.com/streams',label:'Tim Streams',title:'Tim Streams schedule. A direct listing for this game is not published or could not be verified yet; check closer to kickoff.'};
    if(typeof MatchdayWatchCatalog!=='undefined'&&['soccer','nfl','ncaaf','hockey','tennis','basketball'].includes(game.sport))
      return {url:MatchdayWatchCatalog.intent(game),label:'Fantastic Soda',title:'Find this game in Fantastic Soda’s full schedule. Matchday opens a matching listing when both teams and kickoff can be verified; otherwise the schedule stays open.'};
    const date=Number.isFinite(Date.parse(game.start))?new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(game.start)):'';
    const query=[game.title,date,'official free live stream'].filter(Boolean).join(' ');
    return {url:'https://www.google.com/search?'+new URLSearchParams({q:query}),label:'Google',title:'Search Google for an official free broadcast. Availability is unverified.'};
  }
  function alternatives(game) {
    const fields=['kalshiBroadcast','polyBroadcast','timBroadcast','liveTvBroadcast','atpBroadcast','broadcast','extraBroadcast','extraBroadcasts'];
    const plain={...game};for(const field of fields)delete plain[field];
    const matched=[],seen=new Set();
    const append=(field,value,check)=>{if(!value)return;const item=link({...plain,[field]:value});if(check(item)&&!seen.has(item.url)){matched.push(item);seen.add(item.url);}};
    append('kalshiBroadcast',game.kalshiBroadcast,item=>item.label==='Kalshi');
    append('polyBroadcast',game.polyBroadcast,item=>item.label==='Polymarket');
    append('timBroadcast',game.timBroadcast,item=>item.url.startsWith('https://tim-streams.com/watch/'));
    append('liveTvBroadcast',game.liveTvBroadcast,item=>item.url.startsWith('https://livetv.sx/enx/eventinfo/'));
    append('atpBroadcast',game.atpBroadcast,item=>item.url.includes('/challenger-tv-search-results/'));
    append('broadcast',game.broadcast,item=>item.label==='YouTube');
    if(typeof MatchdayWatchCatalog!=='undefined')for(const extra of [...(Array.isArray(game.extraBroadcasts)?game.extraBroadcasts.slice(0,10):[]),game.extraBroadcast].filter(Boolean))append('extraBroadcast',extra,item=>item.url===MatchdayWatchCatalog.safeURL(extra.url,extra.provider));
    const directories=[{label:'Tim Streams',url:'https://tim-streams.com/streams'},{label:'LiveTV',url:'https://livetv.sx/enx/'},...(typeof MatchdayWatchCatalog!=='undefined'?MatchdayWatchCatalog.SOURCES.map(p=>({label:p.label,url:p.id==='soda'?MatchdayWatchCatalog.intent(game):'https://'+p.host+'/'})):[])].filter(item=>!matched.some(m=>m.label===item.label)).map(item=>({...item,title:'Browse '+item.label+' schedule. A stream for this game has not been confirmed.'}));
    return {matched,directories};
  }
  function create({fetch:request,storage,now=Date.now}) {
    let state={},flight;
    const ready=storage.get('matchdayBroadcasts').then(s=>{const v=s.matchdayBroadcasts;if(v&&Number.isFinite(v.at)&&Array.isArray(v.entries))state=v;}).catch(()=>{});
    async function refresh() {
      await ready;if(flight)await flight;if(now()<(state.blockedUntil||0)||now()-(state.at||0)<10*60000)return;
      if(!flight)flight=(async()=>{
        // A failed request also cools down. Never serve a stale direct link after a failed refresh.
        state={at:now(),entries:[]};
        try{const response=await request(FEED,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(5000)});if(response.ok)state.entries=parse(await response.text());else if(response.status===429){const retry=response.headers?.get('Retry-After'),seconds=Number(retry);state.blockedUntil=now()+Math.max(10*60000,retry&&Number.isFinite(seconds)?seconds*1000:Math.max(0,Date.parse(retry)-now())||0);}}catch{}
        await storage.set({matchdayBroadcasts:state}).catch(()=>{});
      })().finally(()=>{flight=null;});
      await flight;
    }
    return {async enrich(active){if(!active.some(({milestone:m})=>supported(m)))return;await refresh();for(const {milestone:m,game} of active){const found=match(m,state.entries,now());if(found)game.broadcast=found;}}};
  }
  globalThis.MatchdayStreams={parse,match,link,kalshi,alternatives,create};
})();
