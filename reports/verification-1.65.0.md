# 1.65.0 — grouped history and isolated personal installation

December 1, 2026. Prepared locally; installed activation and public release remain pending.

## Changes

History renders a sport once. When multiple model versions have results, their separate errors and match counts appear below that sport. Hockey's Pace only and Stats + pace cohorts remain separate; archives and evaluation math are unchanged. Single-cohort sports retain the compact previous layout. Model version tooltips identify each cohort.

Canonical public source moved from `extension/` to `src/`. Public tests, previews and packaging use only `src/`; it remains directly loadable without a build. The existing personal installation path is retained locally and excluded from the public index, as are private overlays. Packaging rejects execution code, and public auditing rejects private installation paths and requires every ZIP member to match its reviewed indexed public source. Local configuration and raw exports remain excluded.

## Evidence

- Public full suite before boundary additions: 505 passed. Final package suite: **507 passed**, zero failures/skips. Boundary regressions verify public-only paths, preview allowlist, manifest resources and absence of execution adapters. Existing sport pace, clocks, ordering, favorites, stable render, caches, history and research regressions remain.
- Rendered History regression supplies two Hockey cohorts, verifies one Hockey heading, preserves errors 1.7 and 0.4 goals and counts 7 and 1, and retains distinct model identities. It does not pool results.
- Eleven model, chart renderer/indicator and archive files are byte-identical to 1.64.0, in both local editions: fifteen, fifteen-view, fifteen-indicators, forecast-controls, sports, soccer-model, hockey-model, tennis, forecast, prediction-log and prediction-archive. No user settings/storage writes were performed during browser inspection.
- Public ZIP: 65 source-matched production files. SHA-256 `de620345bfe1508fce42115789752f4c0c0e3c18340ef77db4fa0a3b21fc5796`. Public index/known-local-credential audit passed. No personal installation files, private overlays, API configuration or raw exports are public packaging inputs.
- Synthetic production preview: Forecasts opens correctly, keyboard focus on Lineup weight displays its linked explanation, all five Soccer values remain 1, and the page has no horizontal overflow. This is preview evidence, not installed-panel evidence. Temporary preview tab closed.
- Actual Brave background inspection reached installed **1.64.0 SIDE_PANEL**, with one expected/observed panel, native extension-view identity, zero rejected replies and zero failed samples. It reported `not-15m-all`, rather than `forecast-settings`; actual tooltip interaction was therefore **not observed**. Temporary diagnostic tab closed without navigating working tabs or applying any settings.
- Read-only native access remained environment-blocked by the Mac session lock. The connector does not expose extension-management reload. No input takeover, API-key changes or forecast Apply/Reset actions occurred.

## Remaining verification

- Clean indexed-source checkout/package check: **passed**. A separate indexed-source checkout had neither `extension/` nor `.private/`, installed locked development dependencies, passed all 507 tests through packaging and passed the public index/ZIP audit (185 indexed files). No private overlay is needed to build or test the public edition.
- Installed 1.65.0 activation, grouped Hockey rendering with real local history, and actual Forecasts hover/focus: **not observed**. Retain this distinction; do not claim fixture passes prove installed UI behavior.
- Unavailable-market live disappear/return and fresh blue qualification did not occur in this check. Their existing regression coverage remains; no new live claim.
- No live order or private key-import test was performed. The public edition remains a read-only aid.
