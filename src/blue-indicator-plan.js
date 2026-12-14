(() => {
  'use strict';
  const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
  globalThis.MatchdayBlueIndicatorPlan=freeze({
  "schema": 1,
  "id": "blue-signal-indicators-2026-12-08-v1",
  "mode": "offline-only",
  "frozenAt": 1796759194000,
  "futureOpenAtOrAfter": 1796760000000,
  "modelVersion": "asset-distance-3",
  "recordingVersion": "blue-observation-1",
  "indicatorVersion": "blue-indicators-1",
  "maturityMs": 300000,
  "requirements": {"windows": 100, "hourBlocks": 24, "days": 3},
  "validationFraction": 0.3333333333333333,
  "minimumLosses": 20,
  "minimumValidationLosses": 5,
  "minimumRuleGroup": 30,
  "minimumTrainingVolumeWindows": 10,
  "volumeQuantile": 0.25,
  "emaWarmupSeconds": 1260,
  "crossoverMaxAgeMs": 120000,
  "rules": ["emaNotAligned", "emaSlopesAgainst", "stochAgainst", "stochAdverseCross", "stochExtremeTurn", "lowContractVolumeRate", "lowContractActivity"],
  "selection": "Earliest mature whole-round prefix meeting coverage, independently for first-early, first-late and final2m Ready. Wait for every selected native settlement. Never select by outcome.",
  "validation": "Last third of hourly blocks held out. Volume thresholds use only earlier training blocks for the same asset and settlement method. All fixed warnings are reported; no winning-rule selection or weight fitting.",
  "automaticPromotion": false,
  "productionChanged": false
});
})();
