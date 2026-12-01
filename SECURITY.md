# Security and privacy reports

Do not put credentials, private keys, positions, browser storage or raw prediction exports in a public issue, pull request or screenshot.

If GitHub's **Security → Report a vulnerability** is available, use it for sensitive reports. Otherwise open an issue saying only that private contact is needed; omit exploit details and secrets until a private channel is agreed.

Include the extension version, browser version, affected component and a minimal synthetic reproduction. Do not include a working account key. If a key was exposed, revoke it with its provider; removing it from a current file does not remove it from Git history.

Matchday stores optional credentials locally. Its permission and storage design is described in [docs/PRIVACY.md](docs/PRIVACY.md). Public source and release ZIPs must exclude local bootstrap files and prediction exports. `npm run audit:public` checks the Git index and distributable before publication; it supplements manual review.
