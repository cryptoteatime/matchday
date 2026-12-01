# Contributing

Bug reports, small focused fixes and model research are welcome. Open an issue before a large feature or architecture change.

## Local setup

Use Node.js 24.15 or newer and Chromium 120 or newer (Chrome or Brave).

```sh
git clone https://github.com/cryptoteatime/matchday.git
cd matchday
npm ci
npm test
```

Load `extension/` unpacked using the browser's extensions page. Keep a development installation separate from any installation holding personal keys or history. The [demo](docs/DEVELOPMENT.md) uses synthetic data and never connects to a provider.

## Before a pull request

1. Read [AGENTS.md](AGENTS.md) and [CHECKLIST.md](CHECKLIST.md).
2. Keep the change focused. Add meaningful regressions for altered behavior; preserve existing tests.
3. Run `npm test`, `npm run package`, and `npm run audit:public` after staging the intended files.
4. Observe affected behavior in a loaded sidebar. Describe what you actually observed and which live cases remain unobserved. Fixtures alone are not installed-browser evidence.
5. Explain the problem, resulting behavior and validation in the PR. Include a cropped, sanitized screenshot for a visible change.

Never commit API keys, private keys, account identifiers, personal paths, positions, prediction exports, browser profiles or real account screenshots. Use invented examples and public feed fixtures stripped of cookies, headers and user information. Do not open public issues containing secrets. See [SECURITY.md](SECURITY.md).

## Contracts to preserve

- Soccer/hockey show **Min / goal**, with `—` at zero goals. Football shows **pts/min**. Models may use per-minute rates internally.
- Explicit pregame games remain upcoming after their listed kickoff. Only actual live evidence promotes them; explicit final evidence retires them.
- Verified positions, favorites, chronology, entered/exited groups and scroll/focus stability must survive updates.
- Preserve caches, original timestamps, quota counters and cooldowns across reloads. No blanket storage reset or extra provider requests just to activate an update.
- First forecasts, fixed-stage anchors and sealed research cohorts are immutable. Custom configurations need distinct model identities. Research is separate from production defaults.
- Keep the extension read-only. No trading key, order submission, entry/exit automation or paper-exit simulation. Portfolio keys must remain read-only. Preserve identity and freshness guards.
- Keep the UI compact. Do not add sorting legends, polling banners or repeated explanations to cards.

## Forecast research

Submit the hypothesis, parameter definition, frozen selection rule, prospective test boundary and independent outcome coverage. Evaluate each sport, model version and stage separately. Do not tune defaults to a handful of wins/losses, pool correlated stages or label a goal range calibrated confidence. A different score is not proof of an executable edge after fees.

No automated promotion changes production defaults. Changes to defaults or account access need a separate, explicit review.

## Data and licensing

Prefer documented APIs and respect provider terms, quotas and access restrictions. Do not bypass a 403, CAPTCHA, login or geoblock. Permission to use the extension does not grant redistribution rights to provider data or broadcasts. Include source and scope for new parsers and keep test fixtures minimal.

Contributions are made under the repository's MIT license. Provider data, trademarks and streams remain subject to their owners' rights.
