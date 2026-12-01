# 1.63.0 — first public release

December 1, 2026. This report describes source/package and synthetic UI evidence, not a private account snapshot.

## Scope

Added a compact Forecasts settings section with per-model bounded parameters, default/cautious/custom profiles, explicit Apply and a selected-model reset. Original defaults are preserved; no automatic tuning or promotion. Custom identities and numeric settings separate research cohorts and invalidate incompatible 15m confirmations/last-model fallback. Existing first forecasts, anchors and sealed comparisons remain intact.

Added public setup, default values, model/parameter explanations, privacy/permissions, contribution/security guidance, MIT source license, issue/PR templates and CI. Production packaging uses an allowlist of source, manifest and icons. Git ignores personal configuration, credentials, captures and raw exports; the public audit inspects the actual index and ZIP. Local historical notes remain local.

## Evidence

- Mapped forecast checks cover malformed settings, exact default outputs, 15m uncertainty/cache/freshness, sport weight effects, custom recording identities, blue confirmation reset, invalid Apply, per-model reset, credential preservation and no settings-driven feed calls.
- Direct comparison with the previous packaged release produced exactly equal forecasts in **39 synthetic cases** across soccer, hockey, NFL, NCAA football, tennis and 15m. Original default model IDs remain unchanged.
- Initial broad suite passed **507 tests** before the additional model-switch regression. Final full suite and independent packaging run: **508 passed each**, zero failures/skips. A clean extraction of the indexed public source with fresh dependencies also passed **508 tests**; no ignored/private file was required.
- Distribution contains **65 source-matched production files**, including the new controls module; the allowlisted ZIP has no directory-only entry. Host/content-script permissions are unchanged. Public audit passed for **181 indexed files**; an additional literal scan found no standalone 32-hex token strings. Local credential values and excluded paths did not appear in the index. Screenshots were reviewed visually. ZIP SHA-256: `91434f8c12a6629af54f825d67103c1773e08ba3050aa0da804cb7453c7d22c9`.
- Actual production HTML/JavaScript was observed in the isolated in-app browser using the offline synthetic preview: scores, shots, possession, green entry/favorites, upcoming chronology, 15m charts/EMAs/screens, five settings tabs, profile Apply and Reset. At 360px width, the document had no horizontal overflow; screenshots were captured at 420px width. No private account/browser storage or provider requests were used by the preview.
- Public screenshots contain invented teams and prices. They are renderer evidence, not real holdings, forecast accuracy, extension scheduling or provider coverage. A separate isolated headless capture attempt timed out and was abandoned; its failure is not treated as successful verification.

## Preserved boundaries

Soccer/hockey Min / goal and zero-goal display, football pts/min, pregame retention, portfolio/combos tracking, favorites, scroll/order, delayed/paused states and the existing inspector are covered by retained regressions. No provider cadence, quota, cache, archive-retention, credential configuration or execution guard was changed. No storage was reset; no orders were placed. Current live validation continues to reject custom model identities.

## Unobserved live cases

The updated code has **not** been activated/observed in the user's installed Brave sidebar during this release preparation. Real live score transitions, provider fallback/quota behavior and streaming/availability cycles were not newly observed. Synthetic preview screenshots and passing tests must not be presented as proof of those live cases. The prior pending actual-sidebar background-check verification remains pending.

## Publication

Public repository: https://github.com/cryptoteatime/matchday. Initial clean GitHub CI passed tests, package, public audit and artifact upload: https://github.com/cryptoteatime/matchday/actions/runs/46714673652. The installable release is https://github.com/cryptoteatime/matchday/releases/tag/v1.63.0. MIT detection, public visibility, main branch and private vulnerability reporting were verified. Commit identity uses the owner's GitHub noreply address.

The initial CI emitted a deprecated action-runtime warning. Only the CI action pins were subsequently updated to the current official Node 24 actions; production extension bytes and the released ZIP are unchanged. That workflow change receives its own fresh GitHub run.
