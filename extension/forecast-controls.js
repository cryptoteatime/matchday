(() => {
  'use strict';
  const KEY='matchdayForecastSettings';
  // Defaults reproduce the original models. Custom settings never alter feed or trading configuration.
  const field=(label,value,min,max,step=.1)=>({label,value,min,max,step});
  const schemas={
    fifteen:{temperature:field('Probability temperature',1,.5,3,.05),volatility:field('Volatility multiplier',1,.5,3,.05)},
    soccer:{temperature:field('Probability temperature',1,.5,3,.05),history:field('History weight',1,0,3),pressure:field('Shots / xG weight',1,0,2),possession:field('Possession weight',1,0,2),lineup:field('Lineup weight',1,0,2)},
    hockey:{history:field('History weight',1,0,3),shots:field('Shots weight',1,0,2),situation:field('Power play / empty net weight',1,0,2)},
    nfl:{history:field('History weight',1,0,3)},
    ncaaf:{history:field('History weight',1,0,3)},
    tennis:{temperature:field('Probability temperature',1,.5,3,.05),history:field('Player history weight',1,0,2),priorPoints:field('Serve prior points',20,1,100,1)}
  };
  for(const schema of Object.values(schemas)){for(const f of Object.values(schema))Object.freeze(f);Object.freeze(schema);}Object.freeze(schemas);
  function normalize(raw){
    return Object.fromEntries(Object.entries(schemas).map(([sport,schema])=>[sport,Object.fromEntries(Object.entries(schema).map(([key,f])=>{
      const n=raw?.[sport]?.[key];return [key,typeof n==='number'&&Number.isFinite(n)&&n>=f.min&&n<=f.max?Math.round(n*1000)/1000:f.value];
    }))]));
  }
  let current=normalize();
  const set=raw=>(current=normalize(raw));
  const get=sport=>current[sport]||{};
  const custom=sport=>Object.entries(schemas[sport]||{}).some(([k,f])=>get(sport)[k]!==f.value);
  // Lossless ordered numeric IDs avoid collisions and separate custom research cohorts.
  const version=(base,sport)=>custom(sport)?base+'-custom-'+Object.values(get(sport)).join('_'):base;
  function probability(p,t=1){if(t===1)return p;if(p<=0||p>=1)return p;return 1/(1+Math.exp(-Math.log(p/(1-p))/t));}
  function probabilities(p,t=1){if(t===1)return p;const rows=Object.entries(p).map(([k,v])=>[k,v**(1/t)]),sum=rows.reduce((s,[,v])=>s+v,0);return Object.fromEntries(rows.map(([k,v])=>[k,v/sum]));}
  function preset(sport,name){
    const result={...normalize()[sport]};
    if(name==='cautious'){if('temperature'in result)result.temperature=1.25;if(sport==='fifteen')result.volatility=1.25;}
    return result;
  }
  const ready=globalThis.chrome?.storage?.local?.get?Promise.resolve(chrome.storage.local.get(KEY)).then(v=>set(v[KEY])).catch(()=>set()):Promise.resolve(current);
  globalThis.MatchdayForecastControls=Object.freeze({KEY,schemas,normalize,set,get,custom,version,probability,probabilities,preset,ready});
})();
