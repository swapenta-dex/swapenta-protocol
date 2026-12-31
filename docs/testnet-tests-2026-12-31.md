# Tests on QMS Testnet, 31 December 2026

Run by the owner in the MetaMask app on an iPhone, on https://swapenta.com or on the same version at a preview address before it was published. Where another person took part, the table says so. Each transaction below succeeded, and the network marked its block as final. Test tokens have no value. These tests show that the features work. They are not a security audit.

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

## Bonding curve

Three wallets of different people took part. The test price of $500 for 1 QMS is made up, and the goal of 20 test QMS has no real value.

### From a new token to a locked pool

| Test | Expected | Actual | Result |
|---|---|---|---|
| Deploy TestReferencePrice | Same code as this repository | The same | [PASS](https://testnet.qmsscan.io/tx/0x4ef3ed4846208808f16ecb727191f26ed454b3cb4cd14e98c17659e3c1526420) |
| Deploy SwapentaCurve | Same code, goal of 20 QMS | The same | [PASS](https://testnet.qmsscan.io/tx/0x09d07d0a72648c20b67e668be1d70bfe83d41c03ca01d4803fb12f27bc3ba705) |
| Deploy SwapentaTokenPictures | Same code as this repository | The same | [PASS](https://testnet.qmsscan.io/tx/0x45e1886161eb57734f99e3081eeeb70aa1482e46e7c35145cc8f02d2e2b1d44d) |
| Create Curve Test, CTEST | 1,000,000,000 on the curve, 0 for the creator, an address ending in 5555 | The same | [PASS](https://testnet.qmsscan.io/tx/0x8eb8bdcd378ec20a9e92faa90d8e7b489f4e48aa04d971b44b4fb4aeecac3b27) |
| Save a picture for it | Shown on the site | Shown | [PASS](https://testnet.qmsscan.io/tx/0x7c3134393ec201e03a3f3087aee9ac577c9c3f173802fc75f98c1361dec46a33) |
| Creator buys with 0.1 QMS | 15,716,952 CTEST | 15,716,952 | [PASS](https://testnet.qmsscan.io/tx/0x4b714ebed26801ff2f0cc50cb7e599f1bb4f561d9754ec9bf7bcdc31577f0b4c) |
| Creator buys with 1 QMS | Price and count follow the formula | 134,966,813 CTEST | [PASS](https://testnet.qmsscan.io/tx/0x2bef6fd1046e9a22de31c88d633dbe5f6c41fd5f423cb57be9dc42c8e1c526a2) |
| A second person buys with 11 QMS | The same | 536,326,097 CTEST | [PASS](https://testnet.qmsscan.io/tx/0x525d802981bead91ed7b1bfc9ecb06ca8ba8c4a054e0de4a7b5d1d036af695e4) |
| A third person sends 8 QMS and reaches the goal | Pays only the 7.9602 QMS that are missing | Paid 7.9602, and the rest came back | [PASS](https://testnet.qmsscan.io/tx/0xcf11b487fe2cd1505d519051c73982293744d8451b8493f97d2234aa8b9102bf) |
| The token moves to its pool | In that same transaction, once: 20 QMS and 200,000,000 CTEST | The same | [PASS](https://testnet.qmsscan.io/tx/0xcf11b487fe2cd1505d519051c73982293744d8451b8493f97d2234aa8b9102bf) |
| Liquidity after the move | All shares at an address nobody has a key for | 100% | [PASS](https://testnet.qmsscan.io/address/0xD524a9c129844b84147Bad33975eC8aD10d01bFC) |
| Left in the curve contract | Fees only | 0.060180541624874624 QMS, all of it fees | PASS |
| Paid by all buyers together | 20.0602 QMS, as calculated before | 20.0602 QMS | PASS |
| Creator sells 150,683,766 CTEST in the new pool | 8.57899 QMS, with a price impact of 42.89% shown first | 8.57899 QMS | [PASS](https://testnet.qmsscan.io/tx/0xe03846a1d82b9a321b5ebdc291b14fcc4ed8688d4b68e153fff2767194717c83) |

### Selling back before the goal

| Test | Expected | Actual | Result |
|---|---|---|---|
| Create Sell Test, STEST | The same as above | The same | [PASS](https://testnet.qmsscan.io/tx/0x5ff6e8a96d05c5ce3599e80c8e861285989f25b7e3c84b7f55a6985990bcefa4) |
| Buy with 0.1 QMS | 15,716,952 STEST | 15,716,952 | [PASS](https://testnet.qmsscan.io/tx/0x4120a847560a9dfd6f985f8f02aeaf67e55186ffb847a62d26f9460513288914) |
| Sell all of it back | 0.0994009 QMS: the price paid minus both fees | 0.0994009 QMS | [PASS](https://testnet.qmsscan.io/tx/0x4fb25aa5e5cdcf7ac93c53413a8207ca57df73798427dc17aac2df179e7b2e38) |
| The curve afterwards | Back to its start, with all 1,000,000,000 | The same | PASS |
| Allowance left | 0 | 0 | PASS |

CTEST is `0x14542a4EA6F80c76Ca4f9771dE248D0BB8fb5555` and STEST is `0xBfB760c87267cA647Cde42b35EB38Cd06B1A5555`. They are tests, not Swapenta project tokens. The sale of the creator lowered the CTEST price by about two thirds, which is the risk that the site warns about before every purchase. The other two people knew that it was a test.

## Not tested

- Wallets other than the MetaMask app on iPhone.
- Withdrawal from the USDT, WETH and WBTC pools.
- Use by many people at the same time.
- Sending the waiting curve fees to the treasury on the live network. It is tested on a local copy.
