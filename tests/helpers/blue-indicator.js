import {PLAN} from '../../scripts/review-blue-indicators.js';
export const start=PLAN.futureOpenAtOrAfter,plain=x=>JSON.parse(JSON.stringify(x));
export function record(i,{asset='BTC',side='yes',seconds=300,won=i%3!==0,adverse=i%2===0}={}){
 const open=start+i*3600000,close=open+900000,at=close-seconds*1000,sourceAt=at-1000,quoteAt=at-200,modelVersion=PLAN.modelVersion;
 const signal={at,sourceAt,quoteAt,seconds,side,mode:'ready',ask:.9,bid:.89,probability:.97,yes:side==='yes'?.97:.03,value:101,strike:100,horizon:seconds+1,method:'close',comparison:'greater_or_equal',digits:2,origin:'sidebar-watchlist'};
 const emaValue=adverse?99:101;
 signal.indicators={version:PLAN.indicatorVersion,at,sourceAt,quoteAt,id:`KX${asset}15M-TEST${i}`,modelVersion,method:signal.method,comparison:signal.comparison,strike:100,digits:2,value:101,receivedAt:at-500,chartMatched:true,ema:{version:'ema-strike-1',sourceAt,values:[emaValue,emaValue],distanceToStrike:[emaValue-100,emaValue-100],slopesPerMinute:adverse?[-1,-1]:[1,1],warmupSeconds:1800,eligible:true,boundarySide:adverse?'no':'yes'},stochRsi:{version:'stoch-rsi-1',parameters:[14,14,3,3],scale:100,sourceAt,receivedAt:at-500,available:true,k:adverse?85:50,d:adverse?90:40,previousAt:sourceAt-60000,previous:[50,40],slopesPerMinute:adverse?[-1,1]:[1,1],crossover:adverse?'bearish':null,crossoverBetween:adverse?[sourceAt-60000,sourceAt]:null},liquidity:{source:'Kalshi contract',volume:100+i,volumeAt:quoteAt,quoteAt,volumeDelta:5+i,volumeSeconds:30,previousVolumeAt:quoteAt-30000}};
 return {id:signal.indicators.id,asset,open,close,blueObservations:[{version:PLAN.recordingVersion,modelVersion,first:signal}],outcome:{source:'Kalshi confirmed settlement',nativeStatus:'settled',at:close+1000,result:won?side:side==='yes'?'no':'yes'}};
}
export const data=records=>({schema:1,kind:'matchday-fifteen-paper',exportedAt:Math.max(start,...records.map(r=>r.close))+600000,records});
export const fixtures=(n=100)=>Array.from({length:n},(_,i)=>record(i));
