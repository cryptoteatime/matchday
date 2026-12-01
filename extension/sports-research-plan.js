(() => {
  'use strict';
  // Frozen before prospective collection. This plan has no production controls.
  const start=1796005800000;
  const plan={schema:1,id:'sports-comparisons-2026-11-29-v1',futureStartAtOrAfter:start,automaticPromotion:false,productionChanged:false,sampling:'Earliest primary-stage matches; include earliest required date/week representatives, then fill minimum matches. Keep all stages for those games.',
    protocols:[
      {sport:'tennis',modelVersion:'tennis-1',primary:'set-1 · 4 games',stages:['set-1 · 4 games','set-2 · 4 games','deciding-set · 4 games'],temperature:1.2,minimumMatches:100,minimumDays:3,minimumWeeks:0},
      {sport:'soccer',modelVersion:'soccer-1',primary:'minute-60',stages:['minute-30','minute-45','minute-60','minute-75','minute-85'],temperature:1.2,minimumMatches:100,minimumDays:3,minimumWeeks:0},
      {sport:'hockey',modelVersion:'hockey-1',primary:'minute-45',stages:['minute-15','minute-30','minute-45','minute-55'],minimumMatches:30,minimumDays:7,minimumWeeks:0},
      {sport:'nfl',modelVersion:'pace-1',primary:'minute-45',stages:['minute-15','minute-30','minute-45','minute-55'],minimumMatches:30,minimumDays:3,minimumWeeks:3},
      {sport:'ncaaf',modelVersion:'pace-1',primary:'minute-45',stages:['minute-15','minute-30','minute-45','minute-55'],minimumMatches:30,minimumDays:3,minimumWeeks:3}
    ]};
  plan.protocols.forEach(p=>{Object.freeze(p.stages);Object.freeze(p);});Object.freeze(plan.protocols);
  globalThis.MatchdaySportsResearchPlan=Object.freeze(plan);
})();
