(() => {
  'use strict';
  const NAME='matchday:paper-export',SIZE=256*1024;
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
      let closed=false,busy=false,iterator,snapshot,sequence=0;
      port.onDisconnect.addListener(()=>{closed=true;iterator?.return();iterator=null;snapshot=null;});
      port.onMessage.addListener(async message=>{
        if(closed)return;
        if(message?.kind!=='next'||busy){closed=true;port.postMessage({kind:'error'});return;}
        busy=true;
        try{
          if(!iterator){snapshot=await exportData();if(closed)return;iterator=chunks(snapshot);}
          const part=iterator.next();if(closed)return;busy=false;
          if(part.done){closed=true;port.postMessage({kind:'end',sequence,summary:snapshot.summary});iterator=null;snapshot=null;}
          else port.postMessage({kind:'chunk',sequence:sequence++,data:part.value});
        }catch{busy=false;closed=true;iterator=null;snapshot=null;try{port.postMessage({kind:'error'});}catch{}}
      });
    });
  }
  function read(runtime){
    return new Promise((resolve,reject)=>{
      const port=runtime.connect({name:NAME}),parts=[];let done=false,sequence=0;
      const fail=()=>{if(done)return;done=true;parts.length=0;port.disconnect();reject(Error('Paper history could not be exported. Existing data kept.'));};
      port.onDisconnect.addListener(()=>{void runtime.lastError;if(!done)fail();});
      port.onMessage.addListener(message=>{
        if(done)return;
        if(message?.kind==='chunk'&&message.sequence===sequence&&typeof message.data==='string'&&message.data.length<=SIZE){parts.push(message.data);sequence++;port.postMessage({kind:'next'});}
        else if(message?.kind==='end'&&message.sequence===sequence&&sequence>0&&message.summary&&typeof message.summary==='object'){done=true;port.disconnect();resolve({parts,summary:message.summary});}
        else fail();
      });
      port.postMessage({kind:'next'});
    });
  }
  globalThis.MatchdayPaperExport=Object.freeze({chunks,listen,read,SIZE});
})();
