# Deploying from a phone

1. `npm run prepare-deploy -- testnet` writes `dist/deploy-testnet/index.html`: one file, no outside resources, no keys.
2. Host that folder and open its address in the browser inside the MetaMask app.
3. Connect the Deployer account, check the treasury address, and confirm three transactions: factory, WQMS, router.
4. Copy the result, save it to a file, and run `npm run record-deploy -- testnet <file>`.

The page saves each transaction hash as soon as it is sent. If the phone reloads the page, "Continue deployment" waits for those transactions instead of sending them again.

Tested with a mock wallet on a local node: missing wallet, wrong account, empty balance, rejected signature, reload halfway, and a full deployment (about 4.6 million gas). In the MetaMask app, the first attempt failed because the account had no permission on the newly added network. The page now requests both together.

# Going back to an earlier version

**Website.** In Cloudflare, open the `swapenta` Pages project and its Deployments list. Open the menu beside an earlier deployment and choose the rollback option. No upload is needed.

**Code.** Releases are tagged. `git checkout before-v6` shows the code before the token pictures and market prices; `git revert <commit>` undoes one change and keeps the history.

**Contracts.** They cannot be changed or rolled back. A new version means new addresses, and the old pools keep working.
