(() => {
  'use strict';
  if(window.top!==window)return;let timer,last='';
  async function scan(){timer=undefined;const entries=MatchdayATPStreams.collect(document),signature=JSON.stringify(entries);if(!entries.length||signature===last)return;try{const r=await chrome.runtime.sendMessage({type:'matchday:atp-listings',entries});if(r?.ok)last=signature;}catch{}}
  const schedule=()=>{if(!timer)timer=setTimeout(scan,1000);};
  new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true,characterData:true});schedule();
})();
