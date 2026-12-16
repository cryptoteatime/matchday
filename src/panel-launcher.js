(() => {
  'use strict';
  const KEY='matchdayCompanionWindow',LAYOUT='matchdayCompanionBounds';
  const bounds=v=>v&&['left','top','width','height'].every(k=>Number.isInteger(v[k]))&&Math.abs(v.left)<100000&&Math.abs(v.top)<100000&&v.width>=320&&v.width<=7680&&v.height>=300&&v.height<=4320?{left:v.left,top:v.top,width:v.width,height:v.height}:null;
  const kalshiURL=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['kalshi.com','www.kalshi.com'].includes(u.hostname);}catch{return false;}};
  function create({action,windows,tabs,sidePanel,runtime,storage}){
    const path=runtime.getURL('sidebar.html'),normal=new Set(),opened=new Set();let record=null,flight,layout=null,layoutWrite=Promise.resolve();
    function remember(w){if(w.id!==record?.windowId||w.type!=='popup'||w.incognito||w.state!=='normal')return;const next=bounds(w);if(!next||JSON.stringify(next)===JSON.stringify(layout))return;layout=next;layoutWrite=layoutWrite.catch(()=>{}).then(()=>storage.set({[LAYOUT]:next}));layoutWrite.catch(()=>{});}
    windows?.onBoundsChanged?.addListener(remember);
    // Resolve supported window IDs before the click. sidePanel.open must run
    // directly under the toolbar gesture, never after an async window lookup.
    windows?.onCreated?.addListener(w=>{if(w.type==='normal'&&Number.isInteger(w.id))normal.add(w.id);});
    windows?.onRemoved?.addListener(id=>{normal.delete(id);opened.delete(id);if(record?.windowId===id){record=null;storage.set({[KEY]:null}).catch(()=>{});}});
    sidePanel?.onOpened?.addListener(info=>{if(Number.isInteger(info.windowId))opened.add(info.windowId);});
    sidePanel?.onClosed?.addListener(info=>opened.delete(info.windowId));
    const ready=Promise.all([
      windows?.getAll?windows.getAll({windowTypes:['normal']}).then(rows=>{for(const w of rows)if(w.type==='normal'&&Number.isInteger(w.id))normal.add(w.id);}).catch(()=>{}):Promise.resolve(),
      storage.get(LAYOUT).then(v=>layout=bounds(v[LAYOUT])).catch(()=>{}),
      storage.get(KEY).then(v=>{const r=v[KEY];if(Number.isInteger(r?.windowId)&&Number.isInteger(r?.tabId))record={windowId:r.windowId,tabId:r.tabId,...(Number.isInteger(r.origin?.windowId)&&Number.isInteger(r.origin?.tabId)?{origin:{windowId:r.origin.windowId,tabId:r.origin.tabId}}:{})};}).catch(()=>{})
    ]);
    ready.then(async()=>{if(!record||!windows?.get)return;try{const w=await windows.get(record.windowId,{populate:true});if(w.tabs?.length===1&&w.tabs[0].id===record.tabId&&w.tabs[0].url===path)remember(w);}catch{}});
    const owns=sender=>Boolean(record&&sender.id===runtime.id&&sender.url===path&&!sender.incognito&&(sender.frameId??0)===0&&sender.tab?.id===record.tabId&&sender.tab?.windowId===record.windowId);
    async function isCompanion(sender){
      await ready;if(!owns(sender)||!windows?.get)return false;
      try{const w=await windows.get(record.windowId,{populate:true});return w.type==='popup'&&!w.incognito&&w.tabs?.length===1&&w.tabs[0].id===record.tabId&&w.tabs[0].url===path;}catch{return false;}
    }
    async function isKalshiTab(tab){
      if(tab.url)return kalshiURL(tab.url);
      // Kalshi content access already exists, but Brave omits tab URLs without
      // a separate tabs permission. Ask only our exact top-level page reader.
      try{return (await tabs?.sendMessage(tab.id,{type:'matchday:companion-location'},{frameId:0}))?.kalshi===true;}catch{return false;}
    }
    async function sourceFor(tab){
      if(!Number.isInteger(tab?.id)||!Number.isInteger(tab?.windowId)||!windows?.get)return null;
      try{const w=await windows.get(tab.windowId,{populate:true}),t=w.tabs?.find(t=>t.id===tab.id);return ['app','popup'].includes(w.type)&&!w.incognito&&t&&!t.incognito&&await isKalshiTab(t)?{windowId:w.id,tabId:t.id}:null;}catch{return null;}
    }
    async function navigate(sender,url){
      if(!kalshiURL(url)||!await isCompanion(sender)||!record.origin||!tabs?.update)return false;
      const origin={...record.origin};let w;
      try{w=await windows.get(origin.windowId,{populate:true});const t=w.tabs?.find(t=>t.id===origin.tabId);if(!['app','popup'].includes(w.type)||w.incognito||!t||t.incognito||!await isKalshiTab(t))return false;}catch{return false;}
      // Reuse only the exact Kalshi app tab captured by its toolbar click.
      try{await tabs.update(origin.tabId,{url,active:true});}catch{return false;}
      try{await windows.update(origin.windowId,{focused:true,...(w.state==='minimized'?{state:'normal'}:{})});}catch{}
      return true;
    }
    async function companion(tab){
      if(flight)return flight;
      flight=(async()=>{await ready;const origin=await sourceFor(tab);
        if(record&&windows?.get)try{const w=await windows.get(record.windowId,{populate:true});if(w.type==='popup'&&!w.incognito&&w.tabs?.length===1&&w.tabs[0].id===record.tabId&&w.tabs[0].url===path){remember(w);if(origin){record={...record,origin};await storage.set({[KEY]:record});}await windows.update(w.id,{focused:true,...(w.state==='minimized'?{state:'normal'}:{})});return {kind:'companion',windowId:w.id};}}catch{}
        // Never adopt or move unrelated pages, and never retry the native
        // panel in an app, popup, unknown or otherwise unsupported window.
        if(!windows?.create)throw Error('Matchday window unavailable');
        let w;try{w=await windows.create({url:path,type:'popup',width:440,height:800,...(layout||{}),focused:true});}catch(error){if(!layout)throw error;w=await windows.create({url:path,type:'popup',width:440,height:800,focused:true});}
        const t=w.tabs?.find(t=>t.url===path||t.pendingUrl===path);if(!Number.isInteger(w.id)||!Number.isInteger(t?.id))throw Error('Matchday window did not open');
        record={windowId:w.id,tabId:t.id,...(origin?{origin}:{})};await storage.set({[KEY]:record});remember(w);return {kind:'companion',windowId:w.id};
      })().finally(()=>{flight=undefined;});return flight;
    }
    function open(tab){
      const id=tab?.windowId;
      if(Number.isInteger(id)&&normal.has(id)&&sidePanel?.open){
        try{if(opened.has(id)&&sidePanel.close)return Promise.resolve(sidePanel.close({windowId:id})).then(()=>({kind:'closed',windowId:id}));
          return Promise.resolve(sidePanel.open({windowId:id})).then(()=>({kind:'sidebar',windowId:id}),()=>companion(tab));
        }catch{return companion(tab);}
      }
      return companion(tab);
    }
    action?.onClicked?.addListener(tab=>{open(tab).catch(()=>{});});
    return {ready,open,owns,isCompanion,navigate};
  }
  globalThis.MatchdayPanelLauncher=Object.freeze({create,KEY,LAYOUT});
})();
