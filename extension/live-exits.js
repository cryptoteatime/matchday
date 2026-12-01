(() => {
  'use strict';
  const ORIGIN='https://api.elections.kalshi.com',PREFIX='/trade-api/v2',valid=t=>/^KX[A-Z0-9]+15M-[A-Z0-9-]+$/.test(t||''),finite=Number.isFinite;
  function orderFor(p,bid,clientId){
    if(!valid(p.ticker)||!['yes','no'].includes(p.side)||!finite(p.quantity)||p.quantity<.01||Math.abs(p.quantity*100-Math.round(p.quantity*100))>1e-8||!finite(bid)||bid<=0||bid>=1)throw Error('Invalid reducing exit');
    return {ticker:p.ticker,side:p.side==='yes'?'ask':'bid',count:(Math.round(p.quantity*100)/100).toFixed(2),price:(p.side==='yes'?Math.ceil((bid-1e-10)*10000)/10000:Math.floor((1-bid+1e-10)*10000)/10000).toFixed(4),client_order_id:clientId,time_in_force:'immediate_or_cancel',reduce_only:true,subaccount:0,self_trade_prevention_type:'taker_at_cross',cancel_order_on_pause:true};
  }
  function create({storage,fetch:request,secure=globalThis.crypto,credentials=globalThis.MatchdayPortfolio?.vault?.('kalshi-exits')||{get:async()=>null},verifyKey,validate,now=Date.now}={}){
    let credential,queue=Promise.resolve();const ready=credentials.get().then(c=>credential=c).catch(()=>{});
    const serial=fn=>{const p=queue.then(fn);queue=p.catch(()=>{});return p;};
    const control=async()=>((await storage.get('matchdayLiveExitControl')).matchdayLiveExitControl||{enabled:false});
    async function disable(message='Live exits off'){await storage.set({matchdayLiveExitControl:{enabled:false,at:now()},matchdayLiveExitStatus:{configured:!!credential,enabled:false,message}});}
    async function signed(method,path,body,c=credential){
      if(!c)throw Error('Connect a separate trade key first');
      if(!(method==='GET'&&['/api_keys','/portfolio/positions'].includes(path)||method==='POST'&&path==='/portfolio/events/orders'))throw Error('Exit endpoint unavailable');
      const stamp=String(now()),algorithm=c.key.algorithm.name==='RSA-PSS'?{name:'RSA-PSS',saltLength:32}:{name:'Ed25519'},sig=await secure.subtle.sign(algorithm,c.key,new TextEncoder().encode(stamp+method+PREFIX+path));
      const r=await request(ORIGIN+PREFIX+path+(method==='GET'&&body?'?'+new URLSearchParams(body):''),{method,credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json','KALSHI-ACCESS-KEY':c.id,'KALSHI-ACCESS-TIMESTAMP':stamp,'KALSHI-ACCESS-SIGNATURE':btoa(String.fromCharCode(...new Uint8Array(sig)))},...(method==='POST'?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
      if(!r.ok)throw Error('Live exit request rejected');return r.json();
    }
    async function status(){await ready;const c=await control(),s=(await storage.get('matchdayLiveExitStatus')).matchdayLiveExitStatus;return {configured:!!credential,enabled:c.enabled===true,message:s?.message||(credential?'Live exits off':'Connect a separate trade key to enable live exits')};}
    async function connect(config){await ready;await disable();if(!/^[a-f0-9-]{36}$/i.test(config?.id||''))throw Error('Enter a valid exit key ID');if(!await verifyKey(config.id))throw Error('Exit key must belong to the connected portfolio account');const c={id:config.id,key:await MatchdayPortfolio.importKey(config.pem,secure)},d=await signed('GET','/api_keys',null,c),own=d.api_keys?.find(k=>(k.api_key_id||k.id)===c.id);if(!own?.scopes?.includes('read')||!own.scopes.includes('write::trade')||own.scopes.some(s=>s!=='read'&&s!=='write::trade')||own.subaccount!=null&&own.subaccount!==0)throw Error('Use primary-account read and write::trade permissions only');await credentials.put(c);credential=c;await disable('Exit key connected · live exits off');return status();}
    async function enable(rules){await ready;if(!credential)throw Error('Connect a separate trade key first');if(!rules?.enabled||!finite(rules.confidence)||rules.confidence<.5||rules.confidence>.99||!finite(rules.drop)||rules.drop<.01||rules.drop>.5||!finite(rules.minProfit)||rules.minProfit<0||!finite(rules.reservePerContract)||rules.reservePerContract<0||rules.reservePerContract>1)throw Error('Save and review the exit rules first');const journal=(await storage.get('matchdayLiveExitJournal')).matchdayLiveExitJournal||[];if(journal.some(r=>r.state==='pending'||r.state==='unknown'))throw Error('An earlier order needs reconciliation before live exits can resume');await storage.set({matchdayLiveExitControl:{enabled:true,at:now(),modelVersion:MatchdayFifteen.VERSION,rules:{...rules}},matchdayLiveExitStatus:{configured:true,enabled:true,message:'Live exits enabled · reducing orders only'}});return status();}
    async function execute(candidate){return serial(async()=>{
      await ready;let c=await control();if(c.enabled!==true||!credential)return {state:'off'};const enabledAt=c.at;
      if(c.modelVersion!==MatchdayFifteen.VERSION){await disable('Model changed · review rules before enabling live exits');return {state:'off'};}
      const journal=(await storage.get('matchdayLiveExitJournal')).matchdayLiveExitJournal||[];
      if(journal.some(r=>['pending','unknown'].includes(r.state))){await disable('Order status unknown · live exits paused');return {state:'blocked'};}
      if(journal.some(r=>r.fingerprint===candidate.fingerprint&&r.ticker===candidate.ticker&&(r.state==='filled'||r.state==='pending'||r.state==='unknown'||r.state==='unfilled'&&now()-r.at<10000)))return {state:'already-attempted'};
      if(verifyKey&&!await verifyKey(credential.id)){await disable('Portfolio account changed · live exits off');return {state:'off'};}
      const d=await signed('GET','/portfolio/positions',{ticker:candidate.ticker,count_filter:'position',settlement_status:'unsettled',subaccount:'0',limit:'1000'});
      if(!Array.isArray(d.market_positions)||d.cursor)throw Error('Live holdings are incomplete');const row=d.market_positions.find(p=>p.ticker===candidate.ticker),q=row?MatchdayPortfolio.quantity(row):0;
      if(!q||row.netting_enabled===false||(q>0?'yes':'no')!==candidate.side)return {state:'no-position'};
      const cost=typeof row.market_exposure_dollars==='string'?Number(row.market_exposure_dollars):NaN,p={ticker:candidate.ticker,side:q>0?'yes':'no',quantity:Math.min(Math.abs(q),candidate.quantity),cost};
      // Position changes require a new observation, not a guessed partial cost basis.
      if(p.quantity!==candidate.quantity||Math.abs(q)!==candidate.quantity||cost!==candidate.cost)return {state:'position-changed'};
      const current=await validate(candidate),rules=c.rules;
      if(!current||!['sourceAt','bookAt','close','bid','size','probability'].every(k=>finite(current[k]))||current.bid<=0||current.bid>=1||current.probability<0||current.probability>1||current.modelVersion!==c.modelVersion||now()-current.sourceAt>12000||now()<current.sourceAt||now()-current.bookAt>12000||now()<current.bookAt||current.close<=now()||!finite(current.bid)||current.size<p.quantity||!finite(current.probability)||current.probability>=rules.confidence&&candidate.peak-current.probability<rules.drop||p.quantity*(current.bid-rules.reservePerContract)-cost<rules.minProfit)return {state:'evidence-changed'};
      c=await control();if(c.enabled!==true||c.at!==enabledAt)return {state:'off'};
      const id=secure.randomUUID(),body=orderFor(p,current.bid,id),entry={ticker:p.ticker,fingerprint:candidate.fingerprint,clientId:id,at:now(),state:'pending',side:p.side,quantity:p.quantity};journal.push(entry);if(journal.length>500)journal.splice(0,journal.length-500);await storage.set({matchdayLiveExitJournal:journal});
      // Re-check the kill switch after durable intent, immediately before POST.
      const lastControl=await control();if(!lastControl.enabled||lastControl.at!==enabledAt){entry.state='canceled-before-submit';await storage.set({matchdayLiveExitJournal:journal});return {state:entry.state};}
      try{const result=await signed('POST','/portfolio/events/orders',body);const filled=Number(result.fill_count),remaining=Number(result.remaining_count);if(typeof result.order_id!=='string'||!finite(filled)||filled<0||filled>p.quantity||!finite(remaining)||remaining<0||remaining>p.quantity||filled+remaining>p.quantity+1e-8)throw Error('Incomplete order receipt');entry.state=filled>0?'filled':'unfilled';entry.filled=filled;entry.remaining=remaining;entry.orderId=result.order_id;entry.averageFillPrice=result.average_fill_price??null;entry.fee=result.average_fee_paid??null;await storage.set({matchdayLiveExitJournal:journal,matchdayLiveExitStatus:{configured:true,enabled:true,message:filled>0?'Live exit filled '+filled+' contracts':'Live exit had no fill'}});return {state:entry.state,filled};}
      catch{entry.state='unknown';await storage.set({matchdayLiveExitJournal:journal});await disable('Order result unknown · verify on Kalshi before resuming');return {state:'unknown'};}
    }).catch(async()=>{await disable('Live validation failed · exits paused');return {state:'blocked'};});}
    return {status,connect,enable,disable,execute,async reconcileRules(rules){const c=await control();if(c.enabled&&JSON.stringify(c.rules)!==JSON.stringify(rules))await disable('Exit rules changed · review before re-enabling');},async disconnect(){await ready;await disable();await credentials.clear();credential=null;return status();}};
  }
  globalThis.MatchdayLiveExits=Object.freeze({create,orderFor});
})();
