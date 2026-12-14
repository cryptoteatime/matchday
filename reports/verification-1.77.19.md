# Matchday 1.77.19 verification

2026-12-13. Extend entered markers to all existing subaccounts automatically. The signed read-only subaccount-directory endpoint returns existing primary/subaccount/exchange pairs, including zero-cash pairs. Deduplicate account IDs; retain only IDs, key identity, original discovery time and retry deadline. Directory reuse lasts five minutes; failures retain prior evidence and persistent backoff. Position caches remain independent per account with their original timestamps. At most two account-read workers run together; simultaneous callers coalesce.

Combine verified event identities only for sports and 15m display. Opposing positions in different accounts do not net away a held game. Quantities, sides, balances and costs are never merged into primary execution evidence. Default portfolio reads, private capital/manual orders/exit paths remain primary. 15m prices and original primary holdings resolve independently of the display aggregation. No new timer, key, permission, order or account mutation.

Incomplete account discovery or a failed account read cannot authorize clearing existing entered markers. No need to visit each account's portfolio. Discovery catches newly created accounts on the next directory refresh.

Verification completed:

- Focused portfolio/background checks: 43 passed.
- Full source package: 666 tests passed. Personal overlay rebuilt in the existing installation directory: 176 tests passed. Public privacy audit: 257 indexed files; no private configuration, credentials or excluded exports. Both staged and unstaged whitespace checks passed.
- All eight protected model/local configuration hashes matched the pre-edit snapshot; all 84 installed-build files matched the personal build manifest. No storage was cleared and no keys, weights, execution settings or archives were modified.
- Before activation, the actual 1.77.18 sidebar showed Sariyer–Bursa entered; forecast/API settings fingerprint matched the preceding verification: `2e598bfe6147d3b7ad3afc32fa282dff9935647ae13e4e40334ed02dd395ae4d`.

Installed runtime follow-up, 2026-12-13 approximately 1:23–1:27 PM ET:

- The management page initially still showed 1.77.18. Clicked Matchday's Reload and observed 1.77.19, enabled, in the actual extension management page. No settings, permissions or execution controls were changed.
- Automatic signed discovery authenticated successfully and cached account IDs `[0,1,2,3,4]` with retry deadline zero. Independent account caches existed for all five accounts, retaining original times and explicit account numbers. Primary held one football combo with nine underlying game events. Subaccount 1 held soccer totals; subaccounts 2–4 returned complete zero-position snapshots. No cash balance or credential values were printed.
- A normal `portfolio.syncAll()` check returned `ok:true`, all five account IDs, 13 combined event identities and no execution `positions` payload. It reused/fetched only according to the existing cache policy; no force refresh or storage reset was requested. Account 1 retained unsettled Katowice–Wisla, Pesaro–Vado and Tenerife–Eibar totals while those matches finished and left the current live game catalog.
- Actual sidebar observations: before the reload, the three soccer games were visibly entered; after 1.77.19 activation, the All sidebar visibly marked all nine upcoming football combo legs entered in the upcoming section. The three soccer matches were no longer present in the current game catalog after completion; the authenticated account caches still retained their unsettled positions. This is not evidence of an account-read failure or position removal. No games were manually marked entered.
- Forecast/API fingerprint after activation exactly matched the pre-update value above. No keys, weights, cash/order/cashout or exit controls were modified. Closed the task inspector and Extensions tab; left the current market page and actual sidebar open.

Remaining live cases: accounts 2–4 currently have no holdings, so a nonempty card from each of those accounts was not observed. A new active soccer position arriving after 1.77.19 activation, an actual cross-account sale/settlement, creation of another subaccount, directory/quota failures and an entered 15m card from a non-primary account were not observed live. Fixtures cover these aggregation/data/restart contracts; do not treat them as observed live behavior. No code edits or rebuilt models were needed for this verification.

API contracts checked against [Get All Subaccount Balances](https://docs.kalshi.com/api-reference/portfolio/get-all-subaccount-balances) and [Get Positions](https://docs.kalshi.com/api-reference/portfolio/get-positions).
