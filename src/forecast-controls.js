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
  const help={
    fifteen:{temperature:'Moves probabilities toward neutral above 1, or makes them more extreme below 1. This is not validated calibration.',volatility:'Scales the uncertainty of the settlement price. Higher values generally reduce confidence; lower values can overstate it.'},
    soccer:{temperature:'Spreads probability across home, draw and away above 1. Does not change projected goals.',history:'How strongly season scoring rates influence remaining goals. Zero removes this scoring-prior contribution.',pressure:'How strongly fresh shots or reported xG adjust remaining goals. Missing stats contribute nothing.',possession:'Scales the small possession adjustment when usable shot or xG data exists.',lineup:'Scales supported player-contribution adjustments. Requires confirmed lineups and sufficient season history.'},
    hockey:{history:'Strength of the season scoring prior in the pace baseline. Other supported history uses are unchanged.',shots:'Strength of the bounded shots-on-goal adjustment. This is shot volume, not shot-quality xG.',situation:'Strength of observed power-play and empty-net effects, applied to at most the next 30 game-clock seconds.'},
    nfl:{history:'Strength of season scoring rates relative to current points and game-clock pace. Zero uses current pace.'},
    ncaaf:{history:'Strength of college football season scoring rates relative to current pace. NFL settings are separate.'},
    tennis:{temperature:'Moves the simulated winner estimate toward 50% above 1. It does not add injury or ranking evidence.',history:'Scales supported historical player advantage around a neutral serve prior. Missing history stays neutral.',priorPoints:'How many prior service points balance live service results. Higher values make the estimate less reactive to a small live sample.'}
  };
  for(const [sport,schema] of Object.entries(schemas))for(const [key,f] of Object.entries(schema))f.help=help[sport][key];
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
