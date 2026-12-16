(() => {
  'use strict';
  if(window!==window.top)return;
  let route=null;
  function check(){
    const path=location.pathname;if(path===route)return;
    document.getElementById('matchday-saudi-warning')?.remove();
    if(!globalThis.MatchdaySoccerCaution?.saudiPath(path)){route=path;return;}
    const parent=document.body||document.documentElement;if(!parent)return;route=path;
    const dialog=document.createElement('dialog');dialog.id='matchday-saudi-warning';dialog.setAttribute('aria-labelledby','matchday-saudi-warning-title');
    const title=document.createElement('h2');title.id='matchday-saudi-warning-title';title.textContent='WARNING: SAUDI LEAGUE';
    const note=document.createElement('p');note.textContent='Keep stakes small.';
    const button=document.createElement('button');button.type='button';button.textContent='Got it';button.autofocus=true;
    button.addEventListener('click',()=>{dialog.close?.();dialog.remove();});dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.append(title,note,button);parent.append(dialog);try{dialog.showModal();}catch{dialog.setAttribute('open','');}button.focus({preventScroll:true});
  }
  // Price/DOM changes on the same route never reopen a dismissed warning.
  new MutationObserver(()=>{if(location.pathname!==route)check();}).observe(document,{childList:true,subtree:true});
  window.addEventListener('popstate',check);window.addEventListener('pageshow',event=>{if(event.persisted)route=null;check();});check();
})();
