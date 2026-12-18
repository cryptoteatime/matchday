(() => {
 'use strict';let timer,busy=false,stopped=false,last='',lastRanks='';
 async function scan(confirm){if(stopped)return;try{
  const raw=MatchdaySofascore.collect(document,location.href),ranks=globalThis.MatchdaySofaStandings?.collect(document,location.href);
  if(raw){const signature=JSON.stringify({identity:raw.identity,live:raw.live,phase:raw.phase,period:raw.period,stats:raw.stats,players:raw.players,lineups:raw.lineups});if(signature!==last||typeof confirm==='string'){const r=await chrome.runtime.sendMessage({type:'matchday:sofa-page',data:raw,nonce:typeof confirm==='string'?confirm:undefined});if(r?.ok)last=signature;}}
  if(ranks){const signature=JSON.stringify({...ranks,at:0});if(signature!==lastRanks){const r=await chrome.runtime.sendMessage({type:'matchday:sofa-standings',data:ranks});if(r?.ok)lastRanks=signature;}}
 }catch{stopped=true;observer.disconnect();}}
 const observer=new MutationObserver(()=>{if(!timer)timer=setTimeout(()=>{timer=null;scan();},1000);});observer.observe(document,{childList:true,subtree:true,characterData:true});window.addEventListener('hashchange',()=>scan());scan();
 const probe=(m,sender)=>{
  if(m?.type!=='matchday:sofa-probe'||sender.id!==chrome.runtime.id||sender.tab||typeof m.nonce!=='string'||busy)return;
  busy=true;(async()=>{
   const progress=stage=>chrome.runtime.sendMessage({type:'matchday:sofa-progress',nonce:m.nonce,stage}).catch(()=>{});await progress('started');
   const until=Date.now()+15000;let lease=0,passes=0;
   const allowed=async(force=false)=>{if(Date.now()>=until||passes++>2000)return false;if(!force&&Date.now()<lease)return true;const r=await chrome.runtime.sendMessage({type:'matchday:sofa-permit',nonce:m.nonce});lease=r?.ok?Date.now()+1000:0;return Boolean(r?.ok);};
   // IPC yields work in minimized tabs, where setTimeout can be clamped past
   // the whole probe deadline. Every action still requires the owned lease.
   const wait=async()=>{if(Date.now()>=until||passes++>2000)return false;const r=await chrome.runtime.sendMessage({type:'matchday:sofa-permit',nonce:m.nonce,wait:true});lease=r?.ok?Date.now()+1000:0;return Boolean(r?.ok);},tab=name=>Array.from(document.querySelectorAll('[role="tab"]')).find(e=>e.textContent.trim()===name),activate=e=>(e?.querySelector('a[href^="#"]')||e)?.click();
   if(!await allowed(true))return;await progress('permitted');
   if(m.kind==='club-fixtures'){
    let found=[];while(await wait()){
     const table=MatchdaySofascore.teamFixtures(document,location.href,m.target?.club),names=m.target?.title?.split(/\s+(?:vs\.?|at|@)\s+/i);if(!table||names?.length!==2)continue;
     const rows=table.rows.filter(r=>!r.inactive&&MatchdaySofascore.sameClub(names[0],r.home)&&MatchdaySofascore.sameClub(names[1],r.away)),live=rows.filter(r=>r.live);found=live.length?live:rows;if(found.length)break;
    }
    if(await allowed(true))await chrome.runtime.sendMessage({type:'matchday:sofa-lookup',nonce:m.nonce,data:{at:Date.now(),rows:found.map(({url,home,away})=>({url,home,away}))}});return;
   }
   if(m.kind==='team'){
    if(globalThis.MatchdaySofaStandings?.teamUrl(location.href)!==m.target?.url)return;
    let value;while(await wait()){
     const control=tab('Standings');if(control&&control.getAttribute('aria-selected')!=='true'&&await allowed(true))activate(control);
     const panel=MatchdaySofascore.pane(document,'standings'),all=panel?.querySelector('[role="tab"][id$="-tab-total"]');if(all&&all.getAttribute('aria-selected')!=='true'&&await allowed(true))all.click();
     value=MatchdaySofaStandings.collectTeam(document,location.href);if(value)break;
    }
    if(value&&await allowed(true))await chrome.runtime.sendMessage({type:'matchday:sofa-club',nonce:m.nonce,data:value});return;
   }
   if(m.kind==='search'){
    if(!MatchdaySofascore.directoryUrl(location.href)||typeof m.target?.title!=='string'||m.target.title.length>240)return;
    const search=document.querySelector('button[aria-label="Search Sofascore"]');if(!search||!await allowed(true))return;search.click();await progress('search-open');
    let input;while(await wait()&&!(input=document.querySelector('input[placeholder="Search matches, competitions, teams, players, and more"]'))){}
    if(!input||!await allowed(true))return;const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set,names=m.target.title.split(/\s+(?:vs\.?|at|@)\s+/i);if(names.length!==2)return;
    let found=[],teamPages=[];for(const query of MatchdaySofascore.searchQueries(m.target.title)){
     if(!await allowed(true))break;setter.call(input,query);input.dispatchEvent(new Event('input',{bubbles:true}));await progress('search-input');
     const queryEnd=Math.min(until-500,Date.now()+4000);while(Date.now()<queryEnd&&await wait()){
      const rows=MatchdaySofascore.searchResults(document,location.href).filter(r=>MatchdaySofascore.sameClub(names[0],r.home)&&MatchdaySofascore.sameClub(names[1],r.away));
      for(const t of MatchdaySofascore.searchTeams(document,location.href))if(names.some(n=>MatchdaySofascore.sameClub(n,t.name))&&!teamPages.some(r=>r.url===t.url))teamPages.push(t);
      const today=rows.filter(r=>r.today);found=today.length?today:rows.slice(0,1);if(found.length===1)break;
     }
     if(found.length===1||teamPages.length)break;
    }
    await progress('search-results');if(await allowed(true))await chrome.runtime.sendMessage({type:'matchday:sofa-lookup',nonce:m.nonce,data:{at:Date.now(),rows:found.map(({url,home,away})=>({url,home,away})),...(!found.length?{teamPages:teamPages.slice(0,2)}:{})}});
    if(await allowed(true))input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}));return;
   }
   if(m.kind==='directory'){
    if(!MatchdaySofascore.directoryUrl(location.href))return;
    const rows=new Map(),read=()=>{for(const r of MatchdaySofascore.directory(document,location.href)?.rows||[])rows.set(r.url,r);};
    while(await wait()&&!document.querySelector('main a[data-id][href*="/football/match/"], main button[aria-labelledby][aria-expanded]')){}if(!await allowed(true))return;read();
    const live=Array.from(document.querySelectorAll('main button')).find(e=>/^Live \(\d+\)$/.test(e.textContent.trim()));if(live&&live.getAttribute('aria-pressed')!=='true'&&await allowed(true))live.click();
    const expanded=new Set();let quiet=0;while(await wait()){
     const buttons=Array.from(document.querySelectorAll('main button[aria-expanded="false"][aria-labelledby]')).filter(e=>{const label=document.getElementById(e.getAttribute('aria-labelledby'));return label?.closest('a[href^="/football/tournament/"]')&&!expanded.has(e);});
     if(!buttons.length){if(++quiet>=6)break;read();continue;}quiet=0;
     for(const e of buttons.slice(0,20)){if(!await allowed(true))break;if(!e.isConnected||e.getAttribute('aria-expanded')!=='false')continue;expanded.add(e);e.click();read();}read();if(expanded.size>=200)break;
    }
    if(await allowed()){const leagues=Array.from(document.querySelectorAll('main button[aria-expanded][aria-labelledby]')).filter(e=>document.getElementById(e.getAttribute('aria-labelledby'))?.closest('a[href^="/football/tournament/"]'));await chrome.runtime.sendMessage({type:'matchday:sofa-lookup',nonce:m.nonce,data:{at:Date.now(),rows:[...rows.values()].slice(0,600),view:{expanded:leagues.filter(e=>e.getAttribute('aria-expanded')==='true').length,collapsed:leagues.filter(e=>e.getAttribute('aria-expanded')==='false').length,live:live?.getAttribute('aria-pressed')==='true'}}});}return;
   }
   let metadata;while(await wait()&&!(metadata=MatchdaySofascore.describe(document,location.href))){}if(!metadata||!await allowed(true))return;
   await progress('metadata');const linked=await chrome.runtime.sendMessage({type:'matchday:sofa-lookup',nonce:m.nonce,data:metadata});if(!linked?.ok){await progress('identity-rejected');return;}
   if(await allowed(true))await scan(m.nonce);
   for(const name of ['Standings','Statistics','Lineups','Player stats']){
    if(!await allowed(true))break;const control=tab(name);if(!control)continue;await progress(name);activate(control);let ready=false;const stageEnd=Math.min(until,Date.now()+2500);let step=0;
    while(Date.now()<stageEnd&&step++<160&&await wait()){
     if(name==='Standings'){const panel=MatchdaySofascore.pane(document,'standings'),all=panel?.querySelector('[role="tab"][id$="-tab-total"]');if(all&&all.getAttribute('aria-selected')!=='true'&&await allowed(true))all.click();ready=!!globalThis.MatchdaySofaStandings?.collect(document,location.href);}
     else if(name==='Statistics'){const panel=MatchdaySofascore.pane(document,'statistics'),all=Array.from(panel?.querySelectorAll('[role="tab"]')||[]).find(n=>n.textContent.trim()==='All');if(all&&all.getAttribute('aria-selected')!=='true'&&await allowed(true))all.click();ready=!!MatchdaySofascore.collect(document,location.href)?.stats;}
     else if(name==='Lineups')ready=!!MatchdaySofascore.collect(document,location.href)?.lineups;
     else ready=!!MatchdaySofascore.collect(document,location.href)?.players;
     if(ready)break;
    }
    if(await allowed(true))await scan();
   }
   if(await allowed(true))activate(tab('Statistics'));if(await allowed(true))await scan();
  })().catch(error=>chrome.runtime.sendMessage({type:'matchday:sofa-progress',nonce:m.nonce,stage:['ReferenceError','TypeError'].includes(error?.name)?error.name:'Error'}).catch(()=>{})).finally(()=>{busy=false;chrome.runtime.sendMessage({type:'matchday:sofa-done',nonce:m.nonce}).catch(()=>{});});
 };
 chrome.runtime.onMessage.addListener(probe);
 // On a new/reloaded document the first dispatch may precede document_idle.
 // Ready is accepted only for the exact owned tab and unexpired current job.
 chrome.runtime.sendMessage({type:'matchday:sofa-ready'}).then(r=>{if(r?.job)probe(r.job,{id:chrome.runtime.id});}).catch(()=>{});
})();
