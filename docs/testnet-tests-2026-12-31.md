# Tests on QMS Testnet, 31 December 2026

Run by the owner on https://swapenta.com, in the MetaMask app on an iPhone. Each transaction below succeeded, and the network marked its block as final. Test tokens have no value. These tests show that the features work. They are not a security audit.

## New pools

| Test | Expected | Actual | Result |
|---|---|---|---|
| Open QMS and USDC | 15.95 QMS and 7.946442 USDC | The same | [PASS](https://testnet.qmsscan.io/tx/0xcb9766280ae7ed7628550e5e0b6f13e8c9899c01b78fbfb76dae80275208d1f5) |
| Swap 0.1 QMS to USDC | 0.049362 USDC | 0.049362 USDC | [PASS](https://testnet.qmsscan.io/tx/0xb7edf72bdd53e8d6d7e53269c411a9807fdae98cfd29cd4569c966949355032d) |
| Withdraw 25% of QMS and USDC | 4.0125 QMS and 1.97427 USDC | 4.012487 QMS and 1.974269 USDC | [PASS](https://testnet.qmsscan.io/tx/0x86a05335a4f259f750fb7fb1c03fd6794ad84f94f791b51c2761ad03c391005f) |
| Open QMS and USDT | 1.495 QMS and 0.745167 USDT | The same | [PASS](https://testnet.qmsscan.io/tx/0x5b3092b4f46fafecde32672fbec0a8f64757e863134cbe78c56f3a349dd72415) |
| Open QMS and WETH | 1.495 QMS and 0.000457717938801192 WETH | The same | [PASS](https://testnet.qmsscan.io/tx/0x68d45e854c863b329ddb1beda1e134cee2a82c029b5e2c1532df2ef2f5a830c9) |
| Open QMS and WBTC | 1.495 QMS and 0.00001467 WBTC | The same | [PASS](https://testnet.qmsscan.io/tx/0x61b2b9be872a3eefeef40cafd5fb35293a194a75b28ff4b51caaf6ddbeb120d4) |
| Swap 0.05 QMS to USDT | 0.02404 USDT | 0.024045 USDT | PASS |
| Swap 0.05 QMS to WETH | 0.00001476 WETH | 0.00001476987 WETH | PASS |
| Swap 0.05 QMS to WBTC | 0.00000047 WBTC | 0.00000047 WBTC | PASS |
| Allowance left after each step above | 0 | 0 | PASS |

Withdrawal was tested on the QMS and USDC pool only.

## Token Creator

| Test | Expected | Actual | Result |
|---|---|---|---|
| Deploy the contract | Same code as this repository | The same | [PASS](https://testnet.qmsscan.io/tx/0x46a27741e253c495c1227688f1fc1dc06c2adfb77e74f4d5e2f686f6032baf3e) |
| Create Demo Coin, DEMO | 1,000,000, all to its creator | 1,000,000 | [PASS](https://testnet.qmsscan.io/tx/0xc4df4ef2c8881a8b773b8f1c4a664fe7ab952bbf8bf9697c6d34c01ba0ac49e3) |
| Code of the created token | Same as this repository | The same | PASS |
| Import it and add liquidity with tUSD, twice | 20,000 DEMO and 200 tUSD | The same | [PASS](https://testnet.qmsscan.io/tx/0xbdae25859795491b46b85c53df19ff2cee3ba528c5f33aff000962e1450adce3) |
| Swap 1 tUSD to DEMO | 99.20546 DEMO | 99.20546 DEMO | [PASS](https://testnet.qmsscan.io/tx/0xa8ce9643e1ed0ec9c293e0d975fa6fd40f0678437c5db3ad574b378ac41cff90) |

DEMO is `0x35ab0C73f82f4Dc7d061FA9a904E37b9B2D97F67`. It is a test, not a Swapenta project token.

## Not tested

- Wallets other than the MetaMask app on iPhone.
- Withdrawal from the USDT, WETH and WBTC pools.
- Use by many people at the same time.
