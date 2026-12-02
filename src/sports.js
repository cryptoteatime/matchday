(() => {
  'use strict';
  const SPORTS = [
    { id: 'soccer', label: 'Soccer', path: '/category/sports/soccer' },
    { id: 'nfl', label: 'NFL', path: '/hubs/nfl' },
    { id: 'ncaaf', label: 'NCAA Football', path: '/hubs/college-football' },
    { id: 'hockey', label: 'Hockey', path: '/category/sports/hockey' },
    { id: 'tennis', label: 'Tennis', path: '/category/sports/tennis' },
    { id: 'basketball', label: 'NBA', path: '/hubs/nba' }
  ];
  function sportOf(m) {
    if (m.type === 'basketball_game' && /^NBA$/i.test(m.details?.league || '')) return 'basketball';
    if (m.type?.startsWith('soccer_')) return 'soccer';
    if (m.type?.startsWith('hockey_')) return 'hockey';
    if (/^tennis_tournament_(singles|doubles)$/.test(m.type)) return 'tennis';
    if (m.type !== 'football_game') return null;
    const league = m.details?.league || '';
    if (/^(NFL|Pro Football)$/i.test(league)) return 'nfl';
    if (/NCAA|College Football/i.test(league)) return 'ncaaf';
    return null;
  }
  function seconds(clock) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(clock || ''));
    return match && +match[2] < 60 ? +match[1] * 60 + +match[2] : null;
  }
  function redCards(details,source='Kalshi') {
    const parse=events=>{
      const unique=new Map();
      for(const e of Array.isArray(events)?events:[]){
        if(!['red_card','second_yellow_card','yellow_red_card','second_yellow'].includes(e.event_type)||e.cancelled===true||e.rescinded===true)continue;
        const card={player:typeof e.player==='string'?e.player:'',time:typeof e.time==='string'?e.time:'',source,affectsPlayers:e.affects_players!==false};
        const key=card.player?card.player.toLowerCase()+'|'+card.time:String(e.id||JSON.stringify(e));if(!unique.has(key))unique.set(key,card);
      }
      return [...unique.values()];
    };
    return {home:parse(details.home_significant_events),away:parse(details.away_significant_events)};
  }
  function mergeRedCards(preferred,other) {
    // These feeds describe the same dismissals: never add their counts together.
    return Object.fromEntries(['home','away'].map(side=>[side,(preferred?.[side]?.length||0)>=(other?.[side]?.length||0)?preferred?.[side]||[]:other?.[side]||[]]));
  }
  function redCardProjection(game,elapsed,end=90) {
    const cards=['home','away'].flatMap(side=>(game.redCards?.[side]||[]).map(card=>({...card,side})));
    if(!cards.length)return null;
    if(cards.length!==1)return {unavailable:'Projection paused for multiple red cards'};
    const card=cards[0],stamp=/^(\d{1,3})(?:\+(\d{1,2}))?['′]?$/.exec(card.time.trim());
    if(!card.affectsPlayers)return {unavailable:'Bench or staff red card; no player adjustment'};
    if(!stamp)return {unavailable:'Red-card timing unavailable'};
    const minute=Number(stamp[1])===45?45:Number(stamp[1])+Number(stamp[2]||0);
    if(minute<0||minute>elapsed)return {unavailable:'Waiting for a consistent red-card clock'};
    if(!Number.isFinite(game.homeScore)||!Number.isFinite(game.awayScore))return {unavailable:'Team scores unavailable'};
    const strength=game.redCardStrength;
    const historical=strength&&Number.isFinite(strength.home)&&Number.isFinite(strength.away);
    const prior=historical?[strength.home,strength.away]:[1.25,1.25];
    // Explicit, uncalibrated scenario assumptions; only remaining goals are projected.
    // Weighted exposure prevents applying the card twice to goals already scored after it.
    const factors=card.side==='home'?[.70,1.25]:[1.25,.70],scores=[game.homeScore,game.awayScore];
    const after=elapsed-minute,remaining=end-elapsed;
    const expected=scores.map((goals,i)=>(goals+prior[i]*30/90)/(30+minute+after*factors[i])*factors[i]*remaining);
    const neutral=scores.map((goals,i)=>(goals+prior[i]*30/90)/(30+elapsed)*remaining);
    return {projected:game.total+expected[0]+expected[1],homeRemaining:expected[0],awayRemaining:expected[1],withoutCard:game.total+neutral[0]+neutral[1],basis:historical?'season results + live score':'live score + neutral team prior',strengthGames:strength?.games||null};
  }
  function tennisScore(m, d) {
    // Align the board to the competitors in the milestone title, even if the feed reverses them.
    const first = m.details?.first_competitor_id, second = m.details?.second_competitor_id;
    let a = 1, b = 2;
    if (first && second) {
      if (first === d.competitor2_id && second === d.competitor1_id) [a,b] = [2,1];
      else if (first !== d.competitor1_id || second !== d.competitor2_id) return {score:'',stage:'Score unavailable'};
    }
    const valid = value => value !== null && value !== undefined && String(value).trim() !== '' && Number.isInteger(Number(value)) && Number(value) >= 0;
    const setsA = d[`competitor${a}_overall_score`], setsB = d[`competitor${b}_overall_score`];
    const score = valid(setsA) && valid(setsB) ? `${setsA} – ${setsB} sets` : '';
    const roundsA = d[`competitor${a}_round_scores`], roundsB = d[`competitor${b}_round_scores`];
    const completed = valid(d.completed_rounds) ? Number(d.completed_rounds) : null;
    const current = /^(\d+)(?:st|nd|rd|th)_set$/.exec(d.match_status || '');
    const index = current ? +current[1] - 1 : completed;
    const gameA = index !== null ? roundsA?.[index]?.score : null;
    const gameB = index !== null ? roundsB?.[index]?.score : null;
    const parts = index !== null && index >= 0 ? [`Set ${index+1}`] : ['Live match'];
    if (valid(gameA) && valid(gameB)) parts.push(`Games ${gameA}–${gameB}`);
    const points = n => {
      const id = d[`competitor${n}_id`];
      if (d.advantage && [id,`competitor${n}`].includes(d.advantage)) return 'AD';
      const value = d[`competitor${n}_current_round_score`];
      return valid(value) || /^(AD|A)$/i.test(String(value)) ? String(value) : null;
    };
    const pointA = points(a), pointB = points(b);
    if (pointA !== null && pointB !== null) parts.push(`Points ${pointA}–${pointB}`);
    if (/suspend|delay|interrupt|postpon|paused/i.test([d.status,d.match_status].join(' '))) return {score,stage:parts.join(' · ')+' · Paused'};
    return {score,stage:parts.join(' · ')};
  }
  function normalize(m, live, now = Date.now()) {
    const sport = sportOf(m);
    const ticker = m.details?.main_game_event_ticker || m.primary_event_tickers?.find(t => /GAME|MATCH|DOUBLES/.test(t));
    if (!sport || !ticker || !/^[A-Z0-9-]+$/i.test(ticker)) return null;
    const d = live?.details || {};
    const status = [d.status, d.widget_status, d.match_status].join(' ').toLowerCase();
    const finished = /\b(closed|finished|ended|complete|completed|final|cancelled|canceled|retired|walkover|abandoned)\b/.test(status);
    const paused = !finished && /suspend|delay|interrupt|postpon|paused/i.test(status);
    const pauseLabel = /postpon/i.test(status) ? 'POSTPONED' : 'PAUSED';
    const isLive = !finished && !paused && /\b(live|inprogress|in_progress|in progress|halftime|1st_half|2nd_half|overtime)\b/.test(status);
    const scheduledStart=Date.parse(m.start_date),pregame=!isLive&&!paused&&/\b(scheduled|pregame|pre_game|not_started|notstarted|not started)\b/.test(status);
    const awaitingStart=Number.isFinite(scheduledStart)&&scheduledStart<=now&&pregame;
    const future = scheduledStart > now || awaitingStart;
    if (finished) return null;
    let remaining = null, extended = false, elapsedMinutes=null,stoppage=false,announcedAdded=null,projectionEndMinutes=null,soccerPeriod=null;
    let stage = d.status_text || d.clock || (future ? 'Upcoming' : 'Clock unavailable');
    const tennis = sport === 'tennis' ? tennisScore(m,d) : null;
    if (tennis) {
      stage = tennis.stage;
    } else if (sport === 'soccer') {
      stage = d.status_text || [d.half, d.time].filter(Boolean).join(' · ') || stage;
      const minute = /^(\d+)(?:\+(\d+))?['′]?$/.exec(String(d.time || ''));
      const extra = /extra|overtime|\bet[12]?\b/i.test([d.half, d.match_status].join(' '));
      const penalties = /penalt|shootout/i.test([d.half, d.match_status, d.status_text].join(' '));
      extended = extra || penalties;
      if (minute && !penalties) {
        elapsedMinutes=+minute[1]+Number(minute[2]||0);
        const first=/^1st|first|1st_half/i.test(d.half||d.match_status||'');
        soccerPeriod=extra?null:first?1:2;
        stoppage=!extra&&((first&&+minute[1]>=45)||(!first&&+minute[1]>=90));
        // An elapsed +3 clock is not the announced minimum added time.
        const added=d.announced_added_minutes;
        announcedAdded=typeof added==='number'&&Number.isInteger(added)&&added>=0&&added<=30?added:null;
        projectionEndMinutes=extra?120:!first&&stoppage?(announcedAdded!==null&&90+announcedAdded>elapsedMinutes?90+announcedAdded:null):90;
        remaining=projectionEndMinutes===null?null:Math.max(0,projectionEndMinutes-elapsedMinutes)*60;

      }
      if (/halftime/i.test(stage)){remaining=45*60;elapsedMinutes=45;stoppage=false;projectionEndMinutes=90;}
    } else {
      const period = Number(sport === 'hockey' ? (d.period ?? d.current_period) : sport === 'basketball' ? (d.period ?? d.quarter) : d.quarter);
      const length = sport === 'hockey' ? 20 * 60 : sport === 'basketball' ? 12 * 60 : 15 * 60;
      const periods = sport === 'hockey' ? 3 : 4;
      const clockText = ['hockey','basketball'].includes(sport) ? (d.period_remaining_time ?? d.clock) : d.clock;
      const clock = seconds(clockText);
      extended = period > periods;
      if (period > 0 && period <= periods && clock !== null && clock <= length) remaining = (periods - period) * length + clock;
      stage = period > periods ? 'Overtime' : period > 0 ? `${sport === 'hockey' ? 'P' : 'Q'}${period} · ${clockText || '—'}` : stage;
    }
    const updated = typeof d.last_updated_ts === 'number' ? d.last_updated_ts * 1000 : Date.parse(d.last_updated_ts || '');
    const delayed = (isLive || paused) && (d.live_data_delayed === true || (Number.isFinite(updated) && now - updated > 180000));
    if (delayed || /suspend|delay|postpon/i.test(status)) remaining = null;
    const home = sport === 'soccer' ? d.home_same_game_score : (d.home_points ?? d.home_score ?? d.home_goals);
    const away = sport === 'soccer' ? d.away_same_game_score : (d.away_points ?? d.away_score ?? d.away_goals);
    const validScore = value => value !== null && value !== undefined && String(value).trim() !== '' && Number.isInteger(Number(value)) && Number(value) >= 0;
    const total = !tennis && validScore(home) && validScore(away) ? Number(home) + Number(away) : null;
    const series = ticker.split('-')[0].toLowerCase();
    return { id: m.id, sport, title: m.title, homeIndex:sport==='tennis'||!/\s+(?:at|vs\.?|@)\s+/i.test(m.title)?null:/\s(?:at|@)\s/i.test(m.title)?1:0, league: m.details?.league || m.details?.tour || '', start: m.start_date,
      url: `https://kalshi.com/markets/${series}/${series}/${ticker.toLowerCase()}`,
      live: isLive, paused, pauseLabel:paused?pauseLabel:null, future:!paused&&future, awaitingStart, remaining: isLive ? remaining : null, stage,
      // Football/NHL titles use "away at home"; soccer and tournament titles use "home vs away".
      score: tennis ? tennis.score : home != null && away != null ? (/\sat\s|\s@\s/i.test(m.title) ? `${away} – ${home}` : `${home} – ${away}`) : '',
      total, extended: Boolean(extended), elapsedMinutes,stoppage,soccerPeriod,announcedAdded,projectionEndMinutes, receivedAt: now, scoreUpdatedAt: Number.isFinite(updated) ? updated : null,
      homeScore:validScore(home)?Number(home):null,awayScore:validScore(away)?Number(away):null,
      redCards:sport==='soccer'?redCards(d):null,
      delayed, feedTimeUnknown: !Number.isFinite(updated) };
  }
  function withAddedTime(game,announcements) {
    if(game?.sport!=='soccer'||!game.live||game.extended||!Number.isFinite(game.elapsedMinutes))return game;
    const period=game.soccerPeriod===1?1:2,minutes=announcements?.[period]??game.announcedAdded;
    if(!Number.isInteger(minutes)||minutes<0||minutes>30||game.delayed)return game;
    if(!game.stoppage)return {...game,announcedAdded:minutes};
    const end=(period===1?45:90)+minutes,periodRemaining=Math.max(0,end-game.elapsedMinutes)*60;
    return {...game,announcedAdded:minutes,periodRemaining,projectionEndMinutes:period===1?90:end,remaining:period===1?45*60+periodRemaining:periodRemaining};
  }
  // Whole-game linear pace, using game-clock minutes rather than wall time.
  // Deliberately not a probability model or an estimate of contract value.
  function soccerHorizon(game) {
    const elapsed=game.elapsedMinutes,announced=game.soccerPeriod!==1&&Number.isInteger(game.announcedAdded)&&game.announcedAdded>=0&&game.announcedAdded<=30?game.announcedAdded:null;
    const minimum=announced===null?95:90+announced,rolling=Number.isFinite(elapsed)&&elapsed>=minimum;
    // Conditional on play still being live, forecast a one-minute tail beyond
    // the minimum. This never becomes an official match countdown.
    return {end:rolling?elapsed+1:minimum,assumedAdded:announced===null,rolling,minimumEnd:game.stoppage===true&&announced!==null&&!rolling};
  }
  function scoringPace(game, line, now = Date.now()) {
    if (game.sport === 'tennis') return null;
    const duration = game.sport === 'soccer' ? 90 : game.sport === 'basketball' ? 48 : 60;
    const elapsed=game.sport==='soccer'&&Number.isFinite(game.elapsedMinutes)?game.elapsedMinutes:duration-game.remaining/60;
    const soccerStoppage=game.sport==='soccer'&&game.stoppage===true&&elapsed>=90;
    if(!game.live||game.delayed||game.extended||game.scoreConflict||!Number.isFinite(game.total)||game.total<0||!Number.isFinite(elapsed)||elapsed<5||
       (!soccerStoppage&&(!Number.isFinite(game.remaining)||game.remaining<=0||elapsed>=duration))||
       !Number.isFinite(game.receivedAt)||now-game.receivedAt>60000||(Number.isFinite(game.scoreUpdatedAt)&&now-game.scoreUpdatedAt>180000))return null;
    const perMinute=game.total/elapsed;
    const horizon=soccerStoppage?soccerHorizon(game):null,end=horizon?.end??duration;
    const projected=Number.isFinite(end)&&end>elapsed?Math.max(game.total,perMinute*end):null;
    const result={total:game.total,perMinute,projected,unit:['nfl','ncaaf','basketball'].includes(game.sport)?'pts':'goals',stoppage:soccerStoppage,minimumEnd:Boolean(horizon?.minimumEnd),forecastEnd:end};
    if(!soccerStoppage&&game.scoringPrior&&[game.scoringPrior.home,game.scoringPrior.away].every(v=>Number.isFinite(v)&&v>=0)){
      // Shrink the remaining scoring rate toward the matchup's season scoring rates.
      const prior=game.scoringPrior.home+game.scoringPrior.away,exposure=duration/3*(globalThis.MatchdayForecastControls?.get(game.sport).history??1);
      result.rawProjected=projected;result.projected=game.total+(game.total+prior*exposure/duration)/(elapsed+exposure)*(duration-elapsed);
      result.historical=true;result.historySources=game.scoringPrior.sources;
    }
    if(game.sport==='soccer'&&Number.isFinite(end)&&end>elapsed){
      const adjusted=redCardProjection(game,elapsed,end);
      if(adjusted){result.rawProjected=projected;result.redCardAdjustment=adjusted;result.projected=Number.isFinite(adjusted.projected)?adjusted.projected:null;}
    }
    if(game.sport==='soccer'&&globalThis.MatchdaySoccerModel){
      const estimate=MatchdaySoccerModel.project(game,result,now);
      if(estimate){result.soccerEstimate=estimate;result.projected=estimate.projected;}
    }
    if(game.sport==='hockey'&&globalThis.MatchdayHockeyModel){
      const estimate=MatchdayHockeyModel.project(game,result,now);if(estimate){result.hockeyEstimate=estimate;result.projected=estimate.projected;}
    }
    result.range=totalRange(game.sport,game.total,result.projected);
    if (typeof line === 'string' && /^\d{1,3}(?:\.\d{1,2})?$/.test(line.trim())) {
      result.line = Number(line);
      result.difference = Number.isFinite(result.projected)?result.projected-result.line:null;
      result.needed = Math.max(0, Math.floor(result.line) + 1 - game.total);
      result.requiredPace = Number.isFinite(game.remaining)&&game.remaining>0?result.needed/(game.remaining/60):null;
    }
    return result;
  }
  function sortGames(games, favorites, soonest = true) {
    return [...games].sort((a, b) => Number(Boolean(a.paused)) - Number(Boolean(b.paused)) ||
      Number(Boolean(a.live&&a.delayed))-Number(Boolean(b.live&&b.delayed)) ||
      Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)) || Number(b.live) - Number(a.live) ||
      (soonest && a.live && b.live ? (a.remaining ?? Infinity) - (b.remaining ?? Infinity) : 0) ||
      Date.parse(a.start) - Date.parse(b.start) || a.title.localeCompare(b.title));
  }
  // Display contract: goal sports always use minutes per goal. Model rates stay
  // in goals/minute internally; never infer the display unit from a feed label.
  function paceDisplay(sport, pace) {
    const goals=sport==='soccer'||sport==='hockey',rate=pace?.perMinute;
    return {label:goals?'Min / goal':'pts/min',value:!Number.isFinite(rate)||rate<0?'—':goals?(rate>0?`~${(1/rate).toFixed(1)}`:'—'):rate.toFixed(2)};
  }
  function totalRange(sport,total,projected) {
    if(!['soccer','hockey'].includes(sport)||!Number.isInteger(total)||total<0||!Number.isFinite(projected)||projected<total||projected-total>60)return null;
    // Central 80% of a remaining-goals Poisson scenario. This reflects scoring
    // randomness, not calibrated model/clock/feed uncertainty or trade odds.
    const lambda=projected-total,quantile=q=>{let p=Math.exp(-lambda),sum=p,k=0;while(sum<q&&k<200){k++;p*=lambda/k;sum+=p;}return total+k;};
    return {lower:quantile(.1),upper:quantile(.9),level:.8,method:'poisson-remaining-1'};
  }
  globalThis.MatchdaySports = Object.freeze({ SPORTS, sportOf, normalize, sortGames, scoringPace,paceDisplay,totalRange,redCards,mergeRedCards,withAddedTime,soccerHorizon });
})();
