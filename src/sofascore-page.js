(() => {
 'use strict';let timer,busy=false,stopped=false,last='';
 async function scan(confirm){if(stopped)return;const raw=MatchdaySofascore.collect(document,location.href);if(!raw)return;const signature=JSON.stringify({identity:raw.identity,live:raw.live,phase:raw.phase,period:raw.period,stats:raw.stats,players:raw.players,lineups:raw.lineups});if(signature===last&&typeof confirm!=='string')return;try{const r=await chrome.runtime.sendMessage({type:'matchday:sofa-page',data:raw,nonce:typeof confirm==='string'?confirm:undefined});if(r?.ok)last=signature;}catch{stopped=true;observer.disconnect();}}
 const observer=new MutationObserver(()=>{if(!timer)timer=setTimeout(()=>{timer=null;scan();},1000);});observer.observe(document,{childList:true,subtree:true,characterData:true});window.addEventListener('hashchange',scan);scan();
 chrome.runtime.onMessage.addListener((m,sender)=>{
  if(m?.type!=='matchday:sofa-probe'||sender.id!==chrome.runtime.id||sender.tab||typeof m.nonce!=='string'||busy)return;
  busy=true;(async()=>{
   const until=Date.now()+15000,wait=()=>new Promise(r=>setTimeout(r,300));let lease=0;
   const allowed=async(force=false)=>{if(!force&&Date.now()<lease)return true;const r=await chrome.runtime.sendMessage({type:'matchday:sofa-permit',nonce:m.nonce});lease=r?.ok?Date.now()+1000:0;return Boolean(r?.ok);};if(!await allowed(true))return;
   const tab=name=>Array.from(document.querySelectorAll('[role="tab"]')).find(e=>e.textContent.trim()===name),activate=e=>(e?.querySelector('a[href^="#"]')||e)?.click();
   if(m.kind==='directory'){
    if(!MatchdaySofascore.directoryUrl(location.href))return;
    const rows=new Map(),read=()=>{for(const r of MatchdaySofascore.directory(document,location.href)?.rows||[])rows.set(r.url,r);};
    while(Date.now()<until&&await allowed()&&!document.querySelector('main a[data-id][href*="/football/match/"], main button[aria-labelledby][aria-expanded]'))await wait();if(!await allowed(true))return;read();
    const live=Array.from(document.querySelectorAll('main button')).find(e=>/^Live \(\d+\)$/.test(e.textContent.trim()));if(live&&live.getAttribute('aria-pressed')!=='true'&&await allowed(true))live.click();
    // Only league disclosures labelled by a football tournament link. Never
    // click calendar/profile/favourite controls or collapse an open league.
    const expanded=new Set();let quiet=0;
    // Background renderer timers can be clamped past this job's deadline.
    // Permission round-trips yield to rendering without timer-based sleeps.
    while(Date.now()<until&&await allowed(true)){
     const buttons=Array.from(document.querySelectorAll('main button[aria-expanded="false"][aria-labelledby]')).filter(e=>{const label=document.getElementById(e.getAttribute('aria-labelledby'));return label?.closest('a[href^="/football/tournament/"]')&&!expanded.has(e);});
     if(!buttons.length){if(++quiet>=6)break;read();continue;}quiet=0;
     for(const e of buttons.slice(0,20)){if(Date.now()>=until||!await allowed(true))break;if(!e.isConnected||e.getAttribute('aria-expanded')!=='false')continue;expanded.add(e);e.click();read();}
     read();if(expanded.size>=200)break;
    }
    if(await allowed()){const leagues=Array.from(document.querySelectorAll('main button[aria-expanded][aria-labelledby]')).filter(e=>document.getElementById(e.getAttribute('aria-labelledby'))?.closest('a[href^="/football/tournament/"]'));await chrome.runtime.sendMessage({type:'matchday:sofa-lookup',nonce:m.nonce,data:{at:Date.now(),rows:[...rows.values()].slice(0,600),view:{expanded:leagues.filter(e=>e.getAttribute('aria-expanded')==='true').length,collapsed:leagues.filter(e=>e.getAttribute('aria-expanded')==='false').length,live:live?.getAttribute('aria-pressed')==='true'}}});}return;
   }
   let metadata;while(Date.now()<until-6000&&await allowed()&&!(metadata=MatchdaySofascore.describe(document,location.href)))await wait();if(!metadata||!await allowed())return;
   const linked=await chrome.runtime.sendMessage({type:'matchday:sofa-lookup',nonce:m.nonce,data:metadata});if(!linked?.ok||Date.now()<metadata.identity.start)return;
   if(await allowed(true))await scan(m.nonce);
   if(await allowed(true))activate(tab('Statistics'));
   while(Date.now()<until-5000&&await allowed()&&!MatchdaySofascore.collect(document,location.href)?.stats){const stats=MatchdaySofascore.pane(document,'statistics'),all=Array.from(stats?.querySelectorAll('[role="tab"]')||[]).find(n=>n.textContent.trim()==='All');if(all&&all.getAttribute('aria-selected')!=='true'&&await allowed(true))all.click();await wait();}
   if(await allowed())await scan();
   if(await allowed(true))activate(tab('Lineups'));
   const lineupUntil=Math.min(until-2000,Date.now()+2000);while(Date.now()<lineupUntil&&await allowed()&&!MatchdaySofascore.collect(document,location.href)?.lineups)await wait();
   if(await allowed())await scan();if(await allowed(true))activate(tab('Player stats'));
   while(Date.now()<until&&await allowed()&&!document.querySelector('table'))await wait();if(await allowed(true)){await scan();if(await allowed(true))activate(tab('Statistics'));await scan();}
  })().catch(()=>{}).finally(()=>{busy=false;chrome.runtime.sendMessage({type:'matchday:sofa-done',nonce:m.nonce}).catch(()=>{});});
 });
})();
