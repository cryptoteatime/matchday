(() => {
  'use strict';
  const URL='wss://external-api-ws.kalshi.com/trade-api/ws/v2',RULE=15001;
  const indices=Object.freeze({BTC:'BRTI',ETH:'ETHUSD_RTI',AAVE:'AAVEUSD_RTI',ADA:'ADAUSD_RTI',BCH:'BCHUSD_RTI',BNB:'BNBUSD_RTI',DOGE:'DOGEUSD_RTI',DOT:'DOTUSD_RTI',HBAR:'HBARUSD_RTI',HYPE:'HYPEUSD_RTI',LINK:'LINKUSD_RTI',LTC:'LTCUSD_RTI',NEAR:'NEARUSD_RTI',SHIB:'SHIBUSD_RTI',SOL:'SOLUSD_RTI',SUI:'SUIUSD_RTI',VVV:'VVVUSD_RTI',WLD:'WLDUSD_RTI',XLM:'XLMUSD_RTI',XRP:'XRPUSD_RTI',ZEC:'ZECUSD_RTI'});
  function create({auth,rules,extensionId,storage,onData,onStatus=()=>{},Socket=globalThis.WebSocket,now=Date.now,schedule=setTimeout,cancel=globalThis.clearTimeout||(()=>{})}) {
    let socket,connecting,lease=0,retryAt=0,failures=0,sequence=0,generation=0,timer,handshake,desired={ticker:[],cfbenchmarks_value:[]};
    const subscriptions=new Map(),requested=new Map();let state={connected:false,quotes:false,crypto:false},quoteUpdates=0,cryptoUpdates=0,lastAt=0,lastError='',ruleMatched=null,handshakeInfo=null,expectedHeaders=null,openedAt=0,lastCryptoFrameAt=0;
    const clearRule=()=>rules?.updateSessionRules({removeRuleIds:[RULE]}).catch(()=>{});
    const ready=(async()=>{await clearRule();const saved=(await storage.get('matchdayFifteenStreamLimits'))?.matchdayFifteenStreamLimits;if(saved?.schema===1){retryAt=saved.retryAt||0;failures=saved.failures||0;}})().catch(()=>{});
    function status(){return {...state,retryAt,quoteUpdates,cryptoUpdates,lastAt,lastCryptoFrameAt,lastError,ruleMatched,handshake:handshakeInfo};}
    function observeHandshake(details){
      if(details.url!==URL)return;const headers=new Map((details.requestHeaders||[]).map(h=>[h.name.toLowerCase(),h.value]));
      handshakeInfo={at:now(),owned:details.initiator==='chrome-extension://'+extensionId,initiatorScheme:details.initiator?.split(':')[0]||'missing',key:headers.has('kalshi-access-key'),signature:headers.has('kalshi-access-signature'),timestamp:headers.has('kalshi-access-timestamp'),origin:headers.has('origin'),signedAgeMs:headers.has('kalshi-access-timestamp')?now()-Number(headers.get('kalshi-access-timestamp')):null,unchanged:!!expectedHeaders&&Object.entries(expectedHeaders).every(([k,v])=>headers.get(k.toLowerCase())===v)};
    }
    function announce(){onStatus(status());}
    function send(cmd,params){if(socket?.readyState===1)socket.send(JSON.stringify({id:++sequence,cmd,params}));}
    function sync(){
      if(socket?.readyState!==1)return;
      for(const [channel,ids] of Object.entries(desired))if(ids.length&&!subscriptions.has(channel)&&!requested.has(channel)){requested.set(channel,[...ids]);send('subscribe',{channels:[channel],[channel==='ticker'?'market_tickers':'index_ids']:ids});}
      for(const [channel,sub] of subscriptions){const want=desired[channel]||[],add=want.filter(id=>!sub.ids.includes(id)),remove=sub.ids.filter(id=>!want.includes(id));for(const [ids,adding] of [[add,true],[remove,false]])if(ids.length)send('update_subscription',{sid:sub.sid,action:channel==='ticker'?(adding?'add_markets':'delete_markets'):(adding?'subscribe_indices':'unsubscribe_indices'),[channel==='ticker'?'market_tickers':'index_ids']:ids});sub.ids=[...want];}
    }
    function stop(){generation++;lease=0;openedAt=0;lastCryptoFrameAt=0;expectedHeaders=null;cancel(timer);cancel(handshake);const old=socket;socket=undefined;subscriptions.clear();requested.clear();state={connected:false,quotes:false,crypto:false};if(old){old.onopen=old.onmessage=old.onerror=old.onclose=null;try{old.close();}catch{}}clearRule();announce();}
    async function failed(reason='Connection unavailable'){lastError=reason;stop();failures=Math.min(8,failures+1);retryAt=now()+Math.min(300000,5000*2**(failures-1));await storage.set({matchdayFifteenStreamLimits:{schema:1,retryAt,failures}}).catch(()=>{});announce();}
    function armLease(){cancel(timer);timer=schedule(()=>{if(now()>=lease)stop();else armLease();},Math.max(1,lease-now()));}
    async function connect(){
      await ready;if(connecting||socket||now()<retryAt||now()>=lease||!desired.ticker.length||!Socket||!rules)return;
      connecting=true;const epoch=generation;
      try{
        const headers=await auth();if(!headers||now()>=lease||epoch!==generation)return;expectedHeaders=headers;
        // Session-only, exact endpoint and this extension's initiator. Never
        // apply authentication headers to page sockets, REST or another host.
        await rules.updateSessionRules({removeRuleIds:[RULE],addRules:[{id:RULE,priority:1,action:{type:'modifyHeaders',requestHeaders:[...Object.entries(headers).map(([header,value])=>({header,operation:'set',value})),{header:'Origin',operation:'remove'}]},condition:{regexFilter:'^wss://external-api-ws\\.kalshi\\.com/trade-api/ws/v2$',isUrlFilterCaseSensitive:true,resourceTypes:['websocket'],initiatorDomains:[extensionId]}}]});
        if(rules.testMatchOutcome)try{const match=await rules.testMatchOutcome({url:URL,type:'websocket',initiator:'chrome-extension://'+extensionId,tabId:-1});ruleMatched=match.matchedRules?.some(r=>(r.ruleId??r.rule?.ruleId)===RULE)??false;}catch{}
        if(now()>=lease||epoch!==generation){await clearRule();return;}
        const ws=socket=new Socket(URL);handshake=schedule(()=>{if(socket===ws)failed();},10000);
        ws.onopen=()=>{if(socket!==ws)return;cancel(handshake);clearRule();openedAt=now();state.connected=true;announce();sync();};
        ws.onmessage=event=>{
          if(socket!==ws||now()>=lease)return;let message;try{if(typeof event.data!=='string'||event.data.length>100000)return;message=JSON.parse(event.data);}catch{return;}
          if(message.type==='subscribed'&&['ticker','cfbenchmarks_value'].includes(message.msg?.channel)&&Number.isInteger(message.msg.sid)){
            const channel=message.msg.channel;subscriptions.set(channel,{sid:message.msg.sid,ids:requested.get(channel)||[]});requested.delete(channel);state[channel==='ticker'?'quotes':'crypto']=true;if(channel==='cfbenchmarks_value')lastCryptoFrameAt=now();sync();announce();
          }else if(message.type==='ticker'||message.type==='cfbenchmarks_value'){
            if(!subscriptions.has(message.type))return;
            // Partial windows prove transport activity but remain ineligible
            // for the model under the feed's existing validation.
            if(message.type==='cfbenchmarks_value'&&desired.cfbenchmarks_value.includes(message.msg?.index_id))lastCryptoFrameAt=now();
            if(failures){failures=0;retryAt=0;storage.set({matchdayFifteenStreamLimits:{schema:1,retryAt:0,failures:0}}).catch(()=>{});}
            if(onData(message)!==false){if(message.type==='ticker')quoteUpdates++;else cryptoUpdates++;lastAt=now();lastError='';}
          }else if(message.type==='error')failed('Subscription rejected ('+Number(message.msg?.code||0)+')');
        };
        ws.onerror=ws.onclose=()=>{if(socket===ws)failed('Socket disconnected');};
      }catch{await failed();}finally{connecting=false;}
    }
    async function watch(rows,{until=now()+45000}={}){
      if(!Socket||!rules)return;
      const visibleUntil=Math.min(until,now()+45000);if(!Number.isFinite(visibleUntil)||visibleUntil<=now()){stop();return;}lease=visibleUntil;armLease();
      const active=(rows||[]).filter(r=>r.market?.open<=now()&&r.market.close>now()&&!MatchdayFifteen.isCoinRace(r.market));
      desired={ticker:[...new Set(active.map(r=>r.market.id))].sort(),cfbenchmarks_value:[...new Set(active.filter(r=>r.market.method==='average60'&&indices[r.market.asset]).map(r=>indices[r.market.asset]))].sort()};
      if(!desired.ticker.length){stop();return;}
      const missingAck=state.connected&&requested.size&&now()-openedAt>=20000;
      const quietCrypto=state.connected&&subscriptions.has('cfbenchmarks_value')&&desired.cfbenchmarks_value.length&&now()-lastCryptoFrameAt>=20000;
      if(missingAck||quietCrypto){await failed(missingAck?'Feed subscription stalled':'Live asset stream stalled');lease=visibleUntil;armLease();return;}
      sync();await connect();
    }
    return {watch,stop,status,ready,observeHandshake};
  }
  globalThis.MatchdayFifteenStream=Object.freeze({create,indices});
})();
