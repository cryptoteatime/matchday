# Development

Use Node.js 24.15+ and `npm ci`. There is no transpilation step; `src/` is directly loadable. Production has no npm runtime dependencies. Packaging and public auditing require `zip` and `unzip` on PATH (as on macOS/Linux).

## Architecture

| Area | Main files |
| --- | --- |
| Background orchestration/cache | `background.js`, `additional-feeds.js`, `live-backup.js` |
| Sports normalization/pace | `sports.js`, `soccer-model.js`, `hockey-model.js`, `tennis.js`, `forecast.js` |
| Configurable forecasts | `forecast-controls.js`; separate `matchdayForecastSettings` storage key |
| 15m data/stream/renderer | `fifteen.js`, `fifteen-stream.js`, `fifteen-bridge.js`, `fifteen-wire.js`, `fifteen-view.js`, `fifteen-indicators.js` |
| Side panel | `sidebar.html`, `sidebar.css`, `sidebar.js` |
| Page hiding/holdings fallback | `rules.js`, `visibility.js`, `filter.js`, `tracking.js`, `position-watch.js` |
| Read-only portfolio/collection | `portfolio.js`, `fifteen-history.js`, `monitor*` |
| Research/history | `prediction-log.js`, `prediction-archive.js`, `sports-research.js`, `fifteen-research.js`, `research-review.js` |
| Watch matching | `streams.js`, provider parsers and watch-page content scripts |

The worker coalesces readers, retains timestamped caches and publishes incremental updates. The panel patches existing nodes, preserves scroll/focus and holds inspected 15m order. Never fix a refresh issue by clearing every cache, rebuilding every card or adding a full independent polling loop.

## Synthetic preview

```sh
npm run preview
```

Open `http://127.0.0.1:8768/`, `/?view=fifteen` or `/?view=forecasts`. The preview injects `docs/demo.js` into the actual production sidebar HTML and supplies an in-memory mock of extension messages/storage. Teams, prices and entries are invented. It blocks fetches, makes no provider requests and cannot submit orders. Refreshing resets the preview. The server binds only to loopback and serves an allowlist; local configuration/reports are inaccessible.

The preview is useful for visual review, not proof of browser-extension permissions, service-worker scheduling, real portfolio matching or provider coverage. Screenshots in the README come from this preview. Verify consequential behavior separately in a loaded unpacked sidebar using synthetic accounts/fixtures where possible; do not place a trade just to test.

## Tests and releases

```sh
npm test
npm run package
npm run audit:public
```

The Node test suite includes jsdom-rendered cards, streaming/wire/state tests, IndexedDB lifecycle, source/identity/freshness checks, credential scope checks, absence-of-order guards, archive integrity and research gates. The package command reruns all tests before replacing the ZIP. Public auditing reads the Git index, so stage the exact intended source before running it.

Follow [CHECKLIST.md](../CHECKLIST.md) after a logical edit. Record exact current tests, source/ZIP match, privacy review and actual observed sidebar behavior in a versioned report. State unobserved live cases explicitly. Synthetic, source-only and installed-browser evidence are different.

CI performs a clean dependency install, tests, packaging and public audit with no account/provider secrets. The workflow uses read-only repository permissions and uploads only the extension ZIP. Publishing a release is a separate maintainer action.

For a release: update manifest/package version and lockfile, finish the report, run checks, inspect all tracked/staged assets, build the ZIP, verify a clean checkout, then tag and attach the ZIP. Keep credentials/exports out of the ZIP, commit, release notes and screenshots. Public research plan files are definitions only; private observations/results stay local.

Public source lives in `src/`. The ignored `extension/` directory is an existing personal installation and is never a packaging input. Packaging and previews read only `src/`; do not copy installed files into public source. Private overlays and personal build tools belong outside the public tree.
