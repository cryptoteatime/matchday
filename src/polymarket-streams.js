(() => {
  'use strict';
  const ROOT='https://gateway.polymarket.us/v1/events';
  const key=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const aliases={hammarbyif:'hammarby',ifkgoteborg:'goteborg',orgryteis:'orgryte',kalmarff:'kalmar',tractortabriz:'tractor',alquwaaljawiya:'airforce'};
  const team=s=>{const k=key(String(s||'').replace(/\b(?:FC|SC|PFC|FSC)\b/gi,''));return aliases[k]||k;};
  const leagueAliases={nationalbasketballassociation:'nba',epl:'premierleague',englishpremierleague:'premierleague',germanbundesliga:'bundesliga',greecesuperleague:'superleague',greeksuperleague:'superleague',ncaacollegefootball:'ncaaf',ncaafootball:'ncaaf',collegefootball:'ncaaf',profootball:'nfl'};
  const league=s=>leagueAliases[key(s)]||key(s);
  const slug=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,199}$/.test(s);
  function slim(data) {
    if(!Array.isArray(data.events)||data.events.length>=200)throw new Error('Incomplete stream listings');
    return data.events.filter(e=>e.live===true&&e.ended!==true&&e.closed!==true&&(e.streamProvider||e.livestreamUrl)).flatMap(e=>{
      const leagues=(e.tags||[]).filter(t=>t.league&&slug(t.league.slug)).map(t=>({name:t.league.name,slug:t.league.slug}));
      const sports=(e.tags||[]).filter(t=>t.sport).map(t=>t.sport.slug);
      if(!slug(e.slug)||leagues.length!==1||!Number.isFinite(Date.parse(e.startTime)))return [];
      // Some event listings include unrelated teams from another league. Only
      // exclude explicitly mismatched leagues; unknown/extra opponents still
      // fail the two-team uniqueness check below.
      const teams=(e.teams||[]).filter(t=>!t.league||t.league===leagues[0].slug);
      return [{slug:e.slug,title:e.title,start:e.startTime,league:leagues[0],sports,teams:teams.map(t=>({name:t.name,alias:t.alias,safeName:t.safeName}))}];
    });
  }
  function match(game,entries,now=Date.now()) {
    const sport={soccer:'soccer',nfl:'football',ncaaf:'football',hockey:'hockey',tennis:'tennis',basketball:'basketball'}[game.sport];
    const teamFor=n=>game.sport==='basketball'&&globalThis.MatchdayTimStreams?MatchdayTimStreams.teamKey(n,game.sport,game.league):team(n);
    const names=String(game.title||'').split(/\s+(?:at|vs\.?|@)\s+/i).map(teamFor),start=Date.parse(game.start);
    if(!sport||!game.live||names.length!==2||names.some(n=>!n)||!Number.isFinite(start)||Math.abs(now-start)>18*3600000)return null;
    const found=entries.filter(e=>{
      if(!e.sports.includes(sport)||Math.abs(Date.parse(e.start)-start)>30*60000||e.teams.length!==2)return false;
      // Tennis tours/tournaments are labeled differently. Exact players + kickoff + sport are required.
      if(game.sport!=='tennis'&&![e.league.name,e.league.slug].some(n=>league(n)===league(game.league)))return false;
      const same=(name,t)=>[t.name,t.alias,t.safeName].some(n=>n&&teamFor(n)===name);
      return same(names[0],e.teams[0])&&same(names[1],e.teams[1])||same(names[0],e.teams[1])&&same(names[1],e.teams[0]);
    });
    return found.length===1?{source:'Polymarket US',slug:found[0].slug,league:found[0].league.slug,start:game.start}:null;
  }
  function create({fetch:request,storage,now=Date.now}) {
    let state={},flight;
    const ready=storage.get('matchdayPolymarketStreams').then(s=>{const v=s.matchdayPolymarketStreams;if(v?.schema===2&&Number.isFinite(v.at)&&Array.isArray(v.entries))state=v;}).catch(()=>{});
    async function refresh(){
      await ready;if(flight)await flight;
      if(now()<(state.blockedUntil||0)||now()-(state.at||0)<5*60000)return;
      if(!flight)flight=(async()=>{
        state={schema:2,at:now(),entries:[]};
        try{
          const params=new URLSearchParams({active:'true',closed:'false',live:'true',limit:'200',offset:'0'});
          const response=await request(ROOT+'?'+params,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(5000)});
          if(response.ok)state.entries=slim(await response.json());
          else if(response.status===429){const retry=response.headers?.get('Retry-After'),seconds=Number(retry);state.blockedUntil=now()+Math.max(5*60000,retry&&Number.isFinite(seconds)?seconds*1000:Math.max(0,Date.parse(retry)-now())||0);}
        }catch{}
        await storage.set({matchdayPolymarketStreams:state}).catch(()=>{});
      })().finally(()=>{flight=null;});
      await flight;
    }
    return {async enrich(active){if(!active.some(({game:g})=>g.live))return;await refresh();for(const {game:g} of active){const found=match(g,state.entries,now());if(found)g.polyBroadcast=found;}}};
  }
  globalThis.MatchdayPolymarketStreams={slim,match,create};
})();
