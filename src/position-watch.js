(() => {
  'use strict';
  if(window.top!==window) return;
  let timer,lastSignature='',sentAt=0,candidate,changedSignature='',changedAt=0;
  async function scan() {
    timer=undefined;
    const snapshot=MatchdayTracking.readPositionSnapshot(document,location.href);
    snapshot.eventTickers.sort();
    const now=Date.now(),state=JSON.stringify([location.href,snapshot.eventTickers,snapshot.complete,snapshot.account]);
    if(state!==changedSignature){changedSignature=state;changedAt=now;}
    if(snapshot.complete) {
      if(candidate?.state!==state){candidate={state,since:now};setTimeout(schedule,3100);}
    }else candidate=undefined;
    const complete=Boolean(snapshot.complete&&candidate&&now-candidate.since>=3000);
    if(!snapshot.eventTickers.length&&!complete)return;
    const signature=JSON.stringify([state,complete]);
    if(signature===lastSignature&&now-sentAt<30000)return;
    try {
      const response=await chrome.runtime.sendMessage({type:'matchday:positions',eventTickers:snapshot.eventTickers,complete,account:snapshot.account,evidence:snapshot.evidence,observedAt:changedAt});
      if(response?.ok){lastSignature=signature;sentAt=now;}
    } catch {}
  }
  const schedule=()=>{if(!timer)timer=setTimeout(scan,500);};
  new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['aria-selected','aria-pressed','aria-busy','href','style','data-index']});
  document.addEventListener('input',schedule,true);
  document.addEventListener('change',schedule,true);
  setInterval(schedule,10000);schedule();
})();
