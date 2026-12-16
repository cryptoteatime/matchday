# Matchday 1.78.1 verification

## Scope

Two Brave 158.1.100.62 macOS reports at 08:25:33 and 08:26:01 ET on December 16 show identical native CrBrowserMain EXC_BREAKPOINT/SIGTRAP stacks. No assertion detail identifies the exact native function. This supports the reported browser crash, but does not prove its precise internal cause.

Matchday previously delegated toolbar clicks directly to native side-panel opening. Chromium documents native side panels as supported in normal windows, excluding app/PWA windows. Automatic opening is disabled; cached verified normal-window IDs preserve synchronous toolbar user activation. Unsupported or unknown windows use one owned companion containing the existing sidebar document.

Sources: [Chromium window support](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/ZYY2isgsIKg/m/TQd8i_CcFgAJ), [sidePanel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel).

## Preservation

No permissions, keys, live settings, forecasts, archive records, source ages, caches or quota counters are changed. Companion IDs use one separate local-storage entry. Personal ticket support remains private with exact owned window/tab/document checks; no orders are placed during verification. Public packaging uses src only.

## Checks

- Initial focused run: 106 passed, one test mock lacked runtime.getURL. Added the real API to that mock; its cooldown assertions are unchanged.
- Final package: 686/686 public tests passed. Personal overlay: 177/177 passed, including strict companion document authorization without placing an order. The copied personal cooldown mock needed the same runtime.getURL correction as the public mock; its original assertions remain.
- Eight protected source/configuration file hashes matched after the personal build. No storage-clearing/update migration was added.
- Loaded version 1.78.1 was observed on Brave’s extension-management page. At about 08:35–08:38 ET, the Kalshi PWA extension menu opened Matchday in a separate compact window. Cards loaded; repeated PWA clicks reused it. After minimizing that exact Matchday window, a PWA click restored it. Native Window menu showed one Matchday window.
- Regular Personal Brave toolbar click opened a native panel containing Matchday. Maintenance tab was closed. Companion remained active, with automatic Checked times advancing through 08:36:18, 08:37:03 and 08:38:14.
- No new Brave crash report appeared: the directory still contained only the two original reports. User confirmed the new view looked fine.
- User activity occasionally changed the focused profile/window. Actions were stopped and fresh UI state re-read before continuing; no unrelated settings or account actions were performed.
- Not observed live: worker/browser restart reuse, companion navigation-away rejection and private manual ticket operations. These are covered by regressions; no trades or exit tests were run. Exact internal native crash cause remains unconfirmed without symbols/assertion detail.
- No attempt was made to reproduce the old unguarded native crash path.
