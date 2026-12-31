# Token Creator: design

**Status: Implemented, Tested.** The owner approved this design and its six recommendations on 31 December 2026. The contract was deployed to QMS Testnet the same day, signed by the owner, at [`0xF18800B99794e85d45959f1D33e5e0F220C0F74D`](https://testnet.qmsscan.io/address/0xF18800B99794e85d45959f1D33e5e0F220C0F74D). Its code on chain matches this repository. It has not had an independent audit. The pages opened on https://swapenta.com the same day, and the whole journey was [tested from an iPhone](testnet-tests-2026-12-31.md). Results are in [token-creator-security.md](token-creator-security.md).

## Summary

Anyone could create a simple test token on QMS Testnet from the Swapenta website, then open a pool for it.

- The supply is fixed when the token is created, and all of it goes to the creator.
- No one can mint more, pause it, tax it, freeze it or change it. That includes us.
- It needs one new contract. The deployed factory, router, pools and test tokens stay as they are.
- Swapenta charges nothing for creating a token. The user pays only the network fee, in free test QMS.

## Scope

| Included | Not included |
|---|---|
| Create a token | A token for Swapenta itself |
| See the tokens you created | Mainnet, or anything with real value |
| Open a pool, swap and manage liquidity | Logos, websites or social links |
| Import a created token by its address | Tokens made elsewhere |
| Clear labels and warnings | Vesting, sales, liquidity locks, trending lists |

## Technical design

### The parts

| Part | New? | Job |
|---|---|---|
| `SwapentaTokenCreator` | New contract | Checks the input, creates the token and records it |
| `CreatedToken` | New contract, one per token | A standard ERC-20 with a fixed supply |
| Factory, router and pools | Existing, unchanged | Already accept any ERC-20, so no change is needed |
| Web app | Changed | A create page, an import box and labels |

### Creating a token

1. The user enters a name, a symbol and a supply.
2. The app checks them and simulates the transaction.
3. The wallet shows the request, and the user confirms.
4. The creator contract checks the input again. The website's checks can be skipped by calling the contract directly.
5. It deploys the token. The token mints its whole supply to the user in its constructor, and has no mint function afterwards.
6. It records the token and emits an event.
7. The app follows the transaction until it is Final, and only then offers to open a pool.

### Interface, for review

| Function | Who can call it | Result |
|---|---|---|
| `create(name, symbol, supply)` | Anyone | Creates a token and returns its address |
| `isCreated(token)` | Read-only | Whether this contract created the token |
| `creatorOf(token)` | Read-only | Who created it |
| `tokenCount(creator)`, `tokenAt(creator, index)` | Read-only | A creator's tokens, one at a time |

The list is stored on chain because the QMS RPC returns at most 100 blocks of events per request. The app would otherwise depend on the explorer to find a user's tokens.

### Rules for each token

| Field | Rule | Reason |
|---|---|---|
| Name | 1 to 32 characters: English letters, digits, single spaces | Blocks invisible and look-alike characters |
| Symbol | 2 to 10 characters: English letters and digits | Same |
| Decimals | Always 18 | One less thing to get wrong |
| Supply | 1 to 1,000,000,000,000,000 whole tokens | Stays inside what a pool can hold |

The token uses OpenZeppelin's ERC-20, the version already in the project. It adds no functions of its own.

### Address

We propose `CREATE2`, with the creator's address and their own counter in the salt. The address then depends only on that user and their input. If the network replaces a recent block, one user's token cannot end up at an address that another user was shown.

## Permissions

| Action | Swapenta | Token creator | Anyone |
|---|---|---|---|
| Create a token | Yes, like anyone | Yes | Yes |
| Mint more | No | No | No |
| Pause, freeze, block or tax | No | No | No |
| Change the name, symbol or supply | No | No | No |
| Change or stop the creator contract | No | No | No |
| Hide a token in our app | Yes | No | No |

The creator contract has no owner and holds no funds. The cost of this choice: if it has a bug, it cannot be paused. The app would stop using it, and a corrected one would be deployed at a new address.

## Fees

| Option | For | Against |
|---|---|---|
| **No fee (recommended)** | Simple. The contract never touches money | No income |
| A fixed fee in QMS | Slows spam slightly | Test QMS is free, so it barely does. It adds code that handles money and must be reviewed |
| A share of the supply to the treasury | None on a testnet | Users distrust it, and the treasury fills with worthless tokens |

Swaps in a created token's pool pay the usual 0.30%: 0.25% to liquidity providers and 0.05% to the treasury. Nothing changes there.

## Security

| Risk | What we would do | What remains |
|---|---|---|
| A token copies a known name, such as USDT | The app refuses the symbols of listed tokens and well-known coins. It always shows the address and "Created by a user" | The contract does not refuse them, so a direct caller can still make one. The app would not list it by itself |
| The creator holds the whole supply and sells into the pool | Show the creator's share of the supply | It is still possible. A fixed supply does not make a token fair |
| The creator withdraws the pool's liquidity | Show who holds the pool shares, and warn before a swap | It is still possible. Locking liquidity is outside this version |
| A harmful token is imported | Only tokens where `isCreated` is true can be imported | Other tokens cannot be used in the app at all |
| Look-alike or invisible characters | Refused by the contract | None known |
| Spam | No public list. A user sees only their own tokens and those they import | Anyone can still create many |
| A supply too large for a pool | The limit in the contract | None known |
| A token used before it is final | The pool step opens only after Final | A user can go around the app |
| Harmful text in a name | Only plain characters are accepted, and the app shows them as text | Offensive words are possible. The app can hide a token |

"Verified" would never be written on a created token. The label would be: **Created by a user. Not reviewed by Swapenta.**

### Tests before any deployment

- Unit tests for every rule in the table above, at and just past each limit.
- Fuzz tests with random names, symbols and supplies.
- Invariant: the total supply never changes after creation.
- The real factory and router with a created token: open a pool, add, swap, remove.
- Proof that the token has no mint, pause, owner or upgrade function.
- Slither with no unreviewed high or medium result.
- The whole journey in the app with a test wallet on a local copy of the network, then on an iPhone.
- An internal review. That is **not** an independent audit.

## User experience

### Create

```
Create a test token
[ Name                    ]
[ Symbol                  ]
[ Supply                  ]

Preview
  1,000,000 MOON, all sent to your wallet
  Cannot be changed later
  Swapenta fee: none
  Network fee: about 0.0001 QMS

[ ] I understand this is a test token with no value

[ Create token ]
```

Errors appear beside the field and say what to do, for example "Use only English letters and digits".

### After it is created

1. The five stages appear as they do for a swap: Quoted, Approved, Signed, Executed, Final. No approval is needed, so that stage completes at once.
2. The page shows the address, a copy button and a link to the explorer.
3. **Open a pool** leads to the liquidity page with the new token and tUSD chosen. It explains that the two amounts set the first price.

### Using someone else's token

1. The user pastes an address in the token list.
2. The app checks `isCreated`. If it is false, the token is refused with an explanation.
3. A card shows the name, address, creator, the creator's share of the supply and whether a pool exists.
4. The user confirms, and the token is kept on that device only.

A created token shows its first letter in a dashed circle, or a [picture chosen by its creator](token-pictures.md) in the same circle, and a mark that shows it was made by a user.

### Changes in the app

The app reads its tokens from a fixed list when it is built. Imported tokens would be added to that list on the user's device. Pools, quotes, balances, portfolio and history all use the list, so each needs testing again. This is the largest part of the work.

Created tokens would have pools against tUSD or QMS only, so that routes stay short and predictable. This is a rule of our app. The live factory accepts any pair, and it cannot be changed.

Listed tokens have their own rules, in [new-tokens.md](new-tokens.md).

Existing pools, liquidity and swaps are not affected. A swap from tUSDC to tUSDT still goes through tUSD.

## Requirements

- Approval of this design, then separate approval for writing, for deploying and for publishing.
- Test QMS in the deployer wallet. It is free from the faucet.
- The owner signs the deployment. Claude never holds a key.
- No new service, account or paid package.

## Costs

Simulated on QMS Testnet on 31 December 2026, at the gas price of that moment. Test QMS has no value.

| Action | Paid by | Gas | Test QMS |
|---|---|---|---|
| Deploy the creator contract | Owner, once | 1,058,540 estimated | About 0.0001 |
| Create a token | User | 585,227 estimated for a first token | About 0.0001 |
| Open its pool | Creator, once per pool | 1,752,548 measured, before adding liquidity | About 0.0002 |
| Website, code and checks | Nobody | | Free on the current plans |

An independent audit is a real cost and would be needed before any mainnet version. We have no quote, so no figure is given here.

## Limits

- Testnet only. If QMS resets the network, every created token disappears.
- A mistake in a name or supply cannot be corrected. The user creates another token.
- Tokens sent to a wrong address are lost.
- We expect QMSScan to recognise the source of each token after the first one is verified. This has not been tested.
- A mainnet version would also need legal advice, because helping the public issue tokens can be regulated.

## Decisions, approved on 31 December 2026

| # | Question | Decision |
|---|---|---|
| 1 | Fee for creating a token | None |
| 2 | Which tokens can be imported | Only those made by this contract |
| 3 | A public list of created tokens | No. Own and imported tokens only |
| 4 | Logos | Not in this version. Added later the same day, see [token-pictures.md](token-pictures.md) |
| 5 | An owner who could pause the creator contract | No owner |
| 6 | Pools offered in the app | Against tUSD and QMS only |

## Order of work, each with its own approval

1. This design.
2. The contract and its tests, on this computer only.
3. The app pages, tested on a local copy of the network.
4. Results and the internal review presented.
5. Deployment to QMS Testnet, signed by the owner.
6. Website update and a real test on an iPhone.
