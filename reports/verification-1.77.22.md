# Matchday 1.77.22 verification

2026-12-13. Add an explicit setup/diagnostic hub read through the existing owned worker/nonce contract. It neither changes the automatic directory retry/quota deadlines nor creates another control timer, and coalesces with current work. League expansion yields through existing permission IPC rather than background-throttled timer sleeps. No UI controls, model, credentials, history or execution changes.

## Checks

- Focused source-window/discovery regressions: 33 passed, including a directory expansion fixture whose page timers never fire. Full `npm run package`: 672 tests passed; rebuilt personal overlay: 176 passed. Eight protected model/local-configuration hashes and all 84 installed build hashes match. Source and installed manifest: 1.77.22.
- Actual Brave window inventory after activation: dedicated normal window 181338290 is minimized and unfocused. It contains only Sofascore: one retained hub (181338291) and five individual match tabs (181338304, 181338305, 181338311, 181338313, 181338326). Three other working windows contain no Sofascore pages. The hub canonicalized to the Sofascore homepage; it was not moved or opened in a working window.
- Actual hub DOM shows Live (113) selected and Show lower-league matches checked. Visible match groups include Premier League, Serie A, Ligue 1, Bundesliga, Eredivisie, Belgian Pro League, Serie B, Romanian Superliga, Challenger Pro League, Primera Federacion and 3. Liga. This live layout renders groups directly with no league disclosure controls, so saved expansion counts of zero are not evidence of missing groups. The collapsed-disclosure schedule layout remains regression-tested rather than observed in this final live layout.
- Saved diagnostic view retained original probe time 1797191626388, live=true, expanded=0, collapsed=0. An explicit setup request returned false during an ordinary match probe, demonstrating coalescing without resetting its deadlines. Previous installed source versions visibly populated Modena–Catanzaro team stats and confirmed XI in the actual sidebar; those earlier observations are documented in verification-1.77.21.md.

## Limits

No fresh full player-stat capture or every-league completeness claim is made for this final version. Live match additions/retirement and source isolation were observed; source absence and missing provider fields still cannot be filled by tests. The final native UI cleanup attempt timed out; connector-based window inspection succeeded without restoring the collector. Existing forecast/API settings were fingerprint-checked during this activation sequence; no settings writes, orders, cashouts, cache clearing or archive resets were performed.
