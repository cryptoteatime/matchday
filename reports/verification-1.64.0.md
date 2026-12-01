# 1.64.0 — read-only aid, tooltips and update notices

December 1, 2026. No private API values or account data are included in this report.

## Requested scope

Removed automated exits and their order adapter, trading-key import/messages, live enable, paper-exit controls and simulation logic. Renamed the remaining collector to `fifteen-history.js`, keeping the original IndexedDB database, immutable first forecasts/anchors, raw-window/EMA research, pending-result index/retries and sealed comparisons. Legacy archive fields are retained rather than deleted or activated. Existing provider credentials and user weights are not reset. Portfolio tracking remains read-only; its account identity and scope guards remain.

The collector no longer requests holdings, costs or book depth for exit evaluation. Five-second monitor ticks coalesce into the existing thirty-second research scan. The obsolete exit alarm is retired; background score updates, streaming, portfolio markers, caches, quotas and source freshness retain their existing roles.

Added bounded GitHub stable-release checks: one fixed public endpoint, credentials omitted, redirects rejected, twelve-hour persistent cache/backoff, five-minute manual retry floor and persistent provider cooldown. Only canonical stable project release metadata is accepted. A small Update link appears for a known newer release; General has version/Check updates. No downloaded executable code or automatic file replacement. One GitHub API host permission is added; sports/account permissions are otherwise unchanged.

Added explanatory hover/focus tooltips for forecast parameters, relevant settings and pace values. The weights, bounds, presets, probabilities and forecast formulas are unchanged. All six main model source files are byte-identical to 1.63.0; the controls module changes help text only, with normalization and parameter functions preserved.

## Verification

- Initial mapped tests exposed obsolete simulation/alarm/tab-name expectations. Those checks were updated to the requested read-only behavior, retaining forecast/archive/privacy regressions. Tests for removed order-execution functionality were replaced with assertions that order adapters, execution messages, callbacks and forms are absent. Tests were not removed merely to pass unchanged behavior.
- Mapped recorder/research/worker/sidebar/update checks: **124 passed**. Inspector and forecast/update checks: **20 passed** before the additional notice/scroll regression. Initial full suite: **504 passed**, zero failures/skips. Final full suite and independent package run: **505 passed each**, zero failures/skips. The smaller total versus 1.63.0 reflects explicitly removed execution-feature tests, replaced by read-only/legacy-preservation checks.
- Final ZIP: **65 source-matched production files**, order adapters and local/private configuration excluded. Public audit: **183 indexed files**. SHA-256: `f5c59827ac19827f91019b126794434e1bb21bba7e9f0143747761496255371c`. Test and package logs are retained locally, outside public distribution.
- Preview observed the actual production renderer with synthetic data only: each model renders the matching number of help-linked fields (15m 2, soccer 5, hockey 3, NFL 1, NCAA 1, tennis 3); focus opens the explanation while leaving the draft value unchanged. General shows version/manual check; Portfolio contains only the read-only connection. No horizontal overflow at 360px. Screenshots are synthetic and do not expose private keys or positions.
- New update regressions verify numeric versions, release URL/prerelease rejection, coalescing, restart-safe cooldowns, preserving existing metadata on failure, unchanged card identity/scroll and no API/model settings writes.
- Recorder tests preserve legacy records and original forecasts, verify no execution/book/holdings callbacks and retain indexed atomic writes, outcome retries, raw-window/EMA research and independent cohorts.
- The comparison-review automation retains its schedule, gates/checkpoints and review policy. Only the new 15m history label is added alongside its legacy label so existing and upgraded installations both remain readable.

## Actual installed-sidebar evidence

The normal HTTPS diagnostic route successfully reached the user's **real 1.63.0 SIDE_PANEL** through the background connector: one expected and observed panel, native extension-view identity, zero rejected replies or failed samples. It reported the current 15m view with zero rendered/expected markets. This proves the actual-panel connection and empty-view consistency, not Forecasts interactions or a live market disappearance/return.

Native read-only Mac access returned an environment-lock error on three bounded attempts. No native input, changes to working website tabs or settings writes followed those failures. The connector used a temporary HTTPS diagnostic tab, closed after reading its reply. User API/weight settings were not edited.

The new checker adds a Forecasts-only structural report: model identifier, field/invalid/help counts, Apply/Reset presence. It returns **no field values, keys or private UI**, takes no actions and still requires actual panel identity. Its production-pane fixtures pass, but **the installed 1.64.0 Forecasts/tooltips/update notice remain unobserved until activation**. No preview/test pass is presented as that installed result.

## Publication/privacy boundary

Public source, release assets and known local credential exclusions are rechecked before publication. Raw prediction exports, bootstrap files and credentials remain local. Older public release tags are historical versions, not the current read-only implementation. No orders were placed; no portfolio/API/model setting was changed for verification.
