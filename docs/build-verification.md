# Build verification

Does the code on QMS Testnet come from the source in this repository? This page records the answer and how to repeat it.

**Result at block 279510, 2027-01-01 22:48 UTC: 32 PASS, 0 MISMATCH, 0 NOT CHECKED.** All eight contracts that Swapenta deployed pass.

> This compares code. It does not say that the code is safe. Swapenta has not been independently audited. See the [security review](../SECURITY-REVIEW.md).

## Contracts deployed by Swapenta

| Contract | Address | Deployed in block | Matching commit | Result |
|---|---|---|---|---|
| SwapentaFactory | [`0x562F233291FEd5990cf244e9a6187f761BeE8C88`](https://testnet.qmsscan.io/address/0x562F233291FEd5990cf244e9a6187f761BeE8C88) | [248580](https://testnet.qmsscan.io/tx/0xc2bd4b17e2ca3ab3f4c05e788f2ba0f60a18e68ce4caadd95d1712afd49d64d0) | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| WQMS | [`0x9450eDe6d8b44133db530873928168421996fBCF`](https://testnet.qmsscan.io/address/0x9450eDe6d8b44133db530873928168421996fBCF) | [248592](https://testnet.qmsscan.io/tx/0x574c55cbe577bd4d92b5bf048edee13244daed9fe1670a6ac14d4040072b83c5) | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| SwapentaRouter | [`0x504bDa0c9B24dFEd85a464D0832d2b78bc95B044`](https://testnet.qmsscan.io/address/0x504bDa0c9B24dFEd85a464D0832d2b78bc95B044) | [248593](https://testnet.qmsscan.io/tx/0x5d128cc415b026a776f01be507c57289ef1ccfc62fdccc0f19188be577e76fb6) | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| TestTokenKit | [`0xD79d548465882CB323d8916A9366aD5880968D72`](https://testnet.qmsscan.io/address/0xD79d548465882CB323d8916A9366aD5880968D72) | [248784](https://testnet.qmsscan.io/tx/0x8e256e31c03e079a5a8b49c1f2fb365b729b8064e6e15c92b505af1cddc42302) | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| SwapentaTokenCreator | [`0xF18800B99794e85d45959f1D33e5e0F220C0F74D`](https://testnet.qmsscan.io/address/0xF18800B99794e85d45959f1D33e5e0F220C0F74D) | [267289](https://testnet.qmsscan.io/tx/0x46a27741e253c495c1227688f1fc1dc06c2adfb77e74f4d5e2f686f6032baf3e) | [`36d764c`](https://github.com/swapenta-dex/swapenta-protocol/commit/36d764c) | PASS |
| TestReferencePrice | [`0xd8Bd4b82415ecd13798e6463D67c62A4d3FBA64E`](https://testnet.qmsscan.io/address/0xd8Bd4b82415ecd13798e6463D67c62A4d3FBA64E) | [268575](https://testnet.qmsscan.io/tx/0x4ef3ed4846208808f16ecb727191f26ed454b3cb4cd14e98c17659e3c1526420) | [`a3d071f`](https://github.com/swapenta-dex/swapenta-protocol/commit/a3d071f) | PASS |
| SwapentaCurve | [`0xD6BA2348eE24fd0611085e2451d2D5B370a6FdBC`](https://testnet.qmsscan.io/address/0xD6BA2348eE24fd0611085e2451d2D5B370a6FdBC) | [268593](https://testnet.qmsscan.io/tx/0x09d07d0a72648c20b67e668be1d70bfe83d41c03ca01d4803fb12f27bc3ba705) | [`a3d071f`](https://github.com/swapenta-dex/swapenta-protocol/commit/a3d071f) | PASS |
| SwapentaTokenPictures | [`0xa7413277b4B43cedDE2612AC39D9bD96f2C3A72A`](https://testnet.qmsscan.io/address/0xa7413277b4B43cedDE2612AC39D9bD96f2C3A72A) | [268601](https://testnet.qmsscan.io/tx/0x45e1886161eb57734f99e3081eeeb70aa1482e46e7c35145cc8f02d2e2b1d44d) | [`a3d071f`](https://github.com/swapenta-dex/swapenta-protocol/commit/a3d071f) | PASS |

**Matching commit** is the first commit that holds the final source of a contract. Each of those commits was checked out and built again, and gave the same bytecode. It is not proof that the contract was deployed from that commit: seven of the eight were deployed before their final source was committed, by up to three and a half hours. Only the source of SwapentaTokenCreator was committed first.

## Build settings

The same for every contract. The full record is [`deployments/build-info/testnet.json`](../deployments/build-info/testnet.json).

| Setting | Value |
|---|---|
| Compiler | Solidity 0.8.30+commit.73712a01 |
| EVM version | prague |
| Optimizer | On, 200 runs |
| Through IR | No |
| Metadata hash | ipfs |
| Linked libraries | None |

## What is compared

| Check | Deployed contracts | Pools | Tokens |
|---|---|---|---|
| Runtime code on the network has the recorded hash | Yes | Yes | Yes |
| Constructor values inside that code are the expected ones | Yes | Yes | Yes |
| QMSScan holds the same runtime code | Yes | Yes | Yes |
| Creation code and constructor arguments | Yes | Yes | No |
| The recorded transaction made the contract | Seven of eight | No | No |

TestTokenKit has no recorded transaction. Its address, like that of each pool, is a hash of its creation code, and that is checked instead.

The results:

- **PASS**: everything above that applies is the same, to the last byte.
- **MISMATCH**: anything differs. There is no "almost".
- **NOT CHECKED**: the network's code is the recorded one, but QMSScan does not list the contract, so the second copy could not be compared. It is not counted as a pass.

## Contracts made by those contracts

User tokens were made by users. Swapenta does not review them, and a PASS says only that the token has the standard code.

| Contract | Address | Code | Matching commit | Result |
|---|---|---|---|---|
| tUSD token | [`0xf27B542087336Bc8c5E25E1b1CC39b77347e0397`](https://testnet.qmsscan.io/address/0xf27B542087336Bc8c5E25E1b1CC39b77347e0397) | TestToken | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| tUSDC token | [`0xa41fa867f8d93eA298b1b6cC3241B0880666E0f1`](https://testnet.qmsscan.io/address/0xa41fa867f8d93eA298b1b6cC3241B0880666E0f1) | TestToken | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| tBTC token | [`0xeB953A37C4e5AB93E1E5c4ee30fdAB513826EC12`](https://testnet.qmsscan.io/address/0xeB953A37C4e5AB93E1E5c4ee30fdAB513826EC12) | TestToken | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| tETH token | [`0xeAc91730f8fc637B73491CD814CD86b9336e7018`](https://testnet.qmsscan.io/address/0xeAc91730f8fc637B73491CD814CD86b9336e7018) | TestToken | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| tUSDT token | [`0x27ceFDFD653B5305159e8c9aF8C6462796372863`](https://testnet.qmsscan.io/address/0x27ceFDFD653B5305159e8c9aF8C6462796372863) | TestToken | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| tUSDC and tUSD pool | [`0xf678BD17c730A881d5B76D4352AFC9620923e6A0`](https://testnet.qmsscan.io/address/0xf678BD17c730A881d5B76D4352AFC9620923e6A0) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| tBTC and tUSD pool | [`0x494FA277110Ca7226Ac4082DbD4c7d80C54F2C61`](https://testnet.qmsscan.io/address/0x494FA277110Ca7226Ac4082DbD4c7d80C54F2C61) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| tETH and tUSD pool | [`0x405228A550510032EdD0993915b627f47797d4FE`](https://testnet.qmsscan.io/address/0x405228A550510032EdD0993915b627f47797d4FE) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| tUSDT and tUSD pool | [`0xae40b62686cEfCaE75f381d8C981371a561C7bF1`](https://testnet.qmsscan.io/address/0xae40b62686cEfCaE75f381d8C981371a561C7bF1) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| QMS and tUSD pool | [`0x7542424E70413FC1570a36f3a37F75C5Bcb06950`](https://testnet.qmsscan.io/address/0x7542424E70413FC1570a36f3a37F75C5Bcb06950) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| QMS and USDC pool | [`0x3E3F67fA3f65E6fe33604083Cee588B6a89f7D98`](https://testnet.qmsscan.io/address/0x3E3F67fA3f65E6fe33604083Cee588B6a89f7D98) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| USDT and QMS pool | [`0xC52D2528517914d5C6A16Fe0B28043f625823a68`](https://testnet.qmsscan.io/address/0xC52D2528517914d5C6A16Fe0B28043f625823a68) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| WETH and QMS pool | [`0x57D0f2C3BCA60537801DC69eABa073a924c8D3D0`](https://testnet.qmsscan.io/address/0x57D0f2C3BCA60537801DC69eABa073a924c8D3D0) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| WBTC and QMS pool | [`0x7571260a3BB35a087B9f0F944e636Ac19FDE4ADe`](https://testnet.qmsscan.io/address/0x7571260a3BB35a087B9f0F944e636Ac19FDE4ADe) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| DEMO and tUSD pool | [`0x6aaB05995311F5F19D9eb02935800A1a1a64203E`](https://testnet.qmsscan.io/address/0x6aaB05995311F5F19D9eb02935800A1a1a64203E) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| CTEST and QMS pool | [`0xD524a9c129844b84147Bad33975eC8aD10d01bFC`](https://testnet.qmsscan.io/address/0xD524a9c129844b84147Bad33975eC8aD10d01bFC) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| QMS and STEST pool | [`0xBC4033BE838061fbc193b8e0EdFAC7bd311B6804`](https://testnet.qmsscan.io/address/0xBC4033BE838061fbc193b8e0EdFAC7bd311B6804) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| MON and QMS pool | [`0x4663D309C60aab440AE2FDb842a3F35CBca8178B`](https://testnet.qmsscan.io/address/0x4663D309C60aab440AE2FDb842a3F35CBca8178B) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| QMS and mmm pool | [`0xf541AF192104eE66F898ad6a3e91A51041727bE8`](https://testnet.qmsscan.io/address/0xf541AF192104eE66F898ad6a3e91A51041727bE8) | SwapentaPair | [`0c7fd46`](https://github.com/swapenta-dex/swapenta-protocol/commit/0c7fd46) | PASS |
| DEMO token, made by a user | [`0x35ab0C73f82f4Dc7d061FA9a904E37b9B2D97F67`](https://testnet.qmsscan.io/address/0x35ab0C73f82f4Dc7d061FA9a904E37b9B2D97F67) | CreatedToken | [`36d764c`](https://github.com/swapenta-dex/swapenta-protocol/commit/36d764c) | PASS |
| CTEST token, made by a user | [`0x14542a4EA6F80c76Ca4f9771dE248D0BB8fb5555`](https://testnet.qmsscan.io/address/0x14542a4EA6F80c76Ca4f9771dE248D0BB8fb5555) | LaunchToken | [`a3d071f`](https://github.com/swapenta-dex/swapenta-protocol/commit/a3d071f) | PASS |
| STEST token, made by a user | [`0xBfB760c87267cA647Cde42b35EB38Cd06B1A5555`](https://testnet.qmsscan.io/address/0xBfB760c87267cA647Cde42b35EB38Cd06B1A5555) | LaunchToken | [`a3d071f`](https://github.com/swapenta-dex/swapenta-protocol/commit/a3d071f) | PASS |
| MON token, made by a user | [`0x0eE0a05c0Fe830b1C12289F935fe2aE014DA5555`](https://testnet.qmsscan.io/address/0x0eE0a05c0Fe830b1C12289F935fe2aE014DA5555) | LaunchToken | [`a3d071f`](https://github.com/swapenta-dex/swapenta-protocol/commit/a3d071f) | PASS |
| mmm token, made by a user | [`0xFe78360A2B48E61ED472C69eDB78711e9CDc5555`](https://testnet.qmsscan.io/address/0xFe78360A2B48E61ED472C69eDB78711e9CDc5555) | LaunchToken | [`a3d071f`](https://github.com/swapenta-dex/swapenta-protocol/commit/a3d071f) | PASS |

User tokens are found through their pools. A token made by the first Token Creator without a pool is not in the list.

## Earlier results

| Block | Time, UTC | Result | Note |
|---|---|---|---|
| 279265 | 2027-01-01 22:06 | 30 PASS, 0 MISMATCH, 2 NOT CHECKED | The MON and QMS pool and the mmm token were not checked, because QMSScan did not list them yet. It lists both now |

## Hashes

All are keccak256. The source hash covers the path and hash of every file that the contract is compiled from, OpenZeppelin's included. The runtime hash is taken with constructor values set to zero, as the compiler leaves them.

**SwapentaFactory**, `src/SwapentaFactory.sol:SwapentaFactory`

    source    0x2395e3cfb660d514444fe313a12f8ea31292c7d169c96d95f3690db95aeceb54
    creation  0x26ea343f6170b0a1b197d58c069e0cdaaa1999b90c574665413eb6bb1868f795
    runtime   0xe0997a7df689af1410dea523fde28abec2d041ba142a1357f874e496b7c956ec

**WQMS**, `src/WQMS.sol:WQMS`

    source    0xc9417d8b86dc590eb202ba9bd2414fd08a5ce3db350cffbc91471c4e2d839ee9
    creation  0xe83f8cee6696744e82597878bf608e735b32a3ecba214fc249ecab360b970cd5
    runtime   0x719ceab4279028900938969ad30fcf5965ce113c29c79f6361f06bbf21e16968

**SwapentaRouter**, `src/SwapentaRouter.sol:SwapentaRouter`

    source    0x040cbd7b4b7e72c6529b96bbfe1f0416f4fc408152b8341196a6846f8bbbfd4f
    creation  0x9eba5b0646f93b14c952021c5d8f015252bd0501f66be55abc6fe63c5442df1c
    runtime   0xd4ff36a9f9f8f5a678e3fc1dab70e862507331c5f338ec144747e5be609755f2

**TestTokenKit**, `src/testnet/TestTokenKit.sol:TestTokenKit`

    source    0xccc9972f3a63259420dc5e5b2aa3add437606e1fbbf708d1e615a8106a055628
    creation  0xf488b9a07c0a22227ff5af1ef5928cbb245beb6451648719a4e615dc26308540
    runtime   0xf09c17f281613b27275ff07950667113f6bf5a1db1633b5c7f519897ae27bd53

**SwapentaTokenCreator**, `src/creator/SwapentaTokenCreator.sol:SwapentaTokenCreator`

    source    0x4a506f078526ec31224945611805406918fe769b7adea824d9d292e521c90479
    creation  0x99aa15424eb138ff2e738605ccfb7f2e481c8196f3897df9ae402957b897e2d7
    runtime   0x4abd31debf4c8038aef036f0d1eb0bf6a66c5cbf4d2dfcf4db717d57aff82459

**TestReferencePrice**, `src/launch/TestReferencePrice.sol:TestReferencePrice`

    source    0x6e2861aaed9cacbbfecabc892932d6055597dbdb194164c4645e19ee4e0c6121
    creation  0x597901b25567927ec86bace7e9244aaebfe4dc7bfd07c765f850e7bb68bcbc81
    runtime   0xfb9b0d7bb0b2d3b4ac437af08a18c979f5e6c6c3c271291e438374e39bb9da7a

**SwapentaCurve**, `src/launch/SwapentaCurve.sol:SwapentaCurve`

    source    0x6cec0367cf39bfa60c313b6b49b8bae5d18e28cb69086f6cab9eea79d98fb5d2
    creation  0x5f269f5d87c979df5e21f8b66b1a613d4a215b76ada5de312b6c3ff9c668c304
    runtime   0x46ced946835870b1f09bda13c59f0c84b59f5cc370d4ae055f701c29f5ee6057

**SwapentaTokenPictures**, `src/creator/SwapentaTokenPictures.sol:SwapentaTokenPictures`

    source    0x9af94d7974e9e1006736d048151c3f91bbbfcd741f671d652c9941e72ee951fe
    creation  0xca670705b881f66fe81d52d5243cb04ff4093867e154bc0a69c4f34b8830a67d
    runtime   0x34fa30c15af29e3654fe9b7493d48de080f84fde16b8ae6b98a601accbf97001

**SwapentaPair**, `src/SwapentaPair.sol:SwapentaPair`

    source    0xf6cf83bc5b88b9168e336228ef8dfc5dac9594b8508fd36c265b077edcb4561d
    creation  0xef18400a9bf4fc0245b79ab88f58b7902221c63326b4a67de8e40c69a0b4ce45
    runtime   0x8ec177c422ee7b044491848d7368ae5d8d3f5715d14760ba3cbc4fef29d113fa

**CreatedToken**, `src/creator/CreatedToken.sol:CreatedToken`

    source    0xc824ded8750b385cd0a3574aedfa26d18cca0492c83a6c81d896ef430d4ff4d0
    creation  0x578dcc1ca60a44d103ec6cfc1e8fb2c43096b674826dd411ae56ab81262dcecd
    runtime   0x2c1ef2a2b60f12645652f81ec3801450e6a8f1cd3de5d7ac06da69edfacbb7b9

**LaunchToken**, `src/launch/LaunchToken.sol:LaunchToken`

    source    0x683d86ba871c78a29195c113475e1c4d6b2ebbc85f8dafe907562e24c8668789
    creation  0x0430cea200b586f56432e11eca136c0111f62a7bdb950778cc4b5662c7e37af0
    runtime   0x0ab0607c9cea13f4c321cf62c21c92d9f2256897a91a80cf81feb69b2934292f

**TestToken**, `src/testnet/TestTokenKit.sol:TestToken`

    source    0xccc9972f3a63259420dc5e5b2aa3add437606e1fbbf708d1e615a8106a055628
    creation  0x68e0ac83437258b392b2099b2f12e4455e96968c4f68e9c3d67c0f227492893e
    runtime   0x489d0799af8dd111a5156bc203cc72165ae1fd981b7927df8a095c4b29bfaca4

## Repeat it

Compare the network with the record. This needs Node.js and no compiler, and it only reads:

    npm ci
    node scripts/verify-build.mjs

It ends with 0 when everything passes, 1 for a mismatch or an error, and 2 when something could not be checked.

Compare the record with the source. This needs Foundry 1.7.1:

    (cd contracts && npm ci && forge build)
    node scripts/build-info.mjs testnet

The addresses come from `deployments/testnet.json` and `config/tokens/testnet.json`, which this record does not change. Contracts made later are not in the tables above, but the first command finds new pools by itself.
