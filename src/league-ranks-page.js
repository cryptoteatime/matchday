(() => {
  'use strict';
  if(window!==window.top)return;
  let route='',data,next=0,timer,flight;
  const identity=n=>globalThis.MatchdayContext?.identity(n);
  function restore(){for(const e of document.querySelectorAll('[data-matchday-ranked-heading]'))e.remove();for(const e of document.querySelectorAll('[data-matchday-rank-original]'))e.removeAttribute('data-matchday-rank-original');}
  function render(){
    if(!data||Date.now()-data.at>=6*3600000){restore();return;}
    for(const heading of document.querySelectorAll('h1'))for(const original of heading.querySelectorAll('span')){
      if(original.closest('[data-matchday-ranked-heading]')||original.children.length)continue;
      const parts=original.textContent.split(/(\s+(?:vs\.?|at|@)\s+)/i);if(parts.length!==3)continue;
      const sides=[parts[0],parts[2]].map(n=>data.teams.filter(t=>t&&identity(t.name)===identity(n)));if(sides.some(rows=>rows.length>1)||!sides.some(rows=>rows.length===1))continue;
      const sig=JSON.stringify([original.textContent,data]);let owned=heading.querySelector('[data-matchday-ranked-heading]');if(owned?.dataset.signature===sig&&original.hasAttribute('data-matchday-rank-original'))continue;
      owned?.remove();owned=document.createElement('span');owned.dataset.matchdayRankedHeading='';owned.dataset.signature=sig;
      for(let i=0;i<2;i++){if(i)owned.append(document.createTextNode(parts[1]));owned.append(document.createTextNode(parts[i*2]));const t=sides[i][0];if(!t||!Number.isInteger(t.rank))continue;const badge=document.createElement('small');badge.className='matchday-league-rank';badge.textContent='#'+t.rank;badge.title=`${t.league||data.league}${t.conference?' · '+t.conference.name+' conference #'+t.conference.rank:''}${t.division?' · '+t.division.name+' division #'+t.division.rank:''} · ${t.points} pts · ${t.played} played · ${data.source||'ESPN'}`;owned.append(badge);}
      original.setAttribute('data-matchday-rank-original','');original.after(owned);
    }
  }
  async function check(){
    timer=undefined;const path=location.pathname;
    if(path!==route){route=path;data=undefined;next=0;restore();}
    if(!path.startsWith('/markets/')||![...document.querySelectorAll('h1')].some(h=>/\s(?:vs\.?|at|@)\s/i.test(h.textContent)))return;
    if(Date.now()>=next&&!flight){
      const requested=route;next=Date.now()+30000;
      flight=Promise.resolve(chrome.runtime.sendMessage({type:'matchday:page-ranks'})).then(r=>{if(route!==requested)return;if(r?.ok&&Number.isFinite(r.ranks?.at)&&r.ranks.at<=Date.now()&&Array.isArray(r.ranks.teams)&&r.ranks.teams.length===2&&r.ranks.teams.every(t=>t===null||typeof t.name==='string'&&Number.isInteger(t.rank)&&t.rank>0&&Number.isFinite(t.points)&&Number.isInteger(t.played))){data=r.ranks;next=data.at+6*3600000;}render();}).catch(()=>{}).finally(()=>{flight=undefined;});
    }else render();
  }
  const schedule=()=>{if(!timer)timer=setTimeout(check,250);};
  new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true,characterData:true});window.addEventListener('popstate',schedule);schedule();
})();
