import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';import {generateKeyPairSync,verify,constants,webcrypto} from 'node:crypto';
const source=readFileSync(new URL('../src/portfolio.js',import.meta.url),'utf8');
const rsa=generateKeyPairSync('rsa',{modulusLength:2048}),ed=generateKeyPairSync('ed25519');
const id='11111111-1111-4111-8111-111111111111';
function load(){const c=vm.createContext({URL,URLSearchParams,AbortSignal,TextEncoder,Uint8Array,btoa,atob,crypto:webcrypto});vm.runInContext(source,c);return c.MatchdayPortfolio;}
function harness({pair=rsa}={}){
 const stored={},calls=[];let credential=null,clock=Date.now(),fail=false,badMap=false,repeat=false,scopes=['read'],rows=[{ticker:'KXTOTAL-GAME-A',position_fp:'-100.00'},{ticker:'KXTOTAL-GAME-B',position_fp:'0.00',total_traded_dollars:'99.00'}];
 const credentials={available:true,get:async()=>credential,put:async v=>{credential=v;},clear:async()=>{credential=null;}};
 const options={credentials,storage:{get:async()=>stored,set:async v=>Object.assign(stored,v)},secure:webcrypto,now:()=>clock,fetch:async(url,opt)=>{
  calls.push({url,opt});const u=new URL(url);assert.equal(u.origin,'https://api.elections.kalshi.com');assert.equal(opt.method,'GET');assert.equal(opt.credentials,'omit');
  if(u.pathname.includes('/markets/')){assert.equal(opt.headers,undefined);const ticker=decodeURIComponent(u.pathname.split('/').at(-1));return {ok:true,json:async()=>({market:{ticker:badMap?'WRONG':ticker,event_ticker:'KXTOTAL-GAME'}})};}
  assert.ok(['/trade-api/v2/api_keys','/trade-api/v2/portfolio/positions'].includes(u.pathname));assert.equal(opt.headers['KALSHI-ACCESS-KEY'],id);
  const text=Buffer.from(opt.headers['KALSHI-ACCESS-TIMESTAMP']+'GET'+u.pathname),signature=Buffer.from(opt.headers['KALSHI-ACCESS-SIGNATURE'],'base64');
  assert.equal(verify(pair===rsa?'sha256':null,text,pair===rsa?{key:pair.publicKey,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:32}:pair.publicKey,signature),true);
  if(u.pathname.endsWith('/api_keys'))return {ok:true,json:async()=>({api_keys:[{api_key_id:id,scopes}]})};
  assert.equal(u.searchParams.get('count_filter'),'position');assert.equal(u.searchParams.get('settlement_status'),'unsettled');assert.equal(u.searchParams.get('subaccount'),'0');assert.equal(u.searchParams.has('exchange_index'),false);
  if(fail)return {ok:false,status:429,headers:{get:()=> '3600'}};
  return {ok:true,json:async()=>({market_positions:rows,cursor:repeat?'same':''})};
 }};
 return {stored,calls,options,credentials,get credential(){return credential;},set rows(v){rows=v;},set scopes(v){scopes=v;},set fail(v){fail=v;},set repeat(v){repeat=v;},set badMap(v){badMap=v;},advance:n=>clock+=n,config:{id,privateKeyPem:pair.privateKey.export({format:'pem',type:pair===rsa?'pkcs1':'pkcs8'}),name:'Read only'}};
}
test('signed read-only portfolio uses PKCS#1 RSA and Ed25519, stores a non-extractable key, and counts net holdings only',async()=>{
 for(const pair of [rsa,ed]){
  const h=harness({pair}),s=load(),client=s.create(h.options),result=await client.connect(h.config);
  assert.equal(result.ok,true);assert.deepEqual(Array.from(result.eventTickers),['KXTOTAL-GAME']);assert.equal(result.markets,1);assert.equal(h.credential.key.extractable,false);assert.equal(h.credential.privateKeyPem,undefined);
  assert.doesNotMatch(JSON.stringify(h.stored),/BEGIN.*PRIVATE KEY|privateKeyPem|KALSHI-ACCESS-SIGNATURE/);
  const n=h.calls.length;await client.sync();assert.equal(h.calls.length,n);
  h.rows=[];h.advance(30000);const sold=await client.sync({force:true});assert.equal(sold.ok,true);assert.equal(sold.eventTickers.length,0);
 }
});
test('portfolio rejects trading keys, inconsistent quantities, unresolved markets and incomplete pagination',async()=>{
 const s=load(),h=harness(),client=s.create(h.options);h.scopes=['read','write::trade'];await assert.rejects(client.connect(h.config),/read-only/);assert.equal(h.credential,null);
 h.scopes=['read'];assert.equal((await client.connect(h.config)).ok,true);const last=h.stored.matchdayApiHoldings;
 h.rows=[{ticker:'KXTOTAL-GAME-C',position_fp:'—'}];h.advance(30000);assert.equal((await client.sync({force:true})).ok,false);assert.equal(h.stored.matchdayApiHoldings,last);
 h.rows=[{ticker:'KXTOTAL-GAME-C',position_fp:'5.00',position:6}];assert.equal((await client.sync({force:true})).ok,false);
 h.rows=[{ticker:'KXTOTAL-GAME-C',position_fp:'5.00'}];h.badMap=true;assert.equal((await client.sync({force:true})).ok,false);assert.equal(h.stored.matchdayApiHoldings,last);
 h.badMap=false;h.repeat=true;assert.equal((await client.sync({force:true})).ok,false);assert.equal(h.stored.matchdayApiHoldings,last);
});
test('a rate-limited or failed read preserves the last complete snapshot, persists cooldown and allows disconnect',async()=>{
 const s=load(),h=harness(),client=s.create(h.options);await client.connect(h.config);const last=h.stored.matchdayApiHoldings;
 h.advance(30000);h.fail=true;assert.equal((await client.sync({force:true})).ok,false);assert.equal(h.stored.matchdayApiHoldings,last);
 const calls=h.calls.length,restarted=s.create(h.options);await restarted.sync({force:true});assert.equal(h.calls.length,calls);assert.equal(restarted.status().ok,false);
 await restarted.disconnect();assert.equal(h.credential,null);assert.equal(h.stored.matchdayPortfolioOptOut,true);assert.equal((await restarted.sync()).configured,false);
});
test('multi-page reads combine holdings and never infer entry from money traded or event cost',async()=>{
 const h=harness(),original=h.options.fetch;let pages=0;
 h.options.fetch=async(url,opt)=>{const result=await original(url,opt);if(new URL(url).pathname.endsWith('/portfolio/positions')){pages++;const p=new URL(url).searchParams.get('cursor');return {ok:true,json:async()=>p?{market_positions:[{ticker:'KXTOTAL-GAME-C',position_fp:'0.00'}],event_positions:[{event_ticker:'KXOTHER-NONE',total_cost_dollars:'100'}],cursor:''}:{market_positions:[{ticker:'KXTOTAL-GAME-A',position_fp:'-5.50'}],cursor:'next'}};}return result;};
 const client=load().create(h.options),result=await client.connect(h.config);assert.equal(pages,2);assert.equal(result.ok,true);assert.equal(result.markets,1);assert.deepEqual(Array.from(result.eventTickers),['KXTOTAL-GAME']);
});
test('held combos expand only their selected legs, deduplicate games across direct/other combos, and clear only the last remaining position',async()=>{
 const h=harness(),base=h.options.fetch,combo='KXMVESPORTS-COMBO-ONE',other='KXMVESPORTS-SECOND-TWO';
 const legs=[{event_ticker:'KXNFLTOTAL-A',market_ticker:'KXNFLTOTAL-A-YES',side:'yes'},{event_ticker:'KXNHLGAME-B',market_ticker:'KXNHLGAME-B-HOME',side:'no'}];
 h.options.fetch=async(url,opt)=>{
  const t=decodeURIComponent(new URL(url).pathname.split('/').at(-1));
  if(t===combo||t===other){assert.equal(opt.method,'GET');assert.equal(opt.headers,undefined);return {ok:true,json:async()=>({market:{ticker:t,event_ticker:t===combo?'KXMVESPORTS-COMBO':'KXMVESPORTS-SECOND',mve_collection_ticker:'KXMVESPORTS-R',mve_selected_legs:t===combo?legs:[legs[1],{event_ticker:'KXSOCCERGAME-C',market_ticker:'KXSOCCERGAME-C-YES',side:'yes'}],associated_events:[{event_ticker:'KXUNRELATED-NOTHELD'}]}})};}
  if(t==='KXNFLTOTAL-A-YES')return {ok:true,json:async()=>({market:{ticker:t,event_ticker:'KXNFLTOTAL-A'}})};
  return base(url,opt);
 };
 h.rows=[{ticker:combo,position_fp:'100.00'},{ticker:other,position_fp:'-20.00'},{ticker:'KXNFLTOTAL-A-YES',position_fp:'10.00'},{ticker:'KXMVEEMPTY-NOTHELD-ZERO',position_fp:'0.00',total_traded_dollars:'1000'}];
 const client=load().create(h.options),r=await client.connect(h.config);assert.equal(r.ok,true);assert.equal(r.comboMarkets,2);assert.equal(r.comboLegs,4);assert.equal(r.markets,3);assert.equal(r.eventTickers.filter(t=>t==='KXNHLGAME-B').length,1);assert.ok(r.eventTickers.includes('KXNFLTOTAL-A'));assert.ok(r.eventTickers.includes('KXSOCCERGAME-C'));assert.ok(!r.eventTickers.includes('KXUNRELATED-NOTHELD'));assert.equal(r.version,2);
 h.rows=[{ticker:other,position_fp:'1.00'},{ticker:'KXNFLTOTAL-A-YES',position_fp:'5.00'}];h.advance(30000);const oneSold=await client.sync({force:true});assert.ok(oneSold.eventTickers.includes('KXNFLTOTAL-A'));assert.ok(oneSold.eventTickers.includes('KXNHLGAME-B'));
 h.rows=[{ticker:'KXNFLTOTAL-A-YES',position_fp:'5.00'}];h.advance(30000);const combosSold=await client.sync({force:true});assert.deepEqual(Array.from(combosSold.eventTickers),['KXNFLTOTAL-A']);
 h.rows=[];h.advance(30000);assert.equal((await client.sync({force:true})).eventTickers.length,0);
});
test('missing or contradictory combo legs fail the entire snapshot rather than marking unrelated games or clearing previous entries',async()=>{
 const h=harness(),base=h.options.fetch,t='KXMVEFOOTBALL-UNKNOWN-MARKET';let selected;
 h.options.fetch=async(url,opt)=>url.includes('/markets/'+t)?{ok:true,json:async()=>({market:{ticker:t,event_ticker:'KXMVEFOOTBALL-UNKNOWN',mve_collection_ticker:'KXMVEFOOTBALL-R',mve_selected_legs:selected}})}:base(url,opt);
 const client=load().create(h.options);await client.connect(h.config);const old=h.stored.matchdayApiHoldings;h.rows=[{ticker:t,position_fp:'2.00'}];
 for(const legs of [undefined,[],[{event_ticker:'KXNFLGAME-A',market_ticker:'KXNFLGAME-A-YES',side:'yes'}],[{event_ticker:'KXNFLGAME-A',market_ticker:'KXOTHER-WRONG-YES',side:'yes'},{event_ticker:'KXNFLGAME-B',market_ticker:'KXNFLGAME-B-NO',side:'no'}]]){
  selected=legs;h.advance(30000);assert.equal((await client.sync({force:true})).ok,false);assert.equal(h.stored.matchdayApiHoldings,old);
 }
});

test('paper metadata preserves exact net side, fractional size and available cost basis without exposing credentials',async()=>{
 const h=harness();h.rows=[{ticker:'KXTOTAL-GAME-A',position_fp:'-5.50',market_exposure_dollars:'4.1250'},{ticker:'KXTOTAL-GAME-B',position_fp:'2.00'}];const r=await load().create(h.options).connect(h.config);assert.equal(r.positions[0].side,'no');assert.equal(r.positions[0].quantity,5.5);assert.equal(r.positions[0].cost,4.125);assert.equal(r.positions[1].cost,null);assert.doesNotMatch(JSON.stringify(r.positions),/key|PRIVATE|SIGNATURE/);
});

test('public 15m market reads use the existing non-extractable read-only key and cannot sign other origins or writes',async()=>{
 const h=harness(),original=h.options.fetch;let marketCalls=0;
 h.options.fetch=async(url,opt)=>{const u=new URL(url);if(u.pathname==='/trade-api/v2/markets'||u.pathname==='/trade-api/v2/series/KXNATGAS15M'){marketCalls++;assert.equal(opt.method,'GET');assert.equal(opt.credentials,'omit');assert.equal(opt.headers['KALSHI-ACCESS-KEY'],id);assert.equal(verify('sha256',Buffer.from(opt.headers['KALSHI-ACCESS-TIMESTAMP']+'GET'+u.pathname),{key:rsa.publicKey,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:32},Buffer.from(opt.headers['KALSHI-ACCESS-SIGNATURE'],'base64')),true);return {ok:true,status:200,json:async()=>({markets:[]})};}return original(url,opt);};
 const client=load().create(h.options);await client.connect(h.config);const url='https://api.elections.kalshi.com/trade-api/v2/markets?limit=1000';assert.equal((await client.marketData(url)).ok,true);assert.equal(marketCalls,1);assert.equal((await client.marketData('https://api.elections.kalshi.com/trade-api/v2/series/KXNATGAS15M')).ok,true);assert.equal(marketCalls,2);await assert.rejects(client.marketData('https://api.elections.kalshi.com/trade-api/v2/series/OTHER'),/read unavailable/);await assert.rejects(client.marketData(url,{method:'POST',body:'x'}),/read unavailable/);await assert.rejects(client.marketData('https://example.com/trade-api/v2/markets'),/read unavailable/);await assert.rejects(client.marketData('https://api.elections.kalshi.com/trade-api/v2/portfolio/events/orders'),/read unavailable/);
});

test('WebSocket authentication signs only the fixed read-only handshake and disconnect removes access',async()=>{
 const h=harness(),client=load().create(h.options);assert.equal(await client.streamAuth(),null);await client.connect(h.config);
 const headers=await client.streamAuth();assert.equal(headers['KALSHI-ACCESS-KEY'],id);assert.equal(verify('sha256',Buffer.from(headers['KALSHI-ACCESS-TIMESTAMP']+'GET/trade-api/ws/v2'),{key:rsa.publicKey,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:32},Buffer.from(headers['KALSHI-ACCESS-SIGNATURE'],'base64')),true);assert.equal(h.credential.key.extractable,false);await client.disconnect();assert.equal(await client.streamAuth(),null);
});
test('read-only subaccount snapshots are signed, cached and persisted independently without changing default primary positions',async()=>{
 const h=harness(),base=h.options.fetch;let extraReads=0;
 h.options.fetch=async(url,opt)=>{const u=new URL(url);if(u.pathname.endsWith('/portfolio/positions')&&u.searchParams.get('subaccount')==='1'){extraReads++;assert.equal(opt.method,'GET');assert.equal(opt.credentials,'omit');assert.ok(opt.headers['KALSHI-ACCESS-SIGNATURE']);return {ok:true,json:async()=>({market_positions:[{ticker:'KXSUBTOTAL-OTHER-5',position_fp:'-20.00'}],cursor:''})};}if(u.pathname.endsWith('/markets/KXSUBTOTAL-OTHER-5'))return {ok:true,json:async()=>({market:{ticker:'KXSUBTOTAL-OTHER-5',event_ticker:'KXSUBTOTAL-OTHER'}})};return base(url,opt);};
 let client=load().create(h.options);await client.connect(h.config);const primary=h.stored.matchdayApiHoldings;let extra=await client.syncAccount(1);assert.equal(extra.ok,true);assert.equal(extra.subaccount,1);assert.deepEqual(Array.from(extra.eventTickers),['KXSUBTOTAL-OTHER']);assert.equal(h.stored.matchdayApiHoldings,primary);assert.equal((await client.sync()).eventTickers[0],'KXTOTAL-GAME');assert.equal((await client.sync()).positions[0].ticker,'KXTOTAL-GAME-A');
 await client.syncAccount(1);assert.equal(extraReads,1);client=load().create(h.options);await client.ready;extra=await client.syncAccount(1);assert.equal(extraReads,1,'reload reuses the original account-scoped cache');assert.equal(extra.at,primary.at);assert.equal(h.stored.matchdayApiHoldingsAccount1.subaccount,1);for(const n of [-1,64,1.5,'1'])await assert.rejects(client.syncAccount(n),/Invalid portfolio account/);
 await client.disconnect();assert.equal((await client.syncAccount(1)).configured,false);assert.equal(extraReads,1);
});
test('a subaccount rate limit blocks other portfolio readers across cached clients and worker restart',async()=>{
 const h=harness(),base=h.options.fetch;let reads=0;h.options.fetch=async(url,opt)=>{if(new URL(url).searchParams.get('subaccount')==='1'){reads++;return {ok:false,status:429,headers:{get:()=> '600'}};}return base(url,opt);};const client=load().create(h.options);await client.connect(h.config);h.advance(30000);assert.equal((await client.syncAccount(1)).ok,false);const count=h.calls.length;assert.equal((await client.sync({force:true})).ok,false);assert.equal(h.calls.length,count);const next=load().create(h.options);assert.equal((await next.syncAccount(1,{force:true})).ok,false);assert.equal(reads,1);
});
test('all-account display discovers zero-cash accounts, deduplicates exchange rows and events, preserves primary positions and reuses caches after restart',async()=>{
 const h=harness(),base=h.options.fetch,counts=new Map();let ids=[0,1,2,3],failAccount=null;
 h.options.fetch=async(url,opt)=>{
  const u=new URL(url);if(u.pathname.endsWith('/portfolio/subaccounts/balances')){counts.set('list',(counts.get('list')||0)+1);assert.equal(opt.method,'GET');assert.equal(verify('sha256',Buffer.from(opt.headers['KALSHI-ACCESS-TIMESTAMP']+'GET'+u.pathname),{key:rsa.publicKey,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:32},Buffer.from(opt.headers['KALSHI-ACCESS-SIGNATURE'],'base64')),true);return {ok:true,json:async()=>({subaccount_balances:[...ids.map(subaccount_number=>({subaccount_number,exchange_index:0,balance:'0.0000'})),{subaccount_number:2,exchange_index:1,balance:'0.0000'}]})};}
  if(u.pathname.endsWith('/portfolio/positions')&&u.searchParams.get('subaccount')!=='0'){const a=Number(u.searchParams.get('subaccount'));counts.set(a,(counts.get(a)||0)+1);if(a===failAccount)return {ok:false,status:503};return {ok:true,json:async()=>({market_positions:a===3?[]:[{ticker:'KXSUBGAME-SHARED-YES',position_fp:a===1?'20.00':'-20.00'}],cursor:''})};}
  if(u.pathname.endsWith('/markets/KXSUBGAME-SHARED-YES'))return {ok:true,json:async()=>({market:{ticker:'KXSUBGAME-SHARED-YES',event_ticker:'KXSUBGAME-SHARED'}})};return base(url,opt);
 };
 let client=load().create(h.options);const primary=await client.connect(h.config),raw=h.stored.matchdayApiHoldings;let [a,b]=await Promise.all([client.syncAll({primary}),client.syncAll({primary})]);assert.equal(a.ok,true);assert.deepEqual(Array.from(a.accounts),[0,1,2,3]);assert.deepEqual(Array.from(a.eventTickers),['KXTOTAL-GAME','KXSUBGAME-SHARED']);assert.deepEqual(Array.from(b.eventTickers),Array.from(a.eventTickers));assert.equal(a.positions,undefined);assert.equal(a.balance,undefined);assert.equal(h.stored.matchdayApiHoldings,raw);assert.equal(counts.get('list'),1);for(const n of [1,2,3])assert.equal(counts.get(n),1);assert.doesNotMatch(JSON.stringify(h.stored.matchdayPortfolioAccounts),/balance|positions/);
 const calls=h.calls.length;client=load().create(h.options);await client.ready;a=await client.syncAll();assert.equal(a.ok,true);assert.equal(a.at,primary.at);assert.equal(h.calls.length,calls);assert.equal(counts.get('list'),1);for(const n of [1,2,3])assert.equal(counts.get(n),1,'restart cannot re-fetch fresh account positions');
 h.advance(30000);failAccount=2;a=await client.syncAll();assert.equal(a.ok,false);assert.equal(h.stored.matchdayApiHoldingsAccount2.at,primary.at,'failed account preserves original proof');assert.equal(counts.get('list'),1);failAccount=null;
 h.advance(300001);ids.push(4);a=await client.syncAll();assert.equal(a.ok,true);assert.deepEqual(Array.from(a.accounts),[0,1,2,3,4]);assert.equal(counts.get('list'),2);assert.equal(counts.get(4),1);
});
test('account-directory failures persist retry/cooldown and cannot turn an incomplete account set into clearing authority',async()=>{
 const h=harness(),base=h.options.fetch;let lists=0,mode='malformed';h.options.fetch=async(url,opt)=>{if(url.endsWith('/portfolio/subaccounts/balances')){lists++;return mode==='429'?{ok:false,status:429,headers:{get:()=> '600'}}:{ok:true,json:async()=>({subaccount_balances:[{subaccount_number:64,exchange_index:0}]})};}return base(url,opt);};let client=load().create(h.options);await client.connect(h.config);assert.equal((await client.syncAll()).ok,false);assert.equal(lists,1);client=load().create(h.options);assert.equal((await client.syncAll()).ok,false);assert.equal(lists,1);h.advance(30001);mode='429';assert.equal((await client.syncAll()).ok,false);assert.equal(lists,2);client=load().create(h.options);h.advance(30001);assert.equal((await client.syncAll()).ok,false);assert.equal(lists,2);assert.ok(h.stored.matchdayPortfolioCooldown>Date.now());
});
