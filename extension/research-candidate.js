globalThis.MatchdayResearchCandidate=Object.freeze({
  "schema": 1,
  "experiment": "fifteen-calibration-2026-11-28-v1",
  "temperature": 1.35,
  "formula": "sigmoid(logit(p)/T)",
  "status": "not approved for production; failed first newer validation",
  "futureOpenAtOrAfter": 1795847400000,
  "frozenSelectionRule": "Minimum development primary-stage binary log loss; tie favors smaller temperature. Never select or retune on validation.",
  "developmentSha256": "d6e182a02bce030f128117b752c0bee53810435eb7d14bfeeb5986a56e5506a4",
  "futureRequirements": {
    "windows": 100,
    "newYorkCalendarDays": 3,
    "hourBlocks": 24,
    "original95PercentMarketsAtPrimaryStage": 100,
    "primaryPairedLogLossUpper95BelowZero": true,
    "primaryPairedBrierUpper95BelowZero": true,
    "secondary60And300BrierNotWorse": true
  },
  "automaticPromotion": false,
  "modelVersion": "asset-distance-2"
});
