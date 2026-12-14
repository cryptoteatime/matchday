// Deterministic complete raw window for UI/availability fixtures. A flat final
// minute keeps their chosen chart level unchanged; live ingestion is tested
// separately with independently moving raw and averaged prices.
export function settlementRaw(asset,at,value){
 return {asset,at,observedAt:at,source:'Kalshi CF raw index',value,tail:Array.from({length:61},(_,i)=>[at-(60-i)*1000,value]),volatility:[{seconds:1800,count:1800,rms:0}]};
}
export function withSettlementRaw(c,asset='BTC'){
 const last=c?.points?.at(-1);return last?{...c,rawIndex:settlementRaw(asset,last[0],last[1])}:c;
}
