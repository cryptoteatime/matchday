(() => {
  'use strict';
  const sides=['home','away'],clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const fresh=(d,now,age)=>d?.ok&&!d.stale&&Number.isFinite(d.at)&&now-d.at>=-60000&&now-d.at<=age;
  function outcomes(home,away,homeRemaining,awayRemaining) {
    // Independent remaining-goal Poisson distributions, not a fitted Dixon-Coles model.
    const poisson=lambda=>{const p=[Math.exp(-lambda)];for(let i=1;i<80;i++)p.push(p[i-1]*lambda/i);return p;};
    const h=poisson(homeRemaining),a=poisson(awayRemaining),p={home:0,draw:0,away:0};
    for(let i=0;i<h.length;i++)for(let j=0;j<a.length;j++)p[home+i>away+j?'home':home+i<away+j?'away':'draw']+=h[i]*a[j];
    const sum=p.home+p.draw+p.away;return Object.fromEntries(Object.entries(p).map(([k,v])=>[k,v/sum]));
  }
  function personnel(game,data,now) {
    const live=data.filter(d=>fresh(d,now,180000)&&d.lineups).sort((a,b)=>b.at-a.at)[0],season=game.soccerPersonnel,info=Object.fromEntries(sides.map(side=>[side,{scorersOff:[],regularsUnavailable:'Confirmed starting lineup is not available from the connected feeds'}])),factors=[1,1];
    for(const [i,side] of sides.entries()){
      const lineup=live?.lineups[side];if(!lineup)continue;
      const players=lineup.players||[],starters=players.filter(p=>p.starter),current=players.filter(p=>p.onPitch);
      if(starters.length!==11||current.length<9||current.length>11)continue;
      info[side]={scorersOff:players.filter(p=>p.off&&p.goals>0).map(p=>p.name),regularsUnavailable:'Season starter history is unavailable or out of date'};
      const history=season?.ok&&season.teams?.[side];
      if(!history||history.teamId!==lineup.teamId||!Number.isFinite(history.at)||now-history.at<0||now-history.at>24*3600000)continue;
      const recorded=history.players.filter(p=>Number.isInteger(p.goals)&&p.goals>=0&&Number.isInteger(p.appearances)&&p.appearances>=0);
      if(recorded.length>=11){
        // Top three season goal totals (including ties), with a minimum sample.
        // This is an alert only; contribution-based forecasting below already
        // accounts for replacements, so no second scorer penalty is applied.
        const ranked=recorded.filter(p=>p.appearances>=5&&p.goals>=3).sort((a,b)=>b.goals-a.goals),cutoff=ranked[Math.min(2,ranked.length-1)]?.goals;
        const leaders=new Map(ranked.filter(p=>p.goals>=cutoff).map(p=>[p.id,p]));
        info[side].topScorersOff=players.filter(p=>p.off&&!p.onPitch&&leaders.has(p.id)).map(p=>({name:p.name,goals:leaders.get(p.id).goals,appearances:leaders.get(p.id).appearances,rank:1+ranked.filter(h=>h.goals>leaders.get(p.id).goals).length}));
      }
      const mostUsed=players=>[...players].sort((a,b)=>b.starts-a.starts||b.appearances-a.appearances||a.id.localeCompare(b.id)).slice(0,11);
      // The descriptive XI comparison can use a short competition history.
      // The numerical contribution adjustment retains its larger sample guard.
      const available=history.players.filter(p=>Number.isInteger(p.appearances)&&p.appearances>0&&Number.isInteger(p.starts)&&p.starts>0&&p.starts<=p.appearances),observedXI=mostUsed(available);
      if(observedXI.length===11){
        const ids=new Set(observedXI.map(p=>p.id));info[side].regulars=starters.filter(p=>ids.has(p.id)).length;
        info[side].regularsSample=Math.max(...observedXI.map(p=>p.appearances));
        info[side].regularsLimited=observedXI.some(p=>p.appearances<5||p.starts<3);delete info[side].regularsUnavailable;
      }else info[side].regularsUnavailable='Not enough recorded starts to identify an eleven-player comparison';
      const eligible=history.players.filter(p=>p.appearances>=5&&Number.isInteger(p.starts)&&p.starts>=0),usual=mostUsed(eligible);
      if(usual.length!==11||usual.some(p=>p.starts<3))continue;
      // Compare season goal/assist contribution rates of confirmed players with the
      // most-used XI. Absence already captures availability; no second injury penalty.
      const threat=p=>p&&Number.isFinite(p.goals)&&Number.isFinite(p.assists)?(p.goals+.7*p.assists+1)/(p.appearances+5):null;
      const baseline=usual.map(threat),on=current.map(p=>threat(eligible.find(h=>h.id===p.id)));
      if(baseline.some(v=>v===null)||on.filter(v=>v!==null).length<Math.ceil(current.length*.9))continue;
      if(sides.some(s=>(game.redCards?.[s]||[]).some(c=>c.affectsPlayers!==false)))continue;
      const mean=baseline.reduce((a,b)=>a+b,0)/11,known=on.filter(v=>v!==null),ratio=(known.reduce((a,b)=>a+b,0)/known.length)/mean;
      factors[i]=clamp(1+.2*(ratio-1),.9,1.07);info[side].adjusted=Math.abs(factors[i]-1)>.001;
    }
    return {info,factors};
  }
  function project(game,pace,now=Date.now()) {
    if(game.sport!=='soccer'||!pace||game.scoreConflict||game.delayed||game.extended||!game.live||!Number.isFinite(game.receivedAt)||now-game.receivedAt>60000)return null;
    const elapsed=game.elapsedMinutes,horizon=MatchdaySports.soccerHorizon(game),{assumedAdded,end,rolling}=horizon;
    if(!Number.isFinite(elapsed)||elapsed<5||!Number.isFinite(end)||end<=elapsed||!Number.isInteger(game.homeScore)||!Number.isInteger(game.awayScore)||game.homeScore+game.awayScore!==game.total||pace.redCardAdjustment?.unavailable)return null;
    const remaining=end-elapsed,prior=game.scoringPrior,history=prior&&[prior.home,prior.away].every(n=>Number.isFinite(n)&&n>=0),expected=history?[prior.home,prior.away]:[1.3,1.2],scores=[game.homeScore,game.awayScore];
    const config=globalThis.MatchdayForecastControls?.get('soccer')||{history:1,pressure:1,possession:1,lineup:1,temperature:1};
    const rates=scores.map((goals,i)=>(goals+expected[i]*config.history/3)/(elapsed+30*config.history));
    const cardHorizon=pace.stoppage?remaining:90-elapsed;
    let goals=pace.redCardAdjustment?[pace.redCardAdjustment.homeRemaining,pace.redCardAdjustment.awayRemaining].map(v=>v*remaining/cardHorizon):rates.map(v=>v*remaining);
    // Accept only fresh same-score observations when the provider reports a score.
    const data=(game.soccerLiveData||[game.soccerEvents,game.soccerStats]).filter(d=>fresh(d,now,360000)&&(!d.observation||d.observation.home===game.homeScore&&d.observation.away===game.awayScore));
    const statData=data.flatMap(d=>Array.isArray(d.parts)?d.parts:[d]).filter(d=>fresh(d,now,360000)&&(!d.observation||d.observation.home===game.homeScore&&d.observation.away===game.awayScore));
    const rows=globalThis.MatchdaySoccerEvents?.pickStats(statData,now)||{},used=[];
    const pair=key=>rows[key]&&!rows[key].stale&&sides.every(s=>Number.isFinite(rows[key][s]));
    const sot=pair('onTarget'),shots=pair('shots'),xg=pair('xg');
    if(xg||sot||shots){
      used.push(xg?'xG':sot&&shots?'shots and on-target shots':sot?'on-target shots':'shots');
      for(let i=0;i<2;i++){
        const side=sides[i],on=sot?rows.onTarget[side]:null,total=shots?rows.shots[side]:null;
        // A bounded pressure proxy, not shot-quality xG; shots and SOT are not
        // counted as independent evidence. Reported xG replaces the proxy.
        const proxy=xg?rows.xg[side]:sot ? .23*on+(shots ? .025*Math.max(0,total-on):0):.07*total;
        const rate=(proxy+expected[i]*config.history/3)/(elapsed+30*config.history),weight=Math.min(.9,(xg ? .45:.35)*config.pressure)*Math.min(1,elapsed/30);
        goals[i]*=1+weight*(clamp(rate/Math.max(rates[i],.002),.5,1.8)-1);
      }
      if(pair('possession')&&Math.abs(rows.possession.home+rows.possession.away-100)<=2){
        used.push('possession');for(let i=0;i<2;i++)goals[i]*=1+clamp((rows.possession[sides[i]]-50)/500,-.04,.04)*config.possession;
      }
    }
    const squad=personnel(game,data,now);
    if(sides.some(s=>squad.info[s]?.adjusted))used.push('confirmed lineup + season player contributions');
    goals=goals.map((v,i)=>clamp(v*(1+(squad.factors[i]-1)*config.lineup),0,12));
    return {projected:game.total+goals[0]+goals[1],homeRemaining:goals[0],awayRemaining:goals[1],probabilities:globalThis.MatchdayForecastControls?.probabilities(outcomes(...scores,...goals),config.temperature)||outcomes(...scores,...goals),used,personnel:squad.info,historical:Boolean(history),minimumEnd:horizon.minimumEnd,assumedAdded,rolling};
  }
  globalThis.MatchdaySoccerModel=Object.freeze({project,outcomes,personnel});
})();
