(() => {
  'use strict';
  // Recorder-only candidates. Never used by live cards, total forecasts or orders.
  const finite=Number.isFinite;
  function normal(x){const z=Math.abs(x),t=1/(1+.2316419*z),d=.3989422804014327*Math.exp(-z*z/2),tail=d*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return x>=0?1-tail:tail;}
  function poisson(mean){const p=[Math.exp(-mean)];let sum=p[0];for(let i=1;i<100&&sum<1-1e-12;i++){p[i]=p[i-1]*mean/i;sum+=p[i];}return p.map(v=>v/sum);}
  function estimate(game,pace){
    if(!['hockey','nfl','ncaaf','basketball'].includes(game?.sport)||!game.live||game.paused||game.delayed||game.extended||game.scoreConflict||![game.homeScore,game.awayScore].every(n=>Number.isInteger(n)&&n>=0)||game.homeScore+game.awayScore!==game.total||!finite(pace?.projected)||pace.projected<game.total||!finite(game.remaining)||game.remaining<=0)return null;
    const remaining=pace.projected-game.total,prior=game.scoringPrior,expected=prior&&[prior.home,prior.away].every(n=>finite(n)&&n>=0)?[prior.home,prior.away]:null;
    const weights=[game.homeScore+(expected?.[0]??1),game.awayScore+(expected?.[1]??1)],share=weights[0]/(weights[0]+weights[1]);
    const h=pace.hockeyEstimate,goals=h&&[h.homeRemaining,h.awayRemaining].every(n=>finite(n)&&n>=0)?[h.homeRemaining,h.awayRemaining]:[remaining*share,remaining*(1-share)];
    let home=0,draw=0,away=0;const margin=game.homeScore-game.awayScore;
    if(game.sport==='hockey'){
      if(goals.some(n=>n>30))return null;
      const a=poisson(goals[0]),b=poisson(goals[1]);for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++){const p=a[i]*b[j],d=margin+i-j;if(d>0)home+=p;else if(d<0)away+=p;else draw+=p;}
    }else{
      const variancePerPoint=game.sport==='basketball'?2:6,sd=Math.sqrt(Math.max(.25,remaining*variancePerPoint)),mu=margin+goals[0]-goals[1];
      away=normal((-.5-mu)/sd);home=1-normal((.5-mu)/sd);draw=Math.max(0,1-home-away);
    }
    // Neutral OT split is an explicit candidate assumption, not a live edge.
    // NFL retains a small tie branch; other tracked leagues require a winner.
    const regulationDraw=draw,tieFraction=game.sport==='nfl'?.08:0;home+=regulationDraw*(1-tieFraction)/2;away+=regulationDraw*(1-tieFraction)/2;draw=regulationDraw*tieFraction;
    const sum=home+draw+away;if(!finite(sum)||sum<=0)return null;
    return {version:game.sport==='hockey'?'hockey-winner-shadow-1':game.sport==='basketball'?'nba-winner-shadow-1':'football-winner-shadow-1',scope:'completed-match',researchOnly:true,probabilities:{home:home/sum,draw:draw/sum,away:away/sum},inputs:{remainingSeconds:game.remaining,homeScore:game.homeScore,awayScore:game.awayScore,remainingTotal:remaining,homeRemaining:goals[0],awayRemaining:goals[1],historyUsed:!!expected,method:game.sport==='hockey'?'independent-poisson':'compound-points-normal',variancePerPoint:game.sport==='hockey'?null:game.sport==='basketball'?2:6,overtimeSplit:'neutral',tieFraction}};
  }
  globalThis.MatchdayWinnerResearch=Object.freeze({estimate});
})();
