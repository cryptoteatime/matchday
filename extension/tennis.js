(() => {
  'use strict';
  const formats = [
    {id:'three',label:'Best of 3',sets:2,tiebreak:7,noAd:false},
    {id:'major-three',label:'Major best of 3',sets:2,tiebreak:10,noAd:false},
    {id:'five',label:'Best of 5 · final TB 10',sets:3,tiebreak:10,noAd:false},
    {id:'match',label:'3 sets · deciding match TB',sets:2,matchTB:true,noAd:false},
    {id:'doubles',label:'Doubles · match TB · no-ad',sets:2,matchTB:true,noAd:true}
  ];
  const integer = x => x !== null && x !== undefined && String(x).trim() !== '' && Number.isInteger(Number(x)) && Number(x)>=0 ? Number(x) : null;
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  function detectFormat(m,d={}) {
    const meta=m.details||{},tour=String(meta.tour||'').replace(/_/g,' ').trim();
    const name=String(meta.tournament_name||''),round=String(meta.round||'');
    const all=[tour,name,round].join(' ');
    if(/next\s*gen|exhibition|\bUTS\b|laver|united cup|davis|billie|junior|wheelchair|short set/i.test(all)) return null;
    const doubles=m.type==='tennis_tournament_doubles',qual=/qual/i.test(round);
    const major=/australian open|roland garros|french open|wimbledon|\bus open\b/i.test(name);
    let id=null;
    if(major) {
      if(doubles||qual||!round) return null;
      if(/^(men|male)$/i.test(meta.gender||'')) id='five';
      if(/^(women|female)$/i.test(meta.gender||'')) id='major-three';
    } else if(/^(ATP|WTA)(?: Challenger| 125)?$/i.test(tour)) id=doubles?'doubles':'three';
    else if(/^ITF$/i.test(tour)||/^[MW](15|25|35|50|75|100)\b/i.test(name)) {
      if(doubles) id='doubles';
      else if(!round) return null;
      else if(!qual) id='three';
      else if(/^men$/i.test(meta.gender||'')||/^M\d/i.test(name)) id='match';
      else if(/^W(15|35)\b/i.test(name)) id='match';
      else if(/^W(50|75|100)\b/i.test(name)) id='three';
    }
    const known=integer(d.best_of_sets??meta.best_of_sets);
    const format=formats.find(f=>f.id===id);
    if(known!==null&&format&&known!==format.sets*2-1) return null;
    return id;
  }
  function board(m,d,prior=null) {
    if (!/^tennis_tournament_(singles|doubles)$/.test(m.type)) return null;
    const ids=[m.details?.first_competitor_id,m.details?.second_competitor_id];
    if (!ids[0] || !ids[1] || ids[0]===ids[1]) return null;
    const order=ids.map(id=>id===d.competitor1_id?1:id===d.competitor2_id?2:null);
    const server=ids.indexOf(d.server);
    if(order.includes(null)||order[0]===order[1]||server<0&&d.server) return null;
    const sets=order.map(n=>integer(d[`competitor${n}_overall_score`]));
    const completed=integer(d.completed_rounds);
    if(sets.includes(null)||completed===null||sets[0]+sets[1]!==completed) return null;
    const current=/^(\d+)(?:st|nd|rd|th)_set$/.exec(d.match_status||'');
    if(current && +current[1]!==completed+1) return null;
    const games=order.map(n=>integer(d[`competitor${n}_round_scores`]?.[completed]?.score));
    if(games.includes(null)||games.some(x=>x>6)||((Math.max(...games)>=6)&&Math.abs(games[0]-games[1])>=2)) return null;
    const points=order.map(n=>{
      if(d.advantage && [d[`competitor${n}_id`],`competitor${n}`].includes(d.advantage)) return 'AD';
      const x=d[`competitor${n}_current_round_score`];
      return /^(AD|A)$/i.test(String(x))?'AD':integer(x);
    });
    if(points.includes(null)) return null;
    const stats=order.map(n=>d[`competitor${n}_statistics`]||{});
    const counts=stats.map(s=>({won:integer(s.service_points_won),lost:integer(s.service_points_lost),points:integer(s.points_won),last10:integer(s.points_won_from_last_10)}));
    const names=String(m.title).split(/\s+vs\.?\s+/i);
    const bestOf=integer(d.best_of_sets ?? m.details?.best_of_sets);
    const result={id:m.id,sets,games,points,server:server<0?null:server,counts,names:names.length===2?names:['First player','Second player'],doubles:m.type.endsWith('doubles'),bestOf:[3,5].includes(bestOf)?bestOf:null,format:detectFormat(m,d)};
    result.prior=prior;
    result.signature=JSON.stringify([ids,sets,games,points,server,counts]);
    return result;
  }
  function gameChance(p,a,b,noAd=false) {
    if(a>=4&&a-b>=2) return 1;
    if(b>=4&&b-a>=2) return 0;
    if(a>=3&&b>=3) {
      if(noAd) return p;
      const deuce=p*p/(p*p+(1-p)*(1-p));
      return a===b?deuce:a>b?p+(1-p)*deuce:p*deuce;
    }
    return p*gameChance(p,a+1,b,noAd)+(1-p)*gameChance(p,a,b+1,noAd);
  }
  function randomFor(id) {
    let seed=2166136261;
    for(const c of id) seed=Math.imul(seed^c.charCodeAt(0),16777619);
    return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  }
  function estimate(b,formatId,iterations=4000) {
    if(b.server===null){
      const a=estimate({...b,server:0},formatId,Math.ceil(iterations/2)),c=estimate({...b,server:1},formatId,Math.ceil(iterations/2));
      if(a.unavailable||c.unavailable)return a.unavailable?a:c;
      return {...a,probability:(a.probability+c.probability)/2,serverUnknown:true};
    }
    const defaultId=b.format;
    const format=formats.find(f=>f.id===formatId)||formats.find(f=>f.id===defaultId);
    if(!format) return {unavailable:'Estimate unavailable'};
    if(b.sets.some(x=>x>=format.sets)) return {unavailable:'Check match format',format:format.id};
    const deciding=b.sets.every(x=>x===format.sets-1);
    const matchTB=Boolean(format.matchTB&&deciding);
    const inTB=matchTB||b.games.every(x=>x===6);
    const standardPoints=x=>x==='AD'?4:({0:0,15:1,30:2,40:3})[x];
    const points=inTB?b.points.map(integer):b.points.map(standardPoints);
    if(points.some(x=>x===undefined||x===null)||(!inTB && (points.every(x=>x===4)||(points.includes(4)&&(!points.includes(3)||format.noAd))))) return {unavailable:'Waiting for consistent score',format:format.id};
    const currentTarget=matchTB?10:deciding?format.tiebreak:7;
    if(inTB&&Math.max(...points)>=currentTarget&&Math.abs(points[0]-points[1])>=2) return {unavailable:'Waiting for consistent score',format:format.id};
    const config=globalThis.MatchdayForecastControls?.get('tennis')||{history:1,priorPoints:20,temperature:1};
    const prior=b.prior?.serve?.length===2&&b.prior.serve.every(p=>Number.isFinite(p)&&p>=.55&&p<=.65)?(config.history===1?b.prior.serve:b.prior.serve.map(p=>.6+(p-.6)*config.history)):[.6,.6];
    const serve=b.counts.map((c,i)=>c.won!==null&&c.lost!==null?clamp((c.won+prior[i]*config.priorPoints)/(c.won+c.lost+config.priorPoints),.35,.85):prior[i]);
    const sample=b.counts.reduce((sum,c)=>sum+(c.won!==null&&c.lost!==null?c.won+c.lost:0),0);
    const random=randomFor(b.id+format.id);
    const chanceGame=(server,a=0,c=0)=>gameChance(server===0?serve[0]:1-serve[1],a,c,format.noAd);
    const futureGames=[chanceGame(0),chanceGame(1)];
    const tie=(server,a,c,target)=>{
      const offset=n=>Math.floor((n+1)/2)%2;
      const first=server^offset(a+c);
      for(let i=0;i<240;i++) {
        if(Math.max(a,c)>=target&&Math.abs(a-c)>=2) return {winner:a>c?0:1,next:first^1};
        const s=first^offset(a+c);
        if(random()<(s===0?serve[0]:1-serve[1])) a++; else c++;
      }
      return null;
    };
    let wins=0;
    for(let trial=0;trial<iterations;trial++) {
      let sets=[...b.sets],games=[...b.games],server=b.server,initial=true,complete=false;
      for(let step=0;step<120;step++) {
        const deciding=sets.every(x=>x===format.sets-1);
        const match=Boolean(format.matchTB&&deciding);
        let setWinner=null;
        if(match||games.every(x=>x===6)) {
          const target=match?10:deciding?format.tiebreak:7;
          const t=tie(server,initial?points[0]:0,initial?points[1]:0,target);
          if(!t) return {unavailable:'Score not supported',format:format.id};
          setWinner=t.winner;server=t.next;
        } else {
          const p=initial?chanceGame(server,points[0],points[1]):futureGames[server];
          games[random()<p?0:1]++;server^=1;
          if(Math.max(...games)>=6&&Math.abs(games[0]-games[1])>=2) setWinner=games[0]>games[1]?0:1;
        }
        initial=false;
        if(setWinner!==null) {
          sets[setWinner]++;
          if(sets[setWinner]===format.sets){wins+=setWinner===0?1:0;complete=true;break;}
          games=[0,0];
        }
      }
      if(!complete) return {unavailable:'Score not supported',format:format.id};
    }
    const limited=b.counts.some(c=>c.won===null||c.lost===null||c.won+c.lost<20);
    return {probability:globalThis.MatchdayForecastControls?.probability(wins/iterations,config.temperature)??wins/iterations,format:format.id,sample,limited,serve,historical:Boolean(b.prior),historyBasis:b.prior?.basis,...(globalThis.MatchdayForecastControls?.custom('tennis')?{version:MatchdayForecastControls.version('tennis-1','tennis'),forecastSettings:{...config}}:{})};
  }
  function track(history,game,b,formatId,now=Date.now()) {
    if(!game.live&&!game.paused)return {unavailable:'Match is not live'};
    if(game.delayed)return {unavailable:'Score feed delayed'};
    const paused=game.paused===true||/paused/i.test(game.stage);
    if(!b){
      const previous=history[game.id];
      if(previous?.model&&Number.isFinite(previous.model.probability)&&now-previous.validAt<=90000)return {...previous.model,at:now,names:previous.names,scoreAt:previous.changedAt,transition:true,paused};
      return {unavailable:'Waiting for a complete score'};
    }
    let row=history[game.id];
    const formatKey=globalThis.MatchdayForecastControls?.version(formatId||b.format||'unknown','tennis')||(formatId||b.format||'unknown');
    const corrected=row?.samples?.at(-1)?.points?.some((x,i)=>x!==null&&b.counts[i].points!==null&&b.counts[i].points<x);
    if(!row||!Array.isArray(row.samples)||row.formatKey!==formatKey||corrected){row={formatKey,signature:'',changedAt:now,seenAt:now,samples:[]};history[game.id]=row;}
    const priorKey=JSON.stringify(b.prior||null);
    if(row.priorKey!==priorKey)row.samples=[];
    if(row.signature!==b.signature||row.priorKey!==priorKey||!row.model) {
      const candidate=estimate(b,formatId);
      if(candidate.unavailable){
        if(Number.isFinite(row.model?.probability)&&now-row.validAt<=90000)return {...row.model,at:now,names:row.names,scoreAt:row.changedAt,transition:true,paused};
        return candidate;
      }
      if(row.signature!==b.signature)row.changedAt=now;
      row.signature=b.signature;row.priorKey=priorKey;row.model=candidate;
    }
    row.seenAt=now;row.validAt=now;row.names=b.names;
    row.samples=row.samples.filter(s=>Number.isFinite(s.at)&&now-s.at<=1800000).slice(-60);
    history[game.id]=row;
    const result=row.model;
    if(!result||result.unavailable) return result||{unavailable:'Estimate unavailable'};
    if(paused||now-row.changedAt>=180000)return {...result,at:now,scoreAt:row.changedAt,names:b.names,paused,staleScore:!paused};
    if(!row.samples.length||now-row.samples.at(-1).at>=25000) row.samples.push({at:now,p:result.probability,points:b.counts.map(c=>c.points)});
    const old=[...row.samples].reverse().find(s=>s.at<=now-300000)||row.samples[0];
    const age=now-old.at;
    const trend=age>=60000 ? {change:result.probability-old.p,minutes:Math.max(1,Math.round(age/60000))} : null;
    const last10=b.counts.map(c=>c.last10);
    return {...result,at:now,names:b.names,trend,last10:last10.every(x=>x!==null)&&last10[0]+last10[1]===10?last10:null,watching:row.samples.length<2,feedTimeUnknown:game.feedTimeUnknown};
  }
  function liveStats(m,d,now=Date.now()) {
    const ids=[m.details?.first_competitor_id,m.details?.second_competitor_id],order=ids.map(id=>id&&id===d.competitor1_id?1:id&&id===d.competitor2_id?2:null);
    if(order.includes(null)||order[0]===order[1])return null;
    const stats=order.map(n=>d[`competitor${n}_statistics`]||{});
    if(!stats.some(s=>['service_points_won','service_points_lost','aces','double_faults','breakpoints_won','total_breakpoints','points_won_from_last_10'].some(k=>integer(s[k])!==null)))return null;
    const count=(s,k)=>integer(s[k]);
    return {at:now,source:'Kalshi match statistics',players:stats.map((s,i)=>{
      const won=count(s,'service_points_won'),lost=count(s,'service_points_lost'),opp=stats[1-i],ow=count(opp,'service_points_won'),ol=count(opp,'service_points_lost');
      return {service:won!==null&&lost!==null&&won+lost>0?won/(won+lost):null,return:ow!==null&&ol!==null&&ow+ol>0?ol/(ow+ol):null,aces:count(s,'aces'),doubleFaults:count(s,'double_faults'),breaks:count(s,'breakpoints_won'),breakChances:count(s,'total_breakpoints'),last10:count(s,'points_won_from_last_10')};
    })};
  }
  globalThis.MatchdayTennis=Object.freeze({formats,detectFormat,board,gameChance,estimate,track,liveStats});
})();
