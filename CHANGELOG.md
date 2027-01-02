# Changelog

## Version 20: a new design, 2 January 2027

Live on https://swapenta.com, built from commit `04176a7`. No contract was added or changed. The new version was seen on the live site on 2 January 2027.

### Added

- A [build verification record](docs/build-verification.md): each contract on QMS Testnet compared with the source here, with its address, block, matching commit, build settings and result.
- A fingerprint of every contract's build, and two scripts that anyone can run. One compares the build with the fingerprint, the other compares the fingerprint with the network and QMSScan. Neither signs or sends anything.
- A new home page. Its glass pentagon turns all the way round under a finger or a mouse, and returns to its place. A still picture replaces it when motion is turned off or the device cannot draw 3D. It uses no 3D library, and it stops drawing when it rests.
- 3D icons and live figures on the home page: the latest block, the final block and the number of open pools, read from the network.
- The sources of the 3D files, in `brand/home-3d`.

### Changed

- Every page has the new colours, buttons and headings. Headings use the Unbounded font, which is served from our own site.
- Green now means up, buying and long. Red means down, selling and short. In the volume chart, green is a day with more volume than the day before, and red is a day with less.

## Version 19: finality in detail, 1 January 2027

Live on https://swapenta.com. No contract was added or changed. Cloudflare lists the deployment on 1 January 2027, and the new version was seen on the live site on 2 January.

### Added

- The transaction panel now shows the inclusion block, the latest block and the final block, with a live count of how many blocks remain until yours is finalized, read from the network and not estimated. Each stage carries the time it was reached.
- A `docs/finality.md` document describing how finality is tracked, where the block numbers come from, and the known limitations.
- Automated tests for the transaction states around finality: reverted receipts, history labelling after a refresh, the stale-run guard, the chain-switch decision, and outage classification, plus an integration test that cuts the RPC during the finality wait and confirms the panel stays waiting and recovers to final.
- Finality is now shown as a feature.

### Changed

- The finality wording no longer promises an absolute guarantee. The panel, the note and the About page now say the network will not roll a finalized block back under QMS's rules, and state that on testnet the finalizer set is run by QMS Network. The awaited Final stage now shows a "Waiting for finality" indicator so it reads as pending rather than missing.

### Fixed

- The latest and finalized block figures are now read together from the network's own RPC in one snapshot, so the finalized block can never be shown above the latest (an earlier panel could show them inconsistently because the latest height was read with a method a backup RPC could answer). During an RPC outage the panel could also show a misleading "Latest block" read from a backup RPC (for example #0). Block figures are now sticky across a failed round and a latest value below the transaction's own block is ignored. Finality itself was never affected: it is read only from the network's own RPC. When a swap becomes final, the panel explains that QMS marks it final with a post-quantum signature and that a final block can never be reversed. The About page has a short "Finality you can trust" section, which says plainly that on testnet the finalizer set is still run by QMS Network. No contract changed.

Only changes that were made and checked are listed. Plans are in the [roadmap](ROADMAP.md).

## Version 17: first pair on the Swap page, 1 January 2027

Live on https://swapenta.com. No contract was added or changed.

### Changed

- The Swap page opens with QMS and USDC instead of QMS and tUSD, because that pool now holds the most QMS and a small trade moves its price less. A link that names its tokens works as before.

## Version 16: About page and charts after the move, 1 January 2027

Live on https://swapenta.com. No contract was added or changed. Version 15 was not published, and its chart fix is part of this version.

### Added

- A label at the top of the home page that says whether QMS Testnet is live. It reads the network: it turns amber when the network does not answer or has made no block for five minutes.
- An About page: what works today, what is planned and what each planned part needs first.

### Fixed

- The chart stopped at the move, so a token looked as if it kept its highest price after people had sold it in its pool. It now continues with the pool's own trades, and the market cap after the move is read from the pool.

## Version 14: curve chart, 1 January 2027

Live on https://swapenta.com. No contract was added or changed.

### Added

- A chart on the page of each curve token: market cap over time as candles of 1 minute to 1 day, the change since launch and over 24 hours, and the latest trades. It is rebuilt from the curve's own events. Dollars use the made-up test price and are labelled as test dollars, and QMS can be shown instead. No contract changed.

## Version 13: bonding curve, 31 December 2026

Live on https://swapenta.com. Three contracts were added. Nothing that was already deployed changed.

### Added

- Bonding curve: new tokens have a fixed supply of one billion, all of it for sale or for the pool, none for the creator, and an address that ends in 5555. At the goal, a token moves to a pool by itself and its liquidity is locked. Details are in [docs/bonding-curve.md](docs/bonding-curve.md).
- A Curve page with your tokens and their progress, and a page to buy and sell each one. Warnings about loss and about the made-up price stand above every trade.
- Pictures for created tokens. Details are in [docs/token-pictures.md](docs/token-pictures.md).
- A deploy page that signs one contract at a time, shows the details first, and stops if an address, the gas or an earlier contract is not as reviewed.
- Hostile tests: random calls by any sender, with any address and amount.
- Results of the [tests on the live network](docs/testnet-tests-2026-12-31.md#bonding-curve), with three people.
- Verified source on QMSScan, as an exact match, for the curve, price, picture and Token Creator contracts.

### Improved

- A clear message when a price moves between the check and the signature. Before, Swap could show an error code there. No money was at risk.
- Created tokens show more of their address, since many end in the same four characters.

## Token Creator and new pools, 31 December 2026

### Added

- Token Creator: create a fixed supply test token, import it, and open a pool for it. The contract is `0xF18800B99794e85d45959f1D33e5e0F220C0F74D`.
- Four pools against QMS on testnet: USDC, USDT, WETH and WBTC. These are outside test tokens with an unlimited minter.
- A deploy page for Token Creator alone. It worked on test networks only.
- Results of the [tests on testnet](docs/testnet-tests-2026-12-31.md).

The earlier contracts, their addresses and their pools did not change.

## Also published on 31 December 2026

The deployed contracts and their addresses did not change.

### Added

- USDT, USDC, WETH and WBTC, four outside test tokens on QMS Testnet, with pools against QMS only and a warning about their issuer. The first test tokens move to "Old tokens" with their pools unchanged. Details are in [docs/new-tokens.md](docs/new-tokens.md).
- Network registry: each network is described by its own files, and the app and tools read them all. QMS Testnet is still the only supported network.
- Backup for reading. When the network's RPC does not answer, balances, pools and quotes come from the QMSScan explorer, and every page says so. Finality is never taken from the backup.
- Links that open the current page inside MetaMask, Trust Wallet, OKX Wallet or Coinbase Wallet on a phone. Wallets not tried on the live site are marked "Not tested yet".
- A notice when the connected wallet is on another network, with a button to switch and the details for adding QMS Testnet by hand.
- Wallet pictures in the connect window. Names are shortened, and pictures are never loaded from the internet.
- Checks that refuse two networks with the same chain ID, and a real-money network filed as a testnet.

### Fixed

- A pasted amount such as `1,000` is now read as one thousand. A lone comma, as in `0,5`, is still a decimal mark.

- The Swap, Add and Remove buttons did nothing when the network was not answering. They now say that nothing was sent.
- An outage after a transaction was sent ended its tracking. The app now keeps waiting and continues when the network returns.
- Pools could stay on "Loading pools" when the network and its backup were both down. An error with a Try again button now appears, within about ten seconds at most.
- During an outage, the Remove tab and the portfolio said that no liquidity had been added. They now say that it could not be loaded.
- The Liquidity page was blank while it loaded. It now says Loading.
- Pool prices were rounded to two decimals, so 1.0033 appeared as 1.
- Opening a window no longer outlines its Close button.
- The page for a wrong address follows the Swapenta design.
- Final compared block numbers only. The app now also checks that the finalized block is the one that holds the transaction, and starts waiting again if the network replaced it.
- The deadline is read after approvals, so waiting for an approval no longer uses it up.

### Changed

- New pools: outside test tokens pair only with QMS, created tokens with tUSD or QMS, and old tokens get no new ones. All five existing pools stay.
- Prices, portfolio totals and statistics are counted apart for the new and the old tokens.
- GitHub Actions updated to checkout 7.0.1, setup-node 7.2.0 and setup-python 7.1.0, pinned to exact commits.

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

- Pasting an amount with a thousands comma, such as `1,000`, is read as `1.000`. The amount shown is the amount used, so check it before signing. Fixed after this version.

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
