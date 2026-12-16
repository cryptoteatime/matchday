(() => {
  'use strict';
  if(window!==window.top)return;
  chrome.runtime.onMessage?.addListener((message,sender,respond)=>{
    if(message?.type==='matchday:companion-location'&&sender.id===chrome.runtime.id&&!sender.tab)respond({kalshi:location.origin==='https://kalshi.com'});
  });
  if(location.href!=='https://kalshi.com/#matchday-check')return;
  const panel=document.createElement('section');panel.id='matchday-sidebar-check';panel.setAttribute('aria-label','Matchday sidebar check');
  panel.style.cssText='position:fixed;inset:12px;z-index:2147483647;background:#101014;color:#ddd;padding:20px;overflow:auto;font:14px/1.5 monospace;border:1px solid #555;border-radius:10px';
  const title=document.createElement('h1');title.textContent='Matchday sidebar check';const button=document.createElement('button');button.textContent='Refresh check';const output=document.createElement('pre');output.id='matchday-sidebar-check-result';output.textContent='Checking…';panel.append(title,button,output);document.documentElement.append(panel);
  let busy=false,stopped=false;const expires=Date.now()+300000;
  async function check(){
    if(stopped||busy)return;if(location.href!=='https://kalshi.com/#matchday-check'||Date.now()>expires){stop();return;}
    busy=true;output.textContent=JSON.stringify({ok:false,state:'checking'});let guard;try{const value=await Promise.race([chrome.runtime.sendMessage({type:'matchday:sidebar-check'}),new Promise((_,reject)=>{guard=setTimeout(()=>reject(Error('Check timed out')),5000);})]);if(!stopped)output.textContent=JSON.stringify(value||{ok:false,state:'inspection-unavailable'},null,2);}catch{if(!stopped)output.textContent=JSON.stringify({ok:false,state:'inspection-unavailable'});}finally{clearTimeout(guard);busy=false;}
  }
  const interval=setInterval(check,5000),stop=()=>{stopped=true;clearInterval(interval);output.textContent=JSON.stringify({ok:false,state:'inspection-stopped'});button.disabled=true;};button.addEventListener('click',check);window.addEventListener('pagehide',stop,{once:true});window.addEventListener('hashchange',()=>{stop();panel.remove();},{once:true});check();
})();
