(() => {
  MatchdayFifteenBridge.document({chrome});
  const worker=new Worker('monitor-worker.js');let busy=false;
  worker.onmessage=async event=>{if(event.data!=='tick'||busy)return;busy=true;try{await chrome.runtime.sendMessage({type:'matchday:monitor-tick'});}catch{}finally{busy=false;}};
})();
