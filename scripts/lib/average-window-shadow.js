// Offline research only. This module is never loaded by the extension.
// Equal one-second samples of a raw index with zero-drift independent future
// increments. Returns moments, not a calibrated win probability.
export function conditionalAverageWindow({history,horizon,perSecondSigma,window=60}){
 if(!Array.isArray(history)||history.length!==window+1||!Number.isInteger(window)||window<2||!Number.isInteger(horizon)||horizon<1||horizon>900||!Number.isFinite(perSecondSigma)||perSecondSigma<0)throw Error('Invalid shadow inputs');
 for(let i=0;i<history.length;i++)if(!Number.isFinite(history[i]?.[0])||history[i][0]!==i-window||!Number.isFinite(history[i][1])||history[i][1]<=0)throw Error('Complete raw-index second grid required');
 const spot=history.at(-1)[1],lookup=new Map(history);let sum=0,known=0;const future=[];
 // A window ending at h is [h-window, h), matching the provider's exclusive end.
 for(let second=horizon-window;second<horizon;second++){if(second<=0){sum+=lookup.get(second);known++;}else{sum+=spot;future.push(second);}}
 let varianceWeight=0;for(let step=1;step<horizon;step++){const weight=future.filter(second=>second>=step).length/window;varianceWeight+=weight*weight;}
 return {mean:sum/window,sigma:perSecondSigma*Math.sqrt(varianceWeight),knownSamples:known,futureSamples:future.length,window,horizon,assumptions:'Raw index martingale with independent increments; supplied volatility is not calibrated.'};
}
