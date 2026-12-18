# Matchday 1.79.1 cached club-rank validation

After the user reloaded final 1.79.0, the authenticated SIDE_PANEL diagnostic returned the actual rendered soccer DOM. Majadahonda #19 (Primera Federación) / Osasuna #12 (LaLiga), GVVV #6 (Tweede Divisie) / Feyenoord #6 (Eredivisie), Palace #20 / Sunderland #17, PSV #1 / Vitesse #16, and Hoek #14 / Alkmaar #5 were visibly represented in the actual panel's card DOM. Both original timestamps and cache persistence survived the reload. No native Brave control was used for this check.

The same read exposed an earlier cached Liverpool men's #4 Premier League rank on Burnley Women/Liverpool. Strict current lookups returned no matching rank, but old supplement application restored the stale field. Validate and retire only mismatched per-club rank sides at cache application/attachment; preserve other feeds, histories, keys, weights and valid rank sides.

Final source package: 746 public checks passed, zero failures/skips. Final rebuilt personal overlay: 177 passed. Public privacy audit: 296 indexed files; 85 production ZIP members match src exactly. Eight protected model/local-config hashes unchanged. ZIP SHA-256: `bc2e2e5b09443a1bc9fa3809cfbd1ec85de9b4e55a563ae12e6e30250189964b`.

The fix validates legacy supplement data each time it is applied, persists only the invalid rank-side correction using the original timestamp, and leaves unrelated cached statistics intact. Current valid ranks also survive this path. New worker and persisted-cache regressions pass.

Activation/actual correction proof still awaits the user's requested manual reload to 1.79.1, because native Brave control is unavailable. The already-observed 1.79.0 card DOM verifies the requested cross-league pair; it does not prove this new stale-rank correction is active. The asynchronous reload request is pending. No native control was attempted in this follow-up. No weights, API settings, portfolio actions or orders changed.

Follow-up after the next user reload: the authenticated checker still observed actual native SIDE_PANEL version 1.79.0, with the old incorrect Liverpool men's #4 badge on the women's fixture. Both ranks on Palace/Sunderland and Majadahonda/Osasuna remained correct. The 1.79.1 source correction therefore was not proven active. This observation is retained in the 1.79.2 maintenance report.

The later actual native SIDE_PANEL verification on 1.79.2 observed the women-fixture rank removed while correct men's and cross-league pairs remained. See verification-1.79.2.md for the current observation; the earlier 1.79.0 failure is preserved above.
