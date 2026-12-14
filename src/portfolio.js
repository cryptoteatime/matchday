(() => {
  'use strict';
  const ORIGIN='https://api.elections.kalshi.com',PREFIX='/trade-api/v2';
  const validTicker=t=>typeof t==='string'&&/^KX[A-Z0-9]+-[A-Z0-9-]+$/.test(t)&&t.length<=200;
  const validId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
  function vault(slot='kalshi') {
    const available=typeof indexedDB!=='undefined';let connection;
    function open(){if(!available)return Promise.resolve(null);return connection||=new Promise((resolve,reject)=>{const r=indexedDB.open('matchday-private',1);r.onupgradeneeded=()=>r.result.createObjectStore('credentials');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(new Error('Private credential storage unavailable'));});}
    return {available,async get(){const db=await open();if(!db)return null;return new Promise((resolve,reject)=>{const r=db.transaction('credentials').objectStore('credentials').get(slot);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(new Error('Private credential storage unavailable'));});},async put(value){const db=await open();if(!db)throw new Error('Private credential storage unavailable');await new Promise((resolve,reject)=>{const tx=db.transaction('credentials','readwrite');tx.objectStore('credentials').put(value,slot);tx.oncomplete=resolve;tx.onerror=()=>reject(new Error('Couldn’t save credentials'));});},async clear(){const db=await open();if(db)await new Promise((resolve,reject)=>{const tx=db.transaction('credentials','readwrite');tx.objectStore('credentials').delete(slot);tx.oncomplete=resolve;tx.onerror=()=>reject(new Error('Couldn’t remove credentials'));});}};
  }
  const base64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
  function pkcs8(pem) {
    const bytes=Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g,'').replace(/\s/g,'')),c=>c.charCodeAt(0));
    if(!pem.includes('BEGIN RSA PRIVATE KEY'))return bytes;
    const tlv=(tag,value)=>{let size=value.length,length=size<128?[size]:[];if(size>=128){while(size){length.unshift(size&255);size>>>=8;}length.unshift(128|length.length);}return new Uint8Array([tag,...length,...value]);};
    // Wrap a PKCS#1 RSA key in PKCS#8 for Web Crypto, without exporting the imported key.
    const algorithm=[0x30,0x0d,0x06,0x09,0x2a,0x86,0x48,0x86,0xf7,0x0d,0x01,0x01,0x01,0x05,0x00];
    return tlv(0x30,new Uint8Array([2,1,0,...algorithm,...tlv(4,bytes)]));
  }
  async function importKey(pem,secure=crypto) {
    if(typeof pem!=='string'||pem.length>32000||!/^-----BEGIN (?:RSA )?PRIVATE KEY-----/.test(pem.trim()))throw new Error('Choose a valid private-key PEM file');
    let bytes;try{bytes=pkcs8(pem);}catch{throw new Error('Invalid private-key file');}
    for(const algorithm of [{name:'RSA-PSS',hash:'SHA-256'},{name:'Ed25519'}]){
      try{return await secure.subtle.importKey('pkcs8',bytes,algorithm,false,['sign']);}catch{}
    }
    throw new Error('Unsupported private-key file');
  }
  function quantity(row) {
    const value=row.position_fp??row.position;
    if((typeof value!=='string'&&typeof value!=='number')||!/^[-+]?\d+(?:\.\d+)?$/.test(String(value))||!Number.isFinite(Number(value)))throw new Error('Portfolio quantities are incomplete');
    if(row.position_fp!=null&&row.position!=null&&Number(row.position_fp)!==Number(row.position))throw new Error('Portfolio quantities disagree');
    return Number(value);
  }
  function create({fetch:request,storage,credentials=vault(),secure=globalThis.crypto,now=Date.now,bootstrap,subaccount=0,authority=()=>true}) {
    if(!Number.isInteger(subaccount)||subaccount<0||subaccount>63)throw Error('Invalid portfolio account');
    const holdingsKey=subaccount?'matchdayApiHoldingsAccount'+subaccount:'matchdayApiHoldings',statusKey=subaccount?'matchdayPortfolioStatusAccount'+subaccount:'matchdayPortfolioStatus',accountLabel=subaccount?'Sub-account '+subaccount:'primary account',accounts=new Map();
    let record=null,status={configured:false},cached,flight,blockedUntil=0,directory,directoryFlight,allFlight;const marketEvents=new Map();
    const directoryKey='matchdayPortfolioAccounts';
    const persistStatus=async value=>{status={configured:Boolean(record),...value};await storage.set({[statusKey]:status}).catch(()=>{});return status;};
    async function get(path,params,credential=record) {
      if(!authority()||!credential||!['/api_keys','/portfolio/positions','/portfolio/subaccounts/balances'].includes(path))throw new Error('Portfolio request unavailable');
      blockedUntil=Math.max(blockedUntil,Number((await storage.get('matchdayPortfolioCooldown')).matchdayPortfolioCooldown)||0);
      if(now()<blockedUntil)throw new Error('Kalshi portfolio is rate-limited; retrying later');
      const stamp=String(now()),full=PREFIX+path,algorithm=credential.key.algorithm.name==='RSA-PSS'?{name:'RSA-PSS',saltLength:32}:{name:'Ed25519'};
      const signed=await secure.subtle.sign(algorithm,credential.key,new TextEncoder().encode(stamp+'GET'+full));
      const response=await request(ORIGIN+full+(params?'?'+new URLSearchParams(params):''),{method:'GET',credentials:'omit',cache:'no-store',headers:{'KALSHI-ACCESS-KEY':credential.id,'KALSHI-ACCESS-TIMESTAMP':stamp,'KALSHI-ACCESS-SIGNATURE':base64(signed)},signal:AbortSignal.timeout(10000)});
      if(response.status===429){const retry=response.headers?.get('Retry-After'),seconds=Number(retry);blockedUntil=now()+Math.max(30000,retry&&Number.isFinite(seconds)?seconds*1000:Math.max(0,Date.parse(retry)-now())||0);await storage.set({matchdayPortfolioCooldown:blockedUntil}).catch(()=>{});throw new Error('Kalshi portfolio is rate-limited; retrying later');}
      if(response.status===401||response.status===403)throw new Error('Kalshi rejected the portfolio key; reconnect in Settings');
      if(!response.ok)throw new Error('Kalshi portfolio is temporarily unavailable');
      return response.json();
    }
    async function marketData(url,options={}){
      await ready;const u=new URL(url),path=u.pathname;
      if(u.origin!==ORIGIN||!/^\/trade-api\/v2\/(?:markets(?:\/KX[A-Z0-9]+15M-[A-Z0-9-]+(?:\/orderbook)?)?|series\/KX[A-Z0-9]+15M|live_data\/events\/KX[A-Z0-9]+15M-[A-Z0-9-]+)$/.test(path)||u.username||u.password||options.body||options.method&&options.method!=='GET')throw Error('Market read unavailable');
      if(!record)return request(url,{...options,credentials:'omit'});
      const stamp=String(now()),algorithm=record.key.algorithm.name==='RSA-PSS'?{name:'RSA-PSS',saltLength:32}:{name:'Ed25519'},signature=await secure.subtle.sign(algorithm,record.key,new TextEncoder().encode(stamp+'GET'+path));
      return request(url,{...options,method:'GET',credentials:'omit',headers:{'KALSHI-ACCESS-KEY':record.id,'KALSHI-ACCESS-TIMESTAMP':stamp,'KALSHI-ACCESS-SIGNATURE':base64(signature)}});
    }
    async function streamAuth(){
      await ready;if(!record)return null;
      const stamp=String(now()),algorithm=record.key.algorithm.name==='RSA-PSS'?{name:'RSA-PSS',saltLength:32}:{name:'Ed25519'},signature=await secure.subtle.sign(algorithm,record.key,new TextEncoder().encode(stamp+'GET/trade-api/ws/v2'));
      return {'KALSHI-ACCESS-KEY':record.id,'KALSHI-ACCESS-TIMESTAMP':stamp,'KALSHI-ACCESS-SIGNATURE':base64(signature)};
    }
    async function configure(config) {
      if(!validId(config?.id))throw new Error('Enter a valid Kalshi key ID');
      const candidate={id:config.id,name:typeof config.name==='string'?config.name.slice(0,100):'Kalshi read-only',key:await importKey(config.privateKeyPem,secure)};
      const data=await get('/api_keys',null,candidate),own=data.api_keys?.find(k=>(k.api_key_id||k.id)===candidate.id);
      if(!own?.scopes?.includes('read')||own.scopes.some(s=>s==='write'||s.startsWith('write::')))throw new Error('Use a read-only key without trade or transfer permissions');
      if(own.subaccount!=null&&own.subaccount!==0)throw new Error('Use a key that can read the primary account');
      await credentials.put(candidate);record=candidate;cached=undefined;marketEvents.clear();
      await storage.set({matchdayPortfolioOptOut:false});await persistStatus({ok:false,message:'Connected · checking holdings',name:record.name});
    }
    const ready=(async()=>{
      if(!credentials.available)return;
      const stored=await storage.get(['matchdayPortfolioOptOut','matchdayPortfolioCooldown',holdingsKey,directoryKey]);
      blockedUntil=Number(stored.matchdayPortfolioCooldown)||0;record=await credentials.get();
      if(record){const saved=stored[holdingsKey];cached=saved?.keyId===record.id&&saved?.version===2&&(saved.subaccount??0)===subaccount?saved:undefined;const d=stored[directoryKey];if(d?.keyId===record.id&&d.version===1&&Number.isFinite(d.at)&&d.at<=now()&&Array.isArray(d.accounts)&&d.accounts.length>0&&d.accounts.length<=64&&d.accounts.includes(0)&&d.accounts.every(n=>Number.isInteger(n)&&n>=0&&n<=63))directory={version:1,keyId:d.keyId,at:d.at,accounts:[...new Set(d.accounts)],retryAt:Number.isFinite(d.retryAt)?d.retryAt:0};status={configured:true,ok:Boolean(cached),at:cached?.at||null,name:record.name,message:'Connected · read-only · '+accountLabel};return;}
      if(!stored.matchdayPortfolioOptOut&&bootstrap){try{const config=await bootstrap();if(config)await configure(config);}catch(e){await persistStatus({ok:false,message:e.message==='Use a read-only key without trade or transfer permissions'?e.message:'Portfolio key setup failed · check Settings'});}}
    })().catch(()=>persistStatus({ok:false,message:'Private credential storage unavailable'}));
    async function resolveEvents(ticker,ancestors=new Set()) {
      if(marketEvents.has(ticker))return marketEvents.get(ticker);
      if(ancestors.has(ticker)||ancestors.size>=4)throw new Error('Portfolio combo mapping is incomplete');
      const response=await request(ORIGIN+PREFIX+'/markets/'+encodeURIComponent(ticker),{method:'GET',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw new Error('Couldn’t match every held market to its game');
      const data=await response.json(),market=data.market;
      if(market?.ticker!==ticker||!validTicker(market.event_ticker))throw new Error('Portfolio market mapping is incomplete');
      const combo=Boolean(market.mve_collection_ticker)||/^KXMVE/.test(ticker)||Array.isArray(market.mve_selected_legs)&&market.mve_selected_legs.length>0;
      const events=new Set([market.event_ticker]);let legs=0;
      if(combo){
        const selected=market.mve_selected_legs;
        if(!Array.isArray(selected)||selected.length<2||selected.length>100)throw new Error('Portfolio combo legs are incomplete');
        const next=new Set([...ancestors,ticker]);
        for(const leg of selected){
          if(!validTicker(leg.event_ticker)||!validTicker(leg.market_ticker)||!['yes','no'].includes(leg.side)||!leg.market_ticker.startsWith(leg.event_ticker+'-'))throw new Error('Portfolio combo legs are incomplete');
          events.add(leg.event_ticker);legs++;
          if(/^KXMVE/.test(leg.market_ticker)){const nested=await resolveEvents(leg.market_ticker,next);nested.events.forEach(e=>events.add(e));legs+=nested.legs;}
        }
      }
      const result={events:[...events],combo,legs};marketEvents.set(ticker,result);return result;
    }
    async function sync({force=false,maxAge=25000}={}) {
      await ready;if(!record||!authority())return {configured:false,ok:false};
      if(flight)return flight;
      if(!force&&cached&&now()-cached.at<Math.max(5000,Math.min(25000,maxAge)))return {...cached,configured:true,ok:true};
      flight=(async()=>{
        const at=now(),credential=record,tickers=new Set(),positions=new Map(),cursors=new Set();let cursor='';
        try{
          for(let page=0;page<25;page++){
            const data=await get('/portfolio/positions',{count_filter:'position',settlement_status:'unsettled',subaccount:String(subaccount),limit:'1000',...(cursor?{cursor}:{})},credential);
            if(!Array.isArray(data.market_positions)||typeof(data.cursor??'')!=='string')throw new Error('Portfolio response is incomplete');
            for(const row of data.market_positions){if(!validTicker(row.ticker))throw new Error('Portfolio market identifier is invalid');const q=quantity(row);if(q!==0){tickers.add(row.ticker);const exposure=typeof row.market_exposure_dollars==='string'&&/^\d+(?:\.\d+)?$/.test(row.market_exposure_dollars)?Number(row.market_exposure_dollars):null;const value={ticker:row.ticker,side:q>0?'yes':'no',quantity:Math.abs(q),cost:Number.isFinite(exposure)&&exposure<=Math.abs(q)?exposure:null};if(positions.has(row.ticker)&&JSON.stringify(positions.get(row.ticker))!==JSON.stringify(value))throw new Error('Portfolio duplicate positions disagree');positions.set(row.ticker,value);}}
            cursor=data.cursor||'';if(!cursor)break;
            if(cursors.has(cursor)||page===24)throw new Error('Portfolio pagination is incomplete');cursors.add(cursor);
          }
          const events=new Set();let comboMarkets=0,comboLegs=0;for(const ticker of tickers){const mapping=await resolveEvents(ticker);mapping.events.forEach(e=>events.add(e));if(mapping.combo){comboMarkets++;comboLegs+=mapping.legs;}}
          if(record!==credential||!authority())throw new Error('Portfolio key changed; waiting for a fresh sync');
          cached={version:2,at,keyId:record.id,subaccount,eventTickers:[...events],markets:tickers.size,positions:[...positions.values()],comboMarkets,comboLegs};
          await storage.set({[holdingsKey]:cached});await persistStatus({ok:true,at,name:record.name,markets:tickers.size,message:'Connected · read-only · '+accountLabel});
          return {...cached,configured:true,ok:true};
        }catch(e){const message=/^(Kalshi |Portfolio |Couldn’t match)/.test(e.message)?e.message:'Portfolio sync unavailable';await persistStatus({ok:false,at:cached?.at||null,name:record.name,message});return {configured:true,ok:false,message};}
      })().finally(()=>{flight=undefined;});
      return flight;
    }
    async function syncAccount(account,options){await ready;if(!Number.isInteger(account)||account<0||account>63)throw Error('Invalid portfolio account');if(account===subaccount)return sync(options);if(!record)return {configured:false,ok:false};if(!accounts.has(account)){const owner=record;accounts.set(account,create({fetch:request,storage,credentials,secure,now,subaccount:account,authority:()=>authority()&&record===owner}));}return accounts.get(account).sync(options);}
    async function listAccounts(){
      await ready;if(!record||!authority())return {ok:false,configured:false};
      if(directory?.keyId===record.id&&directory.at>0&&now()>=directory.at&&now()-directory.at<300000)return {ok:true,accounts:[...directory.accounts],at:directory.at};
      if(directory?.retryAt>now())return {ok:false,configured:true};
      if(directoryFlight)return directoryFlight;
      const owner=record;
      directoryFlight=(async()=>{try{
        const at=now(),data=await get('/portfolio/subaccounts/balances');
        if(!Array.isArray(data.subaccount_balances)||data.subaccount_balances.length>4096||!data.subaccount_balances.every(r=>Number.isInteger(r.subaccount_number)&&r.subaccount_number>=0&&r.subaccount_number<=63&&Number.isInteger(r.exchange_index)&&r.exchange_index>=0))throw Error('Portfolio account list is incomplete');
        const ids=[...new Set(data.subaccount_balances.map(r=>r.subaccount_number))].sort((a,b)=>a-b);if(!ids.includes(0))throw Error('Portfolio primary account is missing');
        if(record!==owner||!authority())return {ok:false};
        directory={version:1,keyId:record.id,at,accounts:ids,retryAt:0};await storage.set({[directoryKey]:directory});return {ok:true,accounts:[...ids],at};
      }catch{if(record===owner&&authority()){directory={version:1,keyId:owner.id,at:directory?.at||0,accounts:directory?.accounts||[0],retryAt:Math.max(blockedUntil,now()+30000)};await storage.set({[directoryKey]:directory}).catch(()=>{});}return {ok:false,configured:Boolean(record)};}})().finally(()=>{directoryFlight=undefined;});return directoryFlight;
    }
    async function syncAll({primary,...options}={}){
      await ready;if(!record||!authority())return {ok:false,configured:false};if(allFlight)return allFlight;
      const owner=record;
      allFlight=(async()=>{
        const listed=await listAccounts();if(!listed.ok)return {ok:false,configured:true};
        const rows=new Array(listed.accounts.length);let index=0;
        const worker=async()=>{while(index<listed.accounts.length){const i=index++,account=listed.accounts[i];rows[i]=account===0&&primary?primary:await syncAccount(account,options);}};
        await Promise.all([worker(),worker()]);
        if(record!==owner||!authority()||rows.some(r=>!r?.ok||!Number.isFinite(r.at)||!Array.isArray(r.eventTickers)))return {ok:false,configured:Boolean(record)};
        // Display identities only: never merge quantities, sides, cash or cost
        // into the primary snapshot used by the personal edition's execution.
        return {ok:true,configured:true,at:Math.min(...rows.map(r=>r.at)),eventTickers:[...new Set(rows.flatMap(r=>r.eventTickers))],accounts:[...listed.accounts]};
      })().catch(()=>({ok:false,configured:Boolean(record)})).finally(()=>{allFlight=undefined;});return allFlight;
    }
    return {ready,sync,syncAccount,listAccounts,syncAll,marketData,streamAuth,async verifyKey(id){await ready;const d=await get('/api_keys');return Array.isArray(d.api_keys)&&d.api_keys.some(k=>(k.api_key_id||k.id)===id);},configured:()=>Boolean(record),status:()=>({...status}),async connect(config){await ready;await configure(config);accounts.clear();directory=undefined;return sync({force:true});},async disconnect(){await ready;if(flight)await flight;await credentials.clear();record=null;cached=undefined;accounts.clear();directory=undefined;await storage.set({matchdayPortfolioOptOut:true});return persistStatus({ok:false,message:'Not connected'});}};
  }
  globalThis.MatchdayPortfolio={create,importKey,quantity,vault};
})();
