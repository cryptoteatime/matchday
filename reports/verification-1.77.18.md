# Matchday 1.77.18 verification

2026-12-13. Actual account observation showed the Kalshi Positions view on Sub-account 1 with soccer holdings that were not marked entered in the sidebar. The existing signed reader queried only subaccount 0, and the page observer rejected non-primary accounts. A connected primary-only API result also prevented page fallback. The installed API reported a successful primary-account read, so this was an account-scope defect, not missing credentials.

The actual source window changed IDs during investigation while soccer stayed active. The transport deliberately closed every completed directory popup, causing subsequent jobs to create a new one. These are separate defects.

Sports now accepts a strictly validated account identity only from the actual Kalshi portfolio content script. The existing read-only key independently verifies holdings in that subaccount. Separate account clients/caches preserve original times and default-primary behavior; the display union contains event identities only. Private 15m trading/capital/exit paths still use the unchanged primary snapshot and account. A failed extra-account read cannot clear entered markers. Account reads share the persistent portfolio cooldown. No new key, scope, permission, endpoint or account mutation.

Completed directory and match jobs reuse the same exclusively owned minimized/unfocused popup. Source identity, sole-tab ownership and user-use guards remain. Explicit release still closes an unused collector. If the user closes its window, a persisted 30-minute backoff prevents immediate recreation. Existing provider caches, deadlines and stats remain unchanged.

Focused tests: 85 passed. Full package: 663 public tests passed. Rebuilt personal edition: 176 tests passed. Public source/index/package privacy audit passed for 256 files. Actual observations follow. Source/model/configuration hashes and forecast/API fingerprint captured before update; preserve them for final verification. No orders or cashout actions performed.


## Installed portfolio verification

Loaded version 1.77.18 observed in Brave. The updated observer identified Sub-account 1 from the actual portfolio page; no fabricated portfolio message or manual entered checkmark was used. The saved read-only API cache independently contained two non-primary market positions and remained separate from the primary cache (subaccount=0). The actual All sidebar showed MTK Budapest vs Debreceni in the leading Entered section, entered toggle active, 1–2 at minute 92, red/yellow cards, Min / goal and forecasts present. This verifies a real current non-primary holding, not just a unit-test marker. The score/clock continued updating.

Before/after forecast/API fingerprint matched. All eight original model/local-config hashes and all 84 installed build-file hashes match. No key import, weights, execution account, capital or order/cashout actions changed. Observed the same owned window 181338238 and tab 181338239 on Hearts–Motherwell and later Granada–Girona during ordinary scheduled work. Final API ownership read showed exactly that single tab, minimized=true and focused=false. No manual source navigation, forced source job or provider deadline reset was used. Removed the temporary storage listener and closed the task inspector; no new working tab was used for source collection.

Limits: directory-to-match reuse, manual-close backoff and restart scenarios have regression coverage; a directory transition and manual-close expiry were not both observed end-to-end in this live window. Live verification proved a current Sub-account 1 soccer holding, primary cache isolation, multiple ordinary source-page transitions using the same owned tab and the actual Entered section. Other accounts/leagues and source network outages were not exhaustively observed.

API account defaults were checked against the [official Get Positions documentation](https://docs.kalshi.com/api-reference/portfolio/get-positions), which specifies primary account 0 when omitted and supports an explicit subaccount. The extension retains explicit, independently cached account reads.
