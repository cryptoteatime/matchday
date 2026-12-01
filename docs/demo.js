// Synthetic preview only. No credentials, browser storage, feeds or orders.
(() => {
 const store={matchdayPreferences:{hiddenSports:['basketball'],showUpcoming:true,liveBackup:true,marketMode:'expanded'},matchdayFavorites:['demo-soccer'],matchdayTracking:{entered:['demo-hockey']}},listeners=[];
 const games=()=>{
  const at=Date.now(),start=new Date(at-3600000).toISOString(),base={start,live:true,receivedAt:at,marketKinds:['total','spread'],comboEligible:true,url:'https://kalshi.com/',homeIndex:0};
  return [
   {...base,id:'demo-soccer',sport:'soccer',title:'Harbor FC vs Summit Athletic',league:'Demo league',score:'2 – 1',homeScore:2,awayScore:1,total:3,elapsedMinutes:72,remaining:1080,stage:"2nd · 72′",scoringPrior:{home:1.6,away:1.3},soccerStats:{ok:true,source:'Demo',at,stats:{home:{shots:14,onTarget:6,possession:58},away:{shots:8,onTarget:3,possession:42}}}},
   {...base,id:'demo-hockey',sport:'hockey',title:'Glacier at Harbor',homeIndex:1,league:'Demo league',score:'1 – 2',homeScore:2,awayScore:1,total:3,remaining:620,stage:'P3 · 10:20',hockeyLive:{ok:true,source:'Demo',at,live:true,remaining:620,homeScore:2,awayScore:1,shots:{home:29,away:22}}},
   {...base,id:'demo-next',sport:'soccer',title:'River City vs Northside',live:false,future:true,start:new Date(at+7200000).toISOString(),stage:'Upcoming',score:'',remaining:null}
  ];
 };
 function board(){const at=Date.now(),close=at+100000,open=close-900000;return {checkedAt:at,nextClose:close,rows:['BTC','ETH','SOL'].map((asset,i)=>{
  const value=[95000,3200,150][i],scale=[55,3,.2][i],id=`KX${asset}15M-DEMO-15`,event=`KX${asset}15M-DEMO`,lead=Array.from({length:7201},(_,n)=>{const phase=n-3600;return [at-(7200-n)*1000,value+scale*(Math.sin(phase/330)*.6+Math.sin(phase/100)*.12+phase/3600)];}),points=lead.slice(-3601);
  return {market:{id,event,series:`KX${asset}15M`,asset,title:asset,open,close,method:'average60',comparison:'greater_or_equal',strike:value+scale*.1,digits:2,quoteAt:at,yesAsk:[.93,.86,.65][i],noAsk:[.08,.15,.36][i],url:'https://kalshi.com/'},chart:{event,method:'average60',source:'Synthetic demo',receivedAt:at,points:points.slice(-1801),historyPoints:points,historyGaps:[],indicatorPoints:MatchdayFifteenIndicators.minuteCloses(lead),indicatorGaps:[]}};
 })};}
 window.chrome={
  storage:{local:{get:async()=>structuredClone(store),set:async values=>{const changes=Object.fromEntries(Object.entries(values).map(([key,newValue])=>[key,{oldValue:store[key],newValue}]));Object.assign(store,structuredClone(values));for(const listener of listeners)listener(changes,'local');}},onChanged:{addListener:fn=>listeners.push(fn)}},
  runtime:{id:'matchday-demo',onMessage:{addListener(){}},sendMessage:async message=>{
   if(message.type==='matchday:scores')return {ok:true,games:games(),fetchedAt:Date.now()};
   if(['matchday:fifteen','matchday:fifteen-quotes'].includes(message.type))return {ok:true,...board()};
   if(message.type==='matchday:updates')return {ok:true,current:'1.70.0',available:false,checkedAt:Date.now()};
   if(message.type==='matchday:prediction-report')return {ok:true,data:{games:0,snapshots:0,verified:0,metrics:[]}};
   return {ok:false};
  }},tabs:{create:async()=>{},update:async()=>{}}
 };
 window.fetch=async()=>{throw Error('Offline demo');};
 window.addEventListener('DOMContentLoaded',()=>setTimeout(()=>{
  const view=new URLSearchParams(location.search).get('view');
  if(view==='fifteen')document.querySelector('[data-view="fifteen"]')?.click();
  if(view==='forecasts'){
   document.getElementById('settings-toggle').click();document.getElementById('settings-tab-forecasts').click();
   const model=document.getElementById('forecast-sport');model.value='soccer';model.dispatchEvent(new Event('change',{bubbles:true}));
  }
 },100));
})();
