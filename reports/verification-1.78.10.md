# Matchday 1.78.10 open Compare updates

Actual 1.78.9 observations: GVVV Compare displayed 1/3 shots, 0/1 on target, 58/42 possession and lineup/player sections; Atromitos Compare displayed #12/#3, league season rates, xG, shots, possession and lineup/player sections. Enppi was collected automatically without a manual source visit, with #12/#13, lineups and player stats. Reus was found automatically and had player/lineup capture.

Open soccer Compare did not refresh with incoming enrichment. It now recomposes from the current game and the already fetched history, patches the existing DOM, and preserves expanded sections, focus and scroll. Rank augmentation moved into shared composition so both initial and subsequent renders use it. No new provider requests or model weight changes.

Final automated and actual multi-game evidence pending.

Subsequent fixes and consolidated installed observations are recorded in verification-1.78.13.md; the failures above remain part of the evidence.
