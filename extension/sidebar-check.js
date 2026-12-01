(() => {
  'use strict';
  const PAGE='https://kalshi.com/#matchday-check',REQUEST='matchday:sidebar-check',PROBE='matchday:sidebar-check-probe',RESULT='matchday:sidebar-check-result';
  const counts=['rendered','expected','unavailable','unavailableRendered','availableMissing','unexpected'];
  function viewProof(extension,document){
    try{
      const self=document.defaultView;
      if(extension?.inIncognitoContext||!extension?.getViews||!extension.getViews().includes(self)||extension.getViews({type:'tab'}).includes(self)||extension.getViews({type:'popup'}).includes(self))return null;
      return {kind:'extension-view'};
    }catch{return null;}
  }
  function clean(value,now){
    if(value?.schema!==1||!['checking','forecast-settings','not-15m-all','waiting-for-data'].includes(value.state)||!Number.isFinite(value.at)||value.at>now||now-value.at>5000||!/^\d+\.\d+\.\d+$/.test(value.version||''))return null;
    const result={schema:1,version:value.version,at:value.at,state:value.state};
    if(value.state==='forecast-settings'){
      if(!['fifteen','soccer','hockey','nfl','ncaaf','tennis'].includes(value.forecastModel)||!['fields','invalid','helpLinked'].every(k=>Number.isInteger(value[k])&&value[k]>=0&&value[k]<=10)||value.invalid>value.fields||value.helpLinked>value.fields)return null;
      return {...result,forecastModel:value.forecastModel,fields:value.fields,invalid:value.invalid,helpLinked:value.helpLinked,apply:value.apply===true,reset:value.reset===true,pass:value.fields>0&&value.invalid===0&&value.helpLinked===value.fields&&value.apply===true&&value.reset===true};
    }
    for(const key of counts){if(!Number.isInteger(value[key])||value[key]<0||value[key]>160)return null;result[key]=value[key];}
    result.pass=value.state==='checking'?result.rendered===result.expected&&['unavailableRendered','availableMissing','unexpected'].every(k=>result[k]===0):null;
    result.events=(Array.isArray(value.events)?value.events:[]).slice(-32).filter(e=>['disappeared','returned'].includes(e?.kind)&&/^[A-Z0-9/:]{1,20}$/.test(e.asset||'')&&Number.isFinite(e.at)&&e.at<=now).map(e=>({kind:e.kind,asset:e.asset,at:e.at}));
    return result;
  }
  // Only sanitized public availability evidence leaves the extension. No UI,
  // portfolio, favorites, probabilities, settings or arbitrary HTML is exposed.
  function broker(runtime,{now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout,nonce=()=>crypto.randomUUID()}={}){
    let pending=null,lastAt=-Infinity,flight;
    async function inspect(){
      if(pending)return pending.promise;
      if(now()-lastAt<2000)return {ok:false,state:'retry'};
      lastAt=now();
      let guard;const contexts=await Promise.race([runtime.getContexts({documentUrls:[runtime.getURL('sidebar.html')]}),new Promise((_,reject)=>{guard=setTimer(()=>reject(Error('Context check timed out')),2000);})]).finally(()=>clearTimer(guard));
      const matching=contexts.filter(c=>c.documentUrl===runtime.getURL('sidebar.html')),panels=matching.filter(c=>c.contextType==='SIDE_PANEL'&&(c.documentId||c.contextId)&&!c.incognito);
      const allowed=new Set(panels.map(c=>c.documentId||c.contextId));
      // Chromium omits MessageSender.documentId outside tabs. In that case
      // require native view exclusion plus a single unambiguous non-tab context.
      const singleView=panels.length===1&&matching.filter(c=>c.contextType!=='TAB').length===1?[...allowed][0]:null;
      if(!allowed.size)return {ok:false,state:'sidebar-closed'};
      let resolve;const promise=new Promise(r=>resolve=r),id=nonce(),reports=new Map(),replied=new Set();
      const finish=()=>{if(pending?.id!==id)return;const failures=pending.failures,rejected=pending.rejected;clearTimer(pending.timer);pending=null;resolve({ok:reports.size===allowed.size,state:reports.size===allowed.size?'observed':failures?'panel-check-failed':reports.size?'partial':'sidebar-unresponsive',panelsExpected:allowed.size,panelsObserved:reports.size,repliesRejected:rejected,failedSamples:failures,reports:[...reports.values()]});};
      pending={id,allowed,singleView,reports,replied,failures:0,rejected:0,promise,finish,timer:setTimer(finish,2000)};
      runtime.sendMessage({type:PROBE,nonce:id}).catch(()=>{});
      return promise;
    }
    function handle(message,sender,respond){
      if(message?.type===RESULT){
        if(sender.id!==runtime.id||sender.url&&sender.url!==runtime.getURL('sidebar.html')||!pending||message.nonce!==pending.id)return false;
        const direct=pending.allowed.has(sender.documentId),native=!sender.documentId&&!sender.tab&&sender.url===runtime.getURL('sidebar.html')&&pending.singleView&&message.proof?.kind==='extension-view';
        const key=direct?sender.documentId:native?pending.singleView:null;
        if(!key){pending.rejected=Math.min(160,pending.rejected+1);respond({ok:false});return true;}
        const report=clean(message.report,now());if(report)pending.reports.set(key,{...report,contextType:'SIDE_PANEL',identity:direct?'document-id':'extension-view'});
        else if(!pending.replied.has(key))pending.failures++;
        pending.replied.add(key);respond({ok:!!report});if(pending.replied.size===pending.allowed.size)pending.finish();return true;
      }
      if(message?.type!==REQUEST||sender.id!==runtime.id||sender.frameId!==0||sender.origin&&sender.origin!=='https://kalshi.com'||!Number.isInteger(sender.tab?.id)||sender.url!==PAGE||sender.tab.url&&sender.tab.url!==PAGE)return false;
      if(!flight)flight=inspect().finally(()=>flight=undefined);
      flight.then(respond).catch(()=>respond({ok:false,state:'inspection-unavailable'}));return true;
    }
    return {handle};
  }
  function attach({runtime,document,state,extension=globalThis.chrome?.extension,now=Date.now,Observer=MutationObserver,setTimer=setTimeout,clearTimer=clearTimeout}){
    if(!runtime?.onMessage?.addListener)return {stop(){}};
    let observer,timer,until=0,previous=new Map(),events=[];
    const sample=()=>{
      const at=now(),s=state(),result={schema:1,version:runtime.getManifest().version,at,state:!s.active?'not-15m-all':s.ready===false?'waiting-for-data':'checking',rendered:0,expected:0,unavailable:0,unavailableRendered:0,availableMissing:0,unexpected:0,events:events.map(e=>({...e}))};
      if(s.forecasts){
        const root=document.getElementById('settings-panel-forecasts'),fields=[...root.querySelectorAll('[data-forecast-field]')];
        return {schema:1,version:result.version,at,state:'forecast-settings',forecastModel:root.querySelector('#forecast-sport')?.value,fields:fields.length,invalid:fields.filter(f=>!f.validity.valid||f.value==='').length,helpLinked:fields.filter(f=>document.getElementById(f.getAttribute('aria-describedby'))?.textContent.trim()).length,apply:!!root.querySelector('#forecast-apply'),reset:!!root.querySelector('#forecast-reset')};
      }
      if(!s.active||s.ready===false){previous.clear();return result;}
      const pane=document.getElementById('games'),nodes=[...pane.querySelectorAll('[data-fifteen-card]')].filter(n=>{const style=document.defaultView.getComputedStyle(n);return !n.hidden&&style.display!=='none'&&style.visibility!=='hidden';}),visible=new Set(nodes.map(n=>n.dataset.fifteenCard));
      const rows=s.rows||[],expected=new Set(rows.filter(r=>!r.hidden&&r.available!==false).map(r=>r.id));result.rendered=nodes.length;result.expected=expected.size;
      const next=new Map();for(const r of rows){
        const hidden=r.hidden||r.available===false,present=visible.has(r.id),old=previous.get(r.id);next.set(r.id,{hidden,present});
        if(hidden){result.unavailable++;if(present)result.unavailableRendered++;}else if(!present)result.availableMissing++;
        const kind=old?.present&&hidden&&!present?'disappeared':old?.hidden&&!old.present&&!hidden&&present?'returned':null;
        if(kind&&/^[A-Z0-9/:]{1,20}$/.test(r.asset||''))events.push({kind,asset:r.asset,at});
      }
      result.unexpected=nodes.length-visible.size+[...visible].filter(id=>!expected.has(id)&&!rows.some(r=>r.id===id&&r.hidden)).length;
      previous=next;events=events.slice(-32);result.events=events.map(e=>({...e}));return result;
    };
    const stop=()=>{observer?.disconnect();observer=null;previous.clear();until=0;};
    runtime.onMessage.addListener((message,sender)=>{
      if(message?.type!==PROBE||sender.id!==runtime.id||sender.tab||typeof message.nonce!=='string'||message.nonce.length>80)return;
      const proof=viewProof(extension,document);try{
        until=now()+15000;clearTimer(timer);timer=setTimer(stop,15000);
        if(!observer){observer=new Observer(()=>{if(now()<until){try{sample();}catch{stop();}}else stop();});const pane=document.getElementById('games');if(pane)observer.observe(pane,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','hidden','data-fifteen-card']});}
        runtime.sendMessage({type:RESULT,nonce:message.nonce,proof,report:sample()}).catch(()=>{});
      }catch{runtime.sendMessage({type:RESULT,nonce:message.nonce,proof,failure:'sample-failed'}).catch(()=>{});}
    });
    return {stop};
  }
  globalThis.MatchdaySidebarCheck=Object.freeze({broker,attach,clean,viewProof,PAGE});
})();
