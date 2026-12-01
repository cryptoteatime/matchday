(() => {
  'use strict';
  const URL='wss://external-api-ws.kalshi.com/trade-api/ws/v2',NAME='matchday:price-socket';
  function background({chrome,ensure}){
    let port,active,sequence=0;const waiting=new Set();
    chrome.runtime.onConnect?.addListener(p=>{
      if(p.name!==NAME||p.sender?.id!==chrome.runtime.id||p.sender.tab||p.sender.url!==chrome.runtime.getURL('monitor.html'))return;
      if(port&&port!==p){port.disconnect();if(active)active.onerror?.();}port=p;
      p.onMessage.addListener(m=>{if(port!==p||!active||m?.id!==active.id)return;if(m.kind==='open'){active.readyState=1;active.onopen?.();}else if(m.kind==='message'&&typeof m.data==='string'&&m.data.length<=100000)active.onmessage?.({data:m.data});else if(m.kind==='error')active.onerror?.();else if(m.kind==='close'){active.readyState=3;active.onclose?.();}});
      p.onDisconnect.addListener(()=>{if(port!==p)return;port=undefined;if(active){active.readyState=3;active.onerror?.();}});
      for(const resolve of waiting)resolve();waiting.clear();
    });
    return class Socket {
      constructor(url){
        if(url!==URL)throw Error('Unsupported socket endpoint');this.id=++sequence;this.readyState=0;active=this;
        (async()=>{await ensure();if(!port)await new Promise(resolve=>{this.waiter=resolve;waiting.add(resolve);});if(active===this&&this.readyState===0&&port)port.postMessage({kind:'open',id:this.id});})().catch(()=>this.onerror?.());
      }
      send(data){if(active===this&&this.readyState===1&&port)port.postMessage({kind:'send',id:this.id,data});}
      close(){this.readyState=3;if(this.waiter){waiting.delete(this.waiter);this.waiter();}if(active===this){try{port?.postMessage({kind:'close',id:this.id});}catch{}active=undefined;}}
      static status(){return {documentConnected:!!port,active:!!active,waiting:waiting.size};}
    };
  }
  function document({chrome,Socket=globalThis.WebSocket,schedule=setTimeout}){
    let socket,port,id;
    const close=()=>{if(socket){socket.onopen=socket.onmessage=socket.onerror=socket.onclose=null;socket.close();socket=undefined;}};
    function connect(){
      port=chrome.runtime.connect({name:NAME});const current=port;
      const post=message=>{if(port===current)try{current.postMessage({...message,id});}catch{}};
      current.onMessage.addListener(m=>{
        if(port!==current||!Number.isInteger(m?.id))return;
        if(m.kind==='open'){
          close();id=m.id;const ws=socket=new Socket(URL);
          ws.onopen=()=>post({kind:'open'});ws.onmessage=e=>{if(typeof e.data==='string'&&e.data.length<=100000)post({kind:'message',data:e.data});};ws.onerror=()=>post({kind:'error'});ws.onclose=()=>post({kind:'close'});
        }else if(m.id===id&&m.kind==='close')close();
        else if(m.id===id&&m.kind==='send'&&socket?.readyState===1&&typeof m.data==='string'&&m.data.length<=100000){
          let command;try{command=JSON.parse(m.data);}catch{return;}
          if(!['subscribe','update_subscription','unsubscribe'].includes(command.cmd))return;
          if(command.cmd==='subscribe'&&(!Array.isArray(command.params?.channels)||!command.params.channels.every(c=>['ticker','cfbenchmarks_value'].includes(c))))return;
          socket.send(m.data);
        }
      });
      current.onDisconnect.addListener(()=>{if(port!==current)return;port=undefined;close();schedule(connect,1000);});
    }
    connect();
  }
  globalThis.MatchdayFifteenBridge=Object.freeze({background,document});
})();
