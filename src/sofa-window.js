(() => {
  'use strict';
  const KEY='matchdaySofaWindow',HUB='https://www.sofascore.com/football',LIMIT=12,LEGACY_LOGO='https://www.sofascore.com/static/images/apple-icon-180x180.png';
  // One owned, minimized source window: one directory hub and reusable match
  // tabs. Never adopt, move, navigate or close a user's working tab/window.
  function create({storage,tabs,windows,runtime,now=Date.now,nonce=()=>crypto.randomUUID(),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),key=KEY}){
    const version=runtime?.getManifest?.().version||null;
    let host=null,queue=Promise.resolve(),retryAt=0,handoffAt=0,unavailable=false;
    const sourcePage=u=>MatchdaySofascore.url(u)||globalThis.MatchdaySofaStandings?.teamUrl(u);
    const validPage=p=>Number.isInteger(p?.tabId)&&typeof p.expected==='string'&&(MatchdaySofascore.directoryUrl(p.expected)||sourcePage(p.expected));
    const ready=storage.get(key).then(async v=>{const s=v[key];if(![1,2].includes(s?.schema))return;retryAt=Number.isFinite(s.retryAt)?s.retryAt:0;handoffAt=Number.isFinite(s.handoffAt)?s.handoffAt:0;const h=s.host;if(!Number.isInteger(h?.windowId)||typeof h.token!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(h.token))return;
      if(s.schema===1&&h.idleUrl===LEGACY_LOGO+'#matchday-'+h.token){try{const w=await windows.get(h.windowId,{populate:true}),t=await tabs.get(h.tabId);if(w.type==='popup'&&!w.incognito&&w.tabs?.length===1&&w.tabs[0].id===h.tabId&&t.windowId===h.windowId&&t.url===h.idleUrl){await windows.remove(h.windowId);retryAt=0;await save();}}catch(error){if(!/No window with id|Invalid window ID|not found|closed/i.test(error?.message||''))throw error;}return;}
      const pages=s.schema===1?[h]:h.pages;if(!Array.isArray(pages)||!pages.length||pages.length>LIMIT+1||!pages.every(validPage)||new Set(pages.map(p=>p.tabId)).size!==pages.length)return;
      host={windowId:h.windowId,token:h.token,pages:pages.map(p=>({tabId:p.tabId,expected:p.expected,busy:p.busy===true,version:typeof p.version==='string'?p.version:null,usedAt:Number.isFinite(p.usedAt)?p.usedAt:0,recoveryAt:Number.isFinite(p.recoveryAt)?p.recoveryAt:0})),closed:(Array.isArray(h.closed)?h.closed:[]).filter(r=>sourcePage(r?.url)&&Number.isFinite(r.until)&&r.until>now()).slice(-LIMIT)};
    }).catch(()=>{unavailable=true;});
    const save=()=>storage.set({[key]:{schema:2,host,retryAt,handoffAt}});
    const run=fn=>{const work=queue.catch(()=>{}).then(async()=>{await ready;if(unavailable)throw Error('Collector ownership unavailable');return fn();});queue=work.catch(()=>{});return work;};
    const same=(a,b)=>MatchdaySofascore.directoryUrl(a)?MatchdaySofascore.directoryUrl(b):Boolean(sourcePage(a)&&sourcePage(a)===sourcePage(b));
    async function inspect(){
      if(!host)return null;let win;try{win=await windows.get(host.windowId,{populate:true});}catch(error){if(!/No window with id|Invalid window ID|not found|closed/i.test(error?.message||''))throw error;host=null;retryAt=Math.max(retryAt,now()+30*60000);await save();return null;}
      const actual=win.tabs||[],known=new Map(host.pages.map(p=>[p.tabId,p]));
      // Foreign/moved/navigated pages revoke automation for the entire window.
      const exclusive=['normal','popup'].includes(win.type)&&!win.incognito&&actual.length>0&&actual.every(t=>t.windowId===host.windowId&&known.has(t.id)&&(same(known.get(t.id).expected,t.url)||Boolean(t.pendingUrl&&same(known.get(t.id).expected,t.pendingUrl))));
      if(exclusive){const missing=host.pages.filter(p=>!actual.some(t=>t.id===p.tabId));for(const p of missing){try{await tabs.get(p.tabId);return {safe:false,exclusive:false,win};}catch(error){if(!/No tab|Invalid tab ID|not found|closed/i.test(error?.message||''))return {safe:false,exclusive:false,win};}}if(missing.length){for(const p of missing)if(sourcePage(p.expected))host.closed=[...host.closed.filter(r=>r.until>now()),{url:sourcePage(p.expected),until:now()+30*60000}].slice(-LIMIT);host.pages=host.pages.filter(p=>actual.some(t=>t.id===p.tabId));await save();}}
      return {safe:exclusive&&win.state==='minimized'&&win.focused===false,exclusive,win};
    }
    async function initialize(){
      if(now()<retryAt)throw Error('Collector window cooling down');retryAt=now()+600000;await save();
      const win=await windows.create({url:HUB,type:'normal',state:'minimized',focused:false});const tab=(win.tabs||(Number.isInteger(win.id)?(await windows.get(win.id,{populate:true})).tabs:[]))?.[0];if(!Number.isInteger(win.id)||!Number.isInteger(tab?.id))throw Error('Collector window did not supply its page');
      host={windowId:win.id,token:nonce(),pages:[{tabId:tab.id,expected:HUB,busy:false,version,usedAt:now()}],closed:[]};await save();
      let state=await inspect(),requestedMinimize=false;
      for(let attempt=0;attempt<20&&!state?.safe;attempt++){
        if(!state?.exclusive||state.win.focused!==false)break;
        if(!requestedMinimize&&windows.update){requestedMinimize=true;await windows.update(host.windowId,{state:'minimized',focused:false});}
        await pause(100);state=await inspect();
      }
      if(!state?.safe)throw Error('Collector window was not minimized');retryAt=0;await save();return state;
    }
    async function newPage(url){
      const tab=await tabs.create({windowId:host.windowId,url,active:false});
      if(!Number.isInteger(tab?.id)||tab.windowId!==host.windowId){
        // This exact returned tab was just created by us. Never leave a
        // redirected source tab in the user's working window.
        if(Number.isInteger(tab?.id))try{const actual=await tabs.get(tab.id);if(!actual.active&&(same(url,actual.url)||same(url,actual.pendingUrl)))await tabs.remove(tab.id);}catch{}
        throw Error('Collector tab ownership unavailable');
      }
      return tab;
    }
    async function open({url}){
      if(!windows?.create||!windows?.get||!windows?.remove||!tabs?.create)throw Error('Background collector window unavailable');
      if(!sourcePage(url)&&!MatchdaySofascore.directoryUrl(url))throw Error('Unsupported source page');
      let state=await inspect();if(state&&!state.safe){
        if(state.exclusive||handoffAt&&now()-handoffAt<30*60000)throw Error('Collector window is in use');
        // The recorded window has become a working/moved/navigated window.
        // Relinquish it untouched; one fresh isolated collector may replace it.
        // Persist the bound so user changes cannot create a window loop.
        host=null;handoffAt=now();retryAt=0;await save();state=null;
      }
      // Brave redirects tabs.create(windowId:popup) into the working window.
      // Retire only an idle, exclusive legacy popup; normal collectors support
      // real tab strips without moving any page from a user window.
      if(state?.win.type==='popup'){if(host.pages.some(p=>p.busy))throw Error('Collector migration waiting for idle');await windows.remove(host.windowId);host=null;await save();state=null;}
      if(!host)state=await initialize();
      const canonical=sourcePage(url),isHub=MatchdaySofascore.directoryUrl(url);
      if(canonical&&!host.pages.some(p=>MatchdaySofascore.directoryUrl(p.expected))){const tab=await newPage(HUB);host.pages.push({tabId:tab.id,expected:HUB,busy:false,version,usedAt:now()});await save();state=await inspect();if(!state?.safe)throw Error('Collector window is in use');}
      if(canonical&&host.closed.some(r=>r.url===canonical&&r.until>now()))throw Error('Collector match cooling down');
      let page=host.pages.find(p=>same(p.expected,url));
      if(!page){
        const matches=host.pages.filter(p=>sourcePage(p.expected));
        if(!isHub&&matches.length>=LIMIT){const oldest=matches.filter(p=>!p.busy).sort((a,b)=>a.usedAt-b.usedAt)[0];if(!oldest)throw Error('Collector match tabs busy');await tabs.remove(oldest.tabId);host.pages=host.pages.filter(p=>p!==oldest);await save();}
        // Explicit windowId is required; no fallback to a working window.
        const tab=await newPage(url);
        page={tabId:tab.id,expected:url,busy:false,version,usedAt:now()};host.pages.push(page);await save();
      }else if(version&&page.version!==version){if(!tabs.reload)throw Error('Collector page needs updated reader');await tabs.reload(page.tabId);page.version=version;}
      // The source manager leases one probe at a time. A new probe retires an
      // abandoned busy marker from an earlier failed/expired job.
      for(const prior of host.pages)prior.busy=false;page.busy=true;page.usedAt=now();await save();const current=await inspect();if(!current?.safe)throw Error('Collector window is in use');const tab=current.win.tabs.find(t=>t.id===page.tabId);if(!tab)throw Error('Collector page unavailable');return {...tab,active:false,collectorWindow:true};
    }
    async function get(id){await ready;const state=await inspect(),tab=state?.win.tabs?.find(t=>t.id===id);if(!state?.safe||!host?.pages.some(p=>p.tabId===id)||!tab)return {id,active:true};return {...tab,active:false,collectorWindow:true};}
    async function finish(id){const state=await inspect(),page=host?.pages.find(p=>p.tabId===id);if(!state?.safe||!page)return;page.busy=false;if(globalThis.MatchdaySofaStandings?.teamUrl(page.expected)){await tabs.remove(page.tabId);host.pages=host.pages.filter(p=>p!==page);}await save();}
    async function reconcile(urls){const state=await inspect();if(!state?.safe)return;const keep=new Set(urls.map(sourcePage).filter(Boolean));let changed=false;for(const p of [...host.pages])if(!p.busy&&sourcePage(p.expected)&&!keep.has(sourcePage(p.expected))){await tabs.remove(p.tabId);host.pages=host.pages.filter(r=>r!==p);changed=true;}if(changed)await save();}
    async function release(){const state=await inspect();if(!state?.safe||host.pages.some(p=>p.busy))return;await windows.remove(host.windowId);host=null;await save();}
    async function sendMessage(id,message){const state=await get(id);if(state.active)throw Error('Collector window is in use');try{return await tabs.sendMessage(id,message);}catch(error){const page=host?.pages.find(p=>p.tabId===id);if(page&&tabs.reload&&state.status!=='loading'&&/Receiving end does not exist|Could not establish connection/i.test(error?.message||'')&&(!page.recoveryAt||now()-page.recoveryAt>=600000)){const check=await get(id);if(!check.active){page.recoveryAt=now();await save();await tabs.reload(id);}}throw error;}}
    async function retireLegacy(worker){if(!Number.isInteger(worker?.id)||worker.transport==='window')return;try{const t=await tabs.get(worker.id);if(!t.active&&(worker.kind==='directory'?MatchdaySofascore.directoryUrl(t.url):MatchdaySofascore.url(t.url)!==null&&MatchdaySofascore.url(t.url)===MatchdaySofascore.url(worker.url)))await tabs.remove(t.id);}catch{}}
    async function status(){await ready;if(unavailable)return {state:'unavailable'};if(!host)return {state:now()<retryAt?'cooldown':'idle',retryAt};try{const s=await inspect();return {state:!s?'missing':s.safe?'minimized':'in-use',ownership:!s?'missing':s.exclusive?'exclusive':'changed',pages:host?.pages.length||0,versions:[...new Set(host?.pages.map(p=>p.version)||[])],retryAt};}catch{return {state:'inspection-failed'};}}
    return {ready,status,create:options=>run(()=>open(options)),get,remove:id=>run(()=>finish(id)),reconcile:urls=>run(()=>reconcile(urls)),release:()=>run(release),sendMessage,retireLegacy};
  }
  globalThis.MatchdaySofaWindow=Object.freeze({KEY,LIMIT,create});
})();
