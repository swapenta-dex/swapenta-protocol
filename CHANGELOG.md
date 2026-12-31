# Changelog

Only changes that were made and checked are listed. Plans are in the [roadmap](ROADMAP.md).

## Version 6, 31 December 2026

The deployed contracts and their addresses did not change.

### Added

- Pictures for the test tokens, now also on the token buttons.
- Market prices of the real coins beside pool prices, from CoinGecko, with Coinbase as the backup. They are for reference: swaps use pool prices.
- Links to the QMS faucet and to Swapenta on X.
- Security checks on every push: secrets, vulnerable packages, new Slither results, and a comparison of the live contracts with this code.
- Changelog, roadmap, architecture page and rollback instructions.

### Improved

- A short network interruption no longer blocks a swap when prices are already loaded.
- The app says why an amount is not accepted, such as too many decimals.
- Long amounts shrink to fit instead of being cut off.
- The token list follows a more familiar order.

### Fixed

- Amounts typed with Arabic or Persian digits were ignored. They now work in every number field.
- The `ws` package is held at 8.23.4, because the version in use had published weaknesses. The website does not include that package.

### Known issue

- Pasting an amount with a thousands comma, such as `1,000`, is read as `1.000`. The amount shown is the amount used, so check it before signing.

## 29 December 2026

### Added

- Internal, AI-assisted [security review](SECURITY-REVIEW.md).
- Website address https://swapenta.com.

### Fixed

- The home page and README said that nobody can stop withdrawals. They now say that our contracts have no such function, but the issuer of an outside token can freeze its own token.

## First public version, 29 December 2026

- Factory, pools, router, WQMS and test tokens on QMS Testnet.
- Web app: swap, liquidity, pools, portfolio, history, analytics, tokens and settings.
- Finality tracking for every transaction.
- Perps practice screen with pretend money and no contracts.
