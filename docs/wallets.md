# Wallets

A wallet is called supported only after a person has used it on the live site. A simulated wallet proves that our side follows the standard. It does not prove that the real wallet works.

## Compatibility

| Wallet | Real test | Device | Date | Result |
|---|---|---|---|---|
| MetaMask, in-app browser | Swap, add, remove, portfolio | iPhone | 31 December 2026 | Works |
| Trust Wallet | None | | | Unknown |
| OKX Wallet | None | | | Unknown |
| Coinbase Wallet | None | | | Unknown |
| Rabby | None | | | Unknown |
| Rainbow | None | | | Unknown |
| Zerion | None | | | Unknown |

Seven simulated wallets with these names were listed, asked one at a time, given QMS Testnet and connected. That was on 31 December 2026.

## How a wallet connects

1. **Inside a wallet's browser, or with an extension.** The app finds every wallet that announces itself (EIP-6963) and talks to the chosen one only (EIP-1193). It asks the wallet to add QMS Testnet.
2. **In an ordinary phone browser.** The app offers links that open the same page inside a wallet app.

If the wallet stays on another network, a notice says so, and nothing can be sent.

## Links

The formats are in `lib/wallets.mjs` and come from each wallet's documentation, read on 31 December 2026. The MetaMask link was opened from Safari on an iPhone on 31 December 2026 and reached the same page. The other three have not been opened on a phone yet.

| Wallet | Documentation |
|---|---|
| MetaMask | https://docs.metamask.com/metamask-connect/evm/guides/metamask-exclusive/use-deeplinks/ |
| Trust Wallet | https://developer.trustwallet.com/developer/develop-for-trust/deeplinking |
| OKX Wallet | https://web3.okx.com/build/docs/waas/app-universal-link |
| Coinbase Wallet | https://docs.cdp.coinbase.com/coinbase-wallet/developer-guidance/mobile-dapp-integration |

Rabby, Rainbow and Zerion have no link here because we did not find a documented format.
