# Privacy, credentials and permissions

## Public files versus your installation

A clean checkout/release has no account configuration, API credentials, holdings, favorites or recorded predictions. The source contains endpoint names and authentication code, not working keys. Each person connects their own account through Settings.

`*.local.json`, PEM/key files, environment files, raw exports, personal screenshots and private reports are excluded from Git. The ZIP builder additionally selects only production source, manifest and icons. Existing local bootstrap files may be used by a personal unpacked installation; they are never part of the public release. Do not share a copied browser profile or extension storage directory.

## What is stored

| Data | Location / handling |
| --- | --- |
| Preferences, favorites, tracking and forecast configuration | Extension `chrome.storage.local`; no cloud sync |
| Provider cache, original timestamps, quotas and cooldowns | Local storage, preserved across reloads |
| Optional sports API keys | Local extension storage; request authentication only to their intended provider |
| Kalshi signing key material | Non-exportable Web Crypto key in extension-origin IndexedDB; not ordinary content-script storage |
| Portfolio connection/status and minimal holdings metadata | Local storage; no account credentials in diagnostics |
| Sports/paper prediction archives | Separate local IndexedDB; retention/size bounds; explicit local export |
| Exit intent/status journal | Local durable state for reducing-order and unknown-receipt protection |

Local/non-exportable does not mean safe from a compromised device or someone controlling the browser. The extension can use a configured key for its allowed requests. Uninstalling/clearing extension data can remove these records; export history first if needed.

## Network activity

Public Kalshi data and supported sports/stream listing providers receive necessary lookup requests. ESPN and other public website feeds have variable coverage and no uptime guarantee. With a key, its intended provider receives authenticated requests. A configured Kalshi read-only connection permits supported signed reads and price streaming. Only the separately enabled exit adapter has a reducing-order write path.

There is no project analytics collector, ad tracker, telemetry endpoint or remotely downloaded executable code. Clicking an external game/stream/provider link opens that provider's site, whose policies and access requirements apply. This project does not host or license streams. Content scripts on supported watch pages inspect listings for matching; they do not bypass authentication or geoblocks.

## Chromium permissions

| Permission | Why it exists |
| --- | --- |
| `storage` | Preferences, credentials metadata, cache and research state |
| `sidePanel` | Native Matchday sidebar |
| `alarms` | Background score/monitor scheduling while the browser runs |
| `offscreen` | Dedicated price socket/monitor worker independent of the visible panel |
| `webRequest` | Observe the supported Kalshi WebSocket handshake |
| `declarativeNetRequestWithHostAccess` | Scoped authenticated handshake handling; not a general traffic proxy |
| Declared host permissions | Fetch the supported data and listing sources in the manifest |
| Kalshi content-script matches | Hide configured sports and inspect supported rendered holdings evidence |
| ATP/supported watch-page matches | Inspect available match listings/stream links |

The [manifest](../extension/manifest.json) is the exact host/match list. Permissions are broader than just the current game because the extension supports multiple sports and optional providers. No new permissions were added for forecast settings or the public release.

## Trading boundaries

The read-only portfolio connection rejects trade/transfer scopes and supports only its allowed GET paths. Live exits require a separate same-account key with the supported `read` and `write::trade` permissions, an explicit user enable and fresh evidence. Fresh installations have live exits off; connecting a key leaves them off. No entries, additions or reversals exist.

The exit adapter checks account identity, nonzero holdings, side/quantity/cost, available bid depth, evidence freshness, reducing IOC semantics, durable intent and the kill switch. Unknown outcomes pause further attempts rather than blindly retrying. Custom forecast identities do not pass the current default-model validator. These guards reduce certain errors; they do not guarantee fills, profit, uninterrupted operation or absence of bugs.

## Sharing safely

Review `git diff --cached` and run `npm run audit:public`. The audit scans the actual index, excluded paths, personal paths/emails, PEM material, likely token literals and known values from local bootstrap files. It cannot prove that every possible secret is absent. Inspect screenshots and attachments separately. CI runs without provider/account secrets.

Report vulnerabilities through [SECURITY.md](../SECURITY.md). If a key is exposed, revoke it with its provider; deleting a file is insufficient once Git history or a release has contained it.
