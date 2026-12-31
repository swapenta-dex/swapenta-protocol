# Pictures for created tokens

**Status: Implemented, Tested.** The contract was deployed on QMS Testnet on 31 December 2026 at `0xa7413277b4B43cedDE2612AC39D9bD96f2C3A72A`. The owner has saved pictures for two tokens [on the live network](testnet-tests-2026-12-31.md#bonding-curve). It has not had an independent audit.

## What it does

The wallet that created a token can give it one small picture, replace it or remove it. The picture is stored on the network, so there is no server and no paid service. It also works for tokens that already exist. The token itself does not change.

## How it works

1. The app crops the chosen file to a square and draws it again as a 96 by 96 JPEG of at most 4,096 bytes. This happens on the user's device. Location and camera details in a photo are left out.
2. The user confirms that they may use the picture, and signs one transaction to `SwapentaTokenPictures`.
3. The contract asks Token Creator and the bonding curve who created the token, and refuses everyone else.
4. The app reads the bytes, checks them, and draws them inside the dashed circle that marks every created token.

## Risks

| Risk | What we do | What remains |
|---|---|---|
| A picture copies the logo of a known coin | The dashed circle, the "created by a user" notice and the full address stay. The creator confirms that it is not a copy | The app cannot recognise copies. Someone has to notice and report it |
| An offensive picture | `config/hidden-pictures.json` lists tokens whose picture the website does not show | It works from the next website version, not at once |
| A file made to harm the browser | Only small JPEGs are drawn. A file that claims a larger size is refused before drawing. Pictures are never treated as a page or a script | A flaw in the browser's own JPEG reader |
| A private photo is saved by mistake | A warning before signing | Removing it clears the contract. The earlier transaction stays in the network's history |
| The creator swaps the picture later | Nothing prevents it | A picture is never proof of what a token is |
| A mistake in the contract | A review before deployment found and fixed one: an unknown token must match nobody. It has no owner, holds no funds and cannot touch tokens or pools | It cannot be paused. The app would stop reading it |

## Tests, 31 December 2026

| Test | Expected | Actual | Result |
|---|---|---|---|
| Contract tests, two of them with 50,000 random inputs | All pass | 9 of 9 | PASS |
| Rules for safe pictures, with 20,000 random files | All pass, none throws | 4 of 4 | PASS |
| Save a 3000 by 2000 PNG | 96 by 96 JPEG, at most 4,096 bytes | 96 by 96, 3,185 bytes | PASS |
| Replace it with a photo that holds a location | No location or camera details stored | None | PASS |
| Remove it | The first letter returns | Returned | PASS |
| An SVG renamed to PNG | Refused | Refused | PASS |
| A file that claims 65,535 pixels, sent straight to the contract | Never drawn | Not drawn | PASS |
| Another wallet | Refused by the contract, no section in the app | Both | PASS |
| New token, then its picture | Final | Final | PASS |

These ran in a phone-size browser with a simulated wallet. On the live network, saving was tested in the MetaMask app on an iPhone. Replacing and removing were not.
