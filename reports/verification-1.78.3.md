# Matchday 1.78.3 verification

All supported sport cards use the shared Kalshi link handler, including soccer, NFL, NCAA football, hockey, tennis and optional NBA. Existing 15m and Kalshi stream links retain the same route. Non-Kalshi providers open normally.

The owned companion remembers normal-window position and size in a separate local-storage entry. Close clears only its live window identity; geometry remains. New bounds replace old ones only for the owned non-incognito popup in normal state. Invalid/minimized/foreign bounds are ignored; if restored bounds are rejected after a display change, creation retries at the default size. Companion sport/list/sort/search/scroll are saved separately in extension-origin localStorage, only after background confirmation of owned companion identity. Native panels do not restore or overwrite it. No forms, keys, model drafts or Compare provider payloads are saved there.

No cache, archive, source-age, quota/cooldown, key, weight or permission changes. Scroll persistence shares the existing scroll debounce and pagehide flush; no new timer/provider requests.

Focused first run: test fixture selector and opaque JSDOM localStorage needed correction. The restored empty-15m test needed a visible document to exercise normal polling; explicit user filter changes also cancel pending scroll restoration. Final public package: 697/697 passed; personal overlay: 177/177 passed. Eight protected source/configuration hashes matched.

Installed 1.78.3 was observed in Brave. The initial new build opened at default bounds because the prior edition had never recorded the user's earlier placement; the user correctly reported that result as insufficient. No exact-placement claim was made for that first launch. The user then positioned and sized the actual companion. Read-only browser window metadata and the saved extension bounds matched before testing.

At about 09:08–09:13 ET December 16, closing the exact companion and reopening it from the Kalshi PWA restored all four chosen position/size values exactly. Its Hockey tab remained selected. Reloading the installed extension and reopening from the PWA also restored the same four values and Hockey selection; fresh browser metadata matched the original placement after both cases. The window's chosen size was 440 by 1050 logical pixels. No test resize or move was needed.

A Hockey card link opened Rangers–Flyers in the same Kalshi native app. The PWA was returned to its original Portfolio page using Back. Its existing page reader needed a normal page refresh after extension reload, as with the prior link-routing build. The temporary DevTools and extension-management tab were closed; the actual companion remained at the user's chosen placement.

All six sport card routes are covered by the rendered-sidebar regression. Soccer and 15m links were observed in 1.78.2; hockey was newly observed here. Other sports were not individually navigated live. List filters/sort/search/scroll, invalid state, missing-display fallback and worker restart are fixture-tested; scroll/search and monitor removal were not independently exercised live. No trades, keys, weights, account settings or archive operations were performed.

## Public release checks

A clean public-index export, without either private directory, installed development dependencies with zero reported vulnerabilities and passed all 697 packaging tests plus its public audit. The original and clean ZIP entries matched byte for byte; the clean-build ZIP is the release artifact. Updated privacy documentation describes companion state. Eight protected source/configuration hashes remain unchanged.

Release ZIP SHA-256: `fb0d3533ac1e27b610a12ed47231edf44a71116e0e73fd961ae7dfdc3630d587`. Neither private directory, local configuration, credentials nor raw exports is tracked or packaged.
