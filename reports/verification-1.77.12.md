# Matchday 1.77.12 verification

2026-12-09. Removes the static Sofascore logo used for idle parking. New collector popups start directly on the public source. Match completion retains the real page without navigation; same-match jobs reuse it without reload. Directory completion closes its popup. A completed match window closes when no live games need it. Existing ownership, minimize, focus and user takeover guards remain.

Startup closes only the recorded sole legacy popup at its exact tokenized logo URL, including if that unwanted logo was restored. Modified, moved or extra-tab windows remain untouched. Source caches, provider cooldowns, history, weights, credentials and API settings are retained. No order or exit changes.

Focused regressions: 23 passed. Full source-only packaging: **642 public tests passed**. All eight preserved model/local-configuration hashes and all 84 current personal build-file hashes match. No new live team-stat/sidebar coverage claim.

## Actual installed observations

Before reload, the recorded production popup contained exactly the tokenized legacy apple-icon image. Reloaded installed Matchday Personal to 1.77.12; the legacy image disappeared and the browser reported zero apple-icon tabs. Ordinary production collection opened an actual match page in a minimized, unfocused, single-tab popup.

A separate scoped transport probe used the installed factory and an observed public match URL: completion left the URL unchanged, the next same-match job reused both window and page IDs, the window stayed minimized/unfocused with one tab, and release closed only that probe window. No logo tabs appeared. This isolated lifecycle check does not establish new live stat capture.

The weights/API settings fingerprint matched before and after reload. Closed task DevTools and management tab, returned to the original account page and reopened Matchday. No portfolio, trade, cash-out or execution controls were used. New automatic team-stat capture and full source-stat/sidebar proof remain unobserved; no claim is made about them.

Personal overlay regression suite: **176 passed**.
