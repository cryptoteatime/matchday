(() => {
  'use strict';
  const finite=Number.isFinite,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  function usable(game,data,now=Date.now()){
    return game?.sport==='hockey'&&game.live&&!game.delayed&&!game.extended&&!game.scoreConflict&&data?.ok&&!data.stale&&data.live===true&&finite(data.at)&&now-data.at>=0&&now-data.at<=65000&&data.homeScore===game.homeScore&&data.awayScore===game.awayScore&&finite(game.remaining)&&finite(data.remaining)&&Math.abs(data.remaining-game.remaining)<=60;
  }
  function state(game,data,now=Date.now()){
    const stateAt=data?.stateAt??data?.at;
    if(!usable(game,data,now)||!finite(stateAt)||now-stateAt<0||now-stateAt>35000||!data.state||Math.abs(data.remaining-game.remaining)>15||data.intermission)return null;
    const s=data.state;
    if(![s.homeSkaters,s.awaySkaters].every(n=>Number.isInteger(n)&&n>=3&&n<=6)||![s.homeGoalie,s.awayGoalie].every(n=>typeof n==='boolean'))return null;
    if(!s.homeGoalie&&!s.awayGoalie||s.homeGoalie&&s.homeSkaters>5||s.awayGoalie&&s.awaySkaters>5)return null;
    return s;
  }
  function advantage(s){
    if(!s)return null;const home=s.homeSkaters-(s.homeGoalie?0:1),away=s.awaySkaters-(s.awayGoalie?0:1);
    return home>=3&&away>=3&&home!==away?(home>away?'home':'away'):null;
  }
  function project(game,pace,now=Date.now()){
    const data=game.hockeyLive;
    if(!game.live||game.delayed||game.extended||game.scoreConflict||!usable(game,data,now)||!finite(pace?.projected)||pace.projected<game.total)return null;
    const elapsed=60-game.remaining/60,remaining=game.remaining/60;if(elapsed<5||remaining<=0)return null;
    const prior=game.scoringPrior,history=prior&&[prior.home,prior.away].every(n=>finite(n)&&n>=0),expected=history?[prior.home,prior.away]:[2.8,2.8];
    const scores=[game.homeScore,game.awayScore];if(!scores.every(Number.isInteger))return null;
    const weights=scores.map((s,i)=>s+expected[i]/3),sum=weights[0]+weights[1],baseline=pace.projected-game.total;
    let goals=weights.map(w=>baseline*(sum?w/sum:.5));const used=[];
    const shots=[data.shots?.home,data.shots?.away];
    const validShots=shots.map((n,i)=>Number.isInteger(n)&&n>=scores[i]&&n<=150);
    if(validShots.some(Boolean)){
      // A bounded shot-volume proxy, not shot-quality xG. Prior conversion is
      // season goals / a neutral 30-shot game, or 9.5% without season history.
      const weight=Math.min(.9,.3*(globalThis.MatchdayForecastControls?.get('hockey').shots??1))*Math.min(1,elapsed/20);
      goals=goals.map((base,i)=>{
        if(!validShots[i])return base;
        const conversion=history?clamp(expected[i]/30,.06,.14):.095,shotRate=(shots[i]+10)/(elapsed+20),proxy=shotRate*conversion*remaining;
        return clamp(base+weight*(proxy-base),base*.6,base*1.4+.5*remaining/60);
      });used.push(validShots.every(Boolean)?'shots on goal':'partial shots on goal');
    }
    const situation=state(game,data,now),window=Math.min(remaining,.5);
    if(situation&&window>0){
      const goalies=[situation.homeGoalie,situation.awayGoalie],rates=goals.map(n=>n/remaining),factors=[1,1],pp=advantage(situation);
      if(goalies.some(p=>!p)){
        // Only the next 30 game-clock seconds, never the whole remaining game.
        factors.forEach((f,i)=>factors[i]*=(!goalies[1-i]?2.5:1)*(!goalies[i]?1.25:1));used.push('observed empty net');
      }
      // Subtract the extra attacker before identifying a penalty advantage:
      // 6v5 with a pulled goalie is not a PP; 6v4 can be both EN and PP.
      if(pp){factors.forEach((f,i)=>factors[i]*=(pp===(i===0?'home':'away')?1.65:.7));used.push('observed power play');}
      goals=goals.map((n,i)=>n+rates[i]*window*(clamp(factors[i],.5,3)-1)*(globalThis.MatchdayForecastControls?.get('hockey').situation??1));
    }
    if(!used.length)return null;
    return {projected:game.total+goals[0]+goals[1],baseline:pace.projected,homeRemaining:goals[0],awayRemaining:goals[1],used,state:situation,version:'hockey-1',stateWindowSeconds:situation?window*60:0};
  }
  globalThis.MatchdayHockeyModel=Object.freeze({usable,state,advantage,project});
})();
