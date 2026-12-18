# Matchday 1.78.12 source-world identity repair

The installed 1.78.11 hub displayed the correct current Al-Masry/Ghazl El Mahalla result but never handed it off. The source content-script manifest omitted context.js; the worker and unit fixtures included it. Thus the runtime source and worker disagreed about FC and PSG aliases. Load the shared normalizer first, with a regression that uses the actual manifest script list.

1.78.11 had 731 public and 177 private passing tests, but this installed failure remained and is retained here. Current GVVV Compare was visibly populated and advanced from 29 to 30 minutes with its player section still open. Madeira's verified source has a lineup but no Statistics, Standings or Player stats tabs at this observation; missing metrics are not manufactured.

Public package: 732 passed; personal overlay: 177 passed. Personally reloaded installed version 1.78.12. Actual Compare verified GVVV, Atromitos, Enppi, Madeira, Castellon, Girona and Reus. Greek and Egyptian league ranks/season rates were present; Spanish/Dutch cup stats and player/lineup sections were present. Madeira supplied its lineup but no Statistics tab. Subsequent pregame fairness verification continues in 1.78.13.
