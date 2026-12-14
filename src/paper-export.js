(() => {
  'use strict';
  const NAME='matchday:paper-export',SIZE=256*1024;
  const pick=(value,keys)=>value&&Object.fromEntries(keys.filter(k=>Object.hasOwn(value,k)).map(k=>[k,value[k]]));
  function checks(rows,at=Date.now()){
    const sample=s=>pick(s,['at','seconds','yes','sourceAt','quoteAt','horizon','value','strike','sigma','df','effective','yesBid','yesAsk']);
    const model=m=>({first:sample(m.first),anchors:Object.fromEntries(Object.entries(m.anchors||{}).map(([k,s])=>[k,sample(s)]))});
    const blue=(s,r,version)=>{const out=pick(s,['at','sourceAt','quoteAt','seconds','side','mode','ask','bid','probability','yes','value','strike','sigma','horizon','method','comparison','digits','settlement','origin']);if(s&&Object.hasOwn(s,'indicators'))out.indicators=globalThis.MatchdayFifteenResearch?.readBlueIndicators(s.indicators,{at:s.at,sourceAt:s.sourceAt,quoteAt:s.quoteAt,id:r.id,modelVersion:version,method:s.method,comparison:s.comparison,strike:s.strike,digits:s.digits,value:s.value})??null;return out;};
    const records=rows.map(r=>({...pick(r,['id','asset','open','close','outcome','modelVersion']),...model(r),...(r.models?{models:Object.fromEntries(Object.entries(r.models).map(([k,m])=>[k,model(m)]))}:{}),blueObservations:(r.blueObservations||[]).map(c=>({...pick(c,['version','modelVersion']),first:blue(c.first,r,c.modelVersion),final2m:blue(c.final2m,r,c.modelVersion)}))}));
    return {schema:1,kind:'matchday-fifteen-paper',detail:'forecast-checks',exportedAt:at,summary:{rounds:records.length,settled:records.filter(r=>r.outcome).length},records};
  }
  function* chunks(data){
    if(data?.kind!=='matchday-fifteen-paper'||!Array.isArray(data.records))throw Error('Invalid paper export');
    const {records,...meta}=data;
    function* fragments(){yield JSON.stringify(meta).slice(0,-1)+',"records":[';for(let i=0;i<records.length;i++){if(i)yield ',';yield JSON.stringify(records[i]);}yield ']}';}
    let buffer='';
    for(const fragment of fragments()){
      if(typeof fragment!=='string')throw Error('Invalid paper record');buffer+=fragment;
      while(buffer.length>=SIZE){let end=SIZE;const code=buffer.charCodeAt(end-1);if(code>=0xd800&&code<=0xdbff)end--;yield buffer.slice(0,end);buffer=buffer.slice(end);}
    }
    if(buffer)yield buffer;
  }
  function listen({runtime,exportData}){
    runtime.onConnect?.addListener(port=>{
      if(port.name!==NAME)return;
      if(port.sender?.id!==runtime.id||port.sender.tab||port.sender.url!==runtime.getURL('sidebar.html')){port.disconnect();return;}
      let closed=false,busy=false,iterator,snapshot,sequence=0,mode;
      port.onDisconnect.addListener(()=>{closed=true;iterator?.return();iterator=null;snapshot=null;});
      port.onMessage.addListener(async message=>{
        if(closed)return;
        if(message?.kind!=='next'||busy||message.mode!==undefined&&!['full','checks'].includes(message.mode)||mode&&mode!==(message.mode||'full')){closed=true;port.postMessage({kind:'error'});return;}
        mode=message.mode||'full';
        busy=true;
        try{
          if(!iterator){snapshot=await exportData(mode);if(closed)return;iterator=chunks(snapshot);}
          const part=iterator.next();if(closed)return;busy=false;
          if(part.done){closed=true;port.postMessage({kind:'end',sequence,summary:snapshot.summary});iterator=null;snapshot=null;}
          else port.postMessage({kind:'chunk',sequence:sequence++,data:part.value});
        }catch{busy=false;closed=true;iterator=null;snapshot=null;try{port.postMessage({kind:'error'});}catch{}}
      });
    });
  }
  function read(runtime,mode='full'){
    return new Promise((resolve,reject)=>{
      const port=runtime.connect({name:NAME}),parts=[];let done=false,sequence=0;
      const fail=()=>{if(done)return;done=true;parts.length=0;port.disconnect();reject(Error('Paper history could not be exported. Existing data kept.'));};
      port.onDisconnect.addListener(()=>{void runtime.lastError;if(!done)fail();});
      port.onMessage.addListener(message=>{
        if(done)return;
        if(message?.kind==='chunk'&&message.sequence===sequence&&typeof message.data==='string'&&message.data.length<=SIZE){parts.push(message.data);sequence++;port.postMessage({kind:'next',mode});}
        else if(message?.kind==='end'&&message.sequence===sequence&&sequence>0&&message.summary&&typeof message.summary==='object'){done=true;port.disconnect();resolve({parts,summary:message.summary});}
        else fail();
      });
      port.postMessage({kind:'next',mode});
    });
  }
  globalThis.MatchdayPaperExport=Object.freeze({chunks,listen,read,checks,SIZE});
})();
