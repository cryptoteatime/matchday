(() => {
  'use strict';
  const text=v=>typeof v==='string'?v.slice(0,400):'';
  const count=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isInteger(Number(v))&&Number(v)>=0?Number(v):null;
  const names=m=>String(m.title||'').split(/\s+(?:at|vs\.?|@)\s+/i);
  const homeFirst=m=>!/\s(?:at|@)\s/i.test(m.title);
  function clock(raw,period,value) {
    const parts=String(raw||'').match(/\d+/g)||[],base=Number(parts[0]),added=Number(parts[1]||0);
    if(!parts.length)return {minute:'—',period:Number(period)||0,order:Number(value)||0};
    return {minute:`${base}${added?'+'+added:''}′`,period:Number(period)||(base<=45?1:base<=90?2:base<=105?3:4),order:base*60+added*60+(Number(value)%60||0)};
  }
  function kind(type,detail='') {
    const t=String(type).toLowerCase().replace(/[_-]/g,' ').replace(/\s+/g,' ').trim(),s=(t+' '+detail).toLowerCase().replace(/[_-]/g,' ');
    // Commentary can mention a corner/goal during a shot or foul. The event type
    // owns classification; generic API-Football Card/Goal uses its detail.
    if(/^(?:var|goal cancelled|goal canceled|card cancelled|card canceled)/.test(t))return 'var';
    if(/^(?:card|yellow card|red card|second yellow card|yellow red card)$/.test(t)) {
      if(/cancel|rescind|overturn/.test(s))return 'var';
      return /second yellow|yellow red|red card/.test(s)?'red':/yellow/.test(s)?'yellow':null;
    }
    if(/^(?:substitution|subst)(?: |$)/.test(t))return 'sub';
    if(/^(?:corner|corner awarded|corner kick)$/.test(t))return 'corner';
    if(!/^goal kick(?: |$)/.test(t)&&/^(?:goal|own goal|penalty|missed penalty)(?: |$)/.test(t))return /cancel|rescind|overturn/.test(s)?'var':/missed|saved/.test(s)?'penalty':'goal';
    if(/^(?:start delay|injury|injured|injury stoppage)$/.test(t))return 'stoppage';
    return null;
  }
  function sideOf(team,teams) {
    if(!team)return null;
    // An explicit foreign ID must never be rescued by a similar-looking name.
    if(team.id!==undefined&&team.id!==null)return teams.find(t=>String(t.id)===String(team.id))?.side??null;
    const key=MatchdayContext.identity(team.displayName||team.name||'');
    const matches=teams.filter(t=>key&&t.aliases.some(n=>MatchdayContext.identity(n)===key));
    return matches.length===1?matches[0].side:null;
  }
  function sorted(events) {
    return events.sort((a,b)=>b.period-a.period||b.order-a.order||b.sequence-a.sequence).slice(0,250);
  }
  const emptyTotals=()=>({home:{yellow:null,red:null,corners:null},away:{yellow:null,red:null,corners:null}});
  const statKeys=['onTarget','shots','possession','xg'];
  const emptyStats=()=>({home:{onTarget:null,shots:null,possession:null},away:{onTarget:null,shots:null,possession:null}});
  function statValue(key,value) {
    if(!['string','number'].includes(typeof value))return null;
    if(key==='xg'){const n=Number(value);return String(value).trim()!==''&&Number.isFinite(n)&&n>=0&&n<=30?n:null;}
    if(key!=='possession')return count(value);
    if(value===null||value===undefined||!/^\d+(?:\.\d+)?%?$/.test(String(value).trim()))return null;
    const n=Number(String(value).trim().replace('%',''));return n>=0&&n<=100?n:null;
  }
  function cleanStats(stats) {
    for(const side of ['home','away'])if(stats[side].onTarget!==null&&stats[side].shots!==null&&stats[side].onTarget>stats[side].shots)stats[side].onTarget=null;
    return stats;
  }
  function pickStats(data,now=Date.now()) {
    // Composite backups retain each original source time; a fresh fragment
    // must not re-age an older stat from another provider.
    data=data.filter(Boolean).flatMap(d=>Array.isArray(d.parts)?d.parts.slice(0,6):[d]);
    const rows={};
    for(const key of statKeys){
      const candidates=data.filter(d=>d?.ok&&d.stats&&Number.isFinite(d.at)).map((d,index)=>({home:statValue(key,d.stats.home?.[key]),away:statValue(key,d.stats.away?.[key]),source:d.source,at:d.at,stale:Boolean(d.stale||now-d.at>360000),index})).filter(r=>r.home!==null||r.away!==null);
      candidates.sort((a,b)=>Number(a.stale)-Number(b.stale)||Number(b.home!==null&&b.away!==null)-Number(a.home!==null&&a.away!==null)||a.index-b.index);
      if(candidates.length)rows[key]=candidates[0];
    }
    return rows;
  }
  const completeStats=data=>['onTarget','shots','possession'].every(key=>statValue(key,data?.stats?.home?.[key])!==null&&statValue(key,data?.stats?.away?.[key])!==null);
  const playerKey=name=>String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  function bookings(data) {
    const result={home:[],away:[]},events=data?.events||[];
    for(const side of ['home','away']) {
      const seen=new Map();
      for(const e of events.filter(e=>e.side===side&&e.kind==='yellow')) {
        const name=e.players?.[0];if(!name)continue;
        const id=e.athletes?.[0]?.id,key=id?'id:'+id:'name:'+playerKey(name);
        if(!seen.has(key))seen.set(key,{player:name,id,times:[],substituted:false});
        const item=seen.get(key);if(e.minute&&!item.times.includes(e.minute))item.times.push(e.minute);
        const sub=events.filter(s=>s.kind==='sub'&&s.side===side&&s.playerOut&&s.period>0&&e.period>0&&(s.period>e.period||s.period===e.period&&s.order>=e.order)).find(s=>id&&s.playerOutId?String(id)===String(s.playerOutId):playerKey(s.playerOut)===playerKey(name));
        if(sub){item.substituted=true;item.offAt=sub.minute;}
      }
      result[side]=[...seen.values()];
    }
    return result;
  }
  function addedTime(rows) {
    const result={};
    for(const row of rows) {
      const description=String(row.text||row.description||row.play?.text||''),match=/\bfourth official (?:has )?(?:announced|indicated|indicates) (?:a minimum of )?(\d{1,2}) minutes? of (?:added|stoppage|additional) time\b/i.exec(description)||/\b(?:there (?:will be|are)|a minimum of) (\d{1,2}) (?:minutes? (?:of )?(?:added|stoppage|additional) time|(?:added|additional) minutes?)\b/i.exec(description);
      if(!match||Number(match[1])>30)continue;
      const clockText=row.time?.displayValue||row.clock?.displayValue||row.play?.clock?.displayValue||row.clock||'';
      const minute=Number(String(clockText).match(/^\d+/)?.[0]),explicit=Number(row.period?.number||row.play?.period?.number||row.periodNumber);
      const period=explicit>=1&&explicit<=4?explicit:minute===45?1:minute===90?2:minute===105?3:minute===120?4:null;
      if(period)result[period]=Number(match[1]);
    }
    return result;
  }
  function kalshi(m,details={},stats=null,at) {
    const periods=stats?.pbp?.periods,valid=Array.isArray(periods)&&periods.length>0&&periods.length<=8&&m.details?.home_team_id&&m.details?.away_team_id&&periods.every(p=>p.home_team_id===m.details.home_team_id&&p.away_team_id===m.details.away_team_id&&Array.isArray(p.events)&&Number.isInteger(p.period_number)&&p.period_number>0&&p.period_number<=4);
    const rows=valid?periods.flatMap(p=>p.events.slice(0,1000).map(e=>({...e,periodNumber:p.period_number}))):[];
    const records=new Map(),totals=emptyTotals();let sequence=0;
    const append=(e,side,period)=>{
      if(!['home','away'].includes(side)||e.cancelled===true||e.rescinded===true)return;
      const type={yellow_card:'yellow',red_card:'red',yellow_red_card:'red',second_yellow_card:'red',score_change:'goal',corner_kick:'corner',substitution_in:'sub',substitution_out:'sub'}[e.event_type];if(!type)return;
      const elapsed=count(e.match_time),extra=count(e.stoppage_time),stamp=elapsed!==null?`${elapsed}${extra?'+'+extra:''}`:e.time||e.clock;
      if(!/^(?:\d{1,3})(?:\+\d{1,2})?['′]?$/.test(String(stamp||'')))return;
      const when=clock(stamp,period),player=text(e.player_name||e.player),id='kalshi-'+(e.id||[type,side,when.minute,player].join('|'));
      if(records.has(id))return;
      const item={id,kind:type,side,...when,sequence:sequence++,players:player?[player]:[],athletes:player?[{id:null,name:player}]:[],text:text(e.description)};
      if(e.event_type==='substitution_out')item.playerOut=player;
      if(e.event_type==='substitution_in')item.playerIn=player;
      records.set(id,item);
    };
    if(valid)for(const e of rows)append(e,e.competitor,e.periodNumber);
    else for(const side of ['home','away'])for(const e of (Array.isArray(details[side+'_significant_events'])?details[side+'_significant_events']:[]))append(e,side,null);
    for(const side of ['home','away'])for(const [key,k] of [['yellow','yellow'],['red','red'],['corners','corner']]) {
      const n=[...records.values()].filter(e=>e.side===side&&e.kind===k).length;
      // Basic significant-event lists are partial. A missing event is not zero.
      totals[side][key]=valid?n:null;
    }
    const announcements=addedTime(rows);
    return {ok:valid||records.size>0,source:'Kalshi',at,events:sorted([...records.values()]),totals,coverage:Boolean(valid),partial:!valid,announcedAdded:announcements,homeFirst:homeFirst(m),teams:{home:names(m)[homeFirst(m)?0:1],away:names(m)[homeFirst(m)?1:0]}};
  }
  function espn(m,matched,data,at) {
    const header=data?.header,c=header?.competitions?.[0],p=matched?.p;
    if(!p||header?.id!==matched.event.id||header.league?.slug!==p.league||header.competitions?.length!==1||String(c?.id)!==String(matched.event.id)||!Number.isFinite(Date.parse(c?.date))||Math.abs(Date.parse(c.date)-p.start)>1800000)return null;
    const competitors=c.competitors||[],teams=[];
    for(const side of ['home','away']) {
      const t=competitors.filter(t=>t.homeAway===side),trusted=matched[side]?.team;
      if(t.length!==1||!trusted?.id||String(t[0].team?.id)!==String(trusted.id))return null;
      teams.push({side,id:trusted.id,aliases:[trusted.displayName,trusted.location,trusted.shortDisplayName,t[0].team.displayName,t[0].team.location].filter(Boolean)});
    }
    if(competitors.length!==2||teams[0].id===teams[1].id)return null;
    const records=new Map();let serial=0;
    for(const raw of [...(Array.isArray(data.keyEvents)?data.keyEvents:[]),...(Array.isArray(data.commentary)?data.commentary:[])]) {
      const e=raw.play||raw,k=kind(e.type?.type||e.type?.text||'',raw.text||e.text||'');if(!k)continue;
      const time=clock(e.clock?.displayValue||raw.time?.displayValue,e.period?.number,e.clock?.value||raw.time?.value);
      const players=(e.participants||[]).map(p=>text(p.athlete?.displayName)).filter(Boolean).slice(0,4);
      const description=text(raw.text||e.text||e.shortText),side=sideOf(e.team,teams);
      const id=text(String(e.id||''))||[k,side,time.period,time.minute,players.join('|'),description].join(':');
      const old=records.get(id),athletes=(e.participants||[]).map(p=>({id:p.athlete?.id?String(p.athlete.id):null,name:text(p.athlete?.displayName)})).filter(p=>p.name).slice(0,4);
      const item={id,kind:k,side,...time,sequence:Number(raw.sequence)||++serial,players,athletes,text:description};
      // Commentary often adds the explicit on/off wording missing from keyEvents.
      if(old){item.players=players.length?players:old.players;item.side=side??old.side;item.athletes=athletes.length?athletes.map(a=>({...a,id:a.id||old.athletes?.find(p=>playerKey(p.name)===playerKey(a.name))?.id||null})):old.athletes||[];}
      if(k==='sub') {
        const substitution=/^Substitution,.*?\.\s*(.+?) replaces (.+?)(?: because of .+)?\.$/i.exec(description);
        if(substitution){item.playerIn=substitution[1];item.playerOut=substitution[2];item.playerOutId=item.athletes.find(p=>playerKey(p.name)===playerKey(item.playerOut))?.id||null;}
      }
      records.set(id,item);
    }
    const totals=emptyTotals(),stats=emptyStats();
    for(const row of data.boxscore?.teams||[]) {
      const side=sideOf(row.team,teams);if(!side)continue;
      for(const s of row.statistics||[]){const key={yellowCards:'yellow',redCards:'red',wonCorners:'corners'}[s.name];if(key)totals[side][key]=count(s.displayValue);const metric={shotsOnTarget:'onTarget',totalShots:'shots',possessionPct:'possession',expectedGoals:'xg'}[s.name];if(metric)stats[side][metric]=statValue(metric,s.displayValue);}
    }
    const lineups={};
    for(const team of teams){
      const rows=(data.rosters||[]).filter(r=>String(r.team?.id)===String(team.id));if(rows.length!==1)continue;
      const players=(rows[0].roster||[]).slice(0,35).filter(p=>/^\d+$/.test(String(p.athlete?.id||''))).map(p=>{
        const stat=name=>count(p.stats?.find(s=>s.name===name)?.value);
        return {id:String(p.athlete.id),name:text(p.athlete.displayName),starter:p.starter===true,onPitch:(p.starter===true||p.subbedIn===true)&&p.subbedOut!==true&&!(stat('redCards')>0),off:p.subbedOut===true,goals:stat('totalGoals')};
      });
      if(players.filter(p=>p.starter).length===11&&new Set(players.map(p=>p.id)).size===players.length)lineups[team.side]={teamId:String(team.id),players};
    }
    return {ok:true,source:'ESPN',stats:cleanStats(stats),lineups,observation:{home:count(competitors.find(t=>t.homeAway==='home')?.score),away:count(competitors.find(t=>t.homeAway==='away')?.score)},announcedAdded:addedTime([...(data.keyEvents||[]),...(data.commentary||[])]),at,events:sorted([...records.values()]),totals,coverage:Array.isArray(data.keyEvents)||Array.isArray(data.commentary),homeFirst:homeFirst(m),teams:{home:names(m)[homeFirst(m)?0:1],away:names(m)[homeFirst(m)?1:0]}};
  }
  function api(m,fixture,rows,stats,at) {
    const teams=['home','away'].map(side=>({side,id:fixture.teams[side].id,aliases:[fixture.teams[side].name]})),totals=emptyTotals(),metrics=emptyStats(),events=[];
    for(const [index,e] of (rows||[]).entries()) {
      const k=kind(e.type,e.detail);if(!k)continue;
      const side=sideOf(e.team,teams);if(!side)continue;
      const minute=count(e.time?.elapsed),added=count(e.time?.extra);if(minute===null)continue;
      const item={id:'api-'+index,kind:k,side,...clock(`${minute}${added?'+'+added:''}`,null),sequence:index,athletes:[{id:e.player?.id?String(e.player.id):null,name:text(e.player?.name)}],players:[text(e.player?.name),text(e.assist?.name)].filter(Boolean),text:[text(e.detail),text(e.comments)].filter(Boolean).join(' · ')};
      // API-Football defines player as leaving and assist as entering for subst.
      if(k==='sub'){item.playerOut=text(e.player?.name);item.playerIn=text(e.assist?.name);item.playerOutId=e.player?.id?String(e.player.id):null;}
      events.push(item);
    }
    for(const row of stats||[]) {const side=sideOf(row.team,teams);if(!side)continue;for(const s of row.statistics||[]){const key={'Yellow Cards':'yellow','Red Cards':'red','Corner Kicks':'corners'}[s.type];if(key)totals[side][key]=count(s.value);const metric={'Shots on Goal':'onTarget','Total Shots':'shots','Ball Possession':'possession',expected_goals:'xg'}[s.type];if(metric)metrics[side][metric]=statValue(metric,s.value);}}
    return {ok:true,source:'API-Football',stats:cleanStats(metrics),at,events:sorted(events),totals,coverage:Array.isArray(rows),homeFirst:homeFirst(m),teams:{home:names(m)[homeFirst(m)?0:1],away:names(m)[homeFirst(m)?1:0]}};
  }
  globalThis.MatchdaySoccerEvents=Object.freeze({espn,api,clock,bookings,kalshi,addedTime,pickStats,completeStats});
})();
