// Ways to open this site inside a wallet app on a phone. Formats come from each wallet's own documentation,
// listed in docs/wallets.md. "tested" is set only after the wallet was used on the live site.
const enc = encodeURIComponent;

export const walletApps = [
  { name: "MetaMask", tested: true, link: (url) => `https://link.metamask.io/dapp/${url.replace(/^https?:\/\//, "")}` },
  { name: "Trust Wallet", tested: false, link: (url) => `https://link.trustwallet.com/open_url?coin_id=60&url=${enc(url)}` },
  { name: "OKX Wallet", tested: false, link: (url) => `https://web3.okx.com/download?deeplink=${enc(`okx://wallet/dapp/url?dappUrl=${enc(url)}`)}` },
  { name: "Coinbase Wallet", tested: false, link: (url) => `https://go.cb-w.com/dapp?cb_url=${enc(url)}` },
];

/** A wallet names itself, so its text and picture are untrusted: short plain text, and only a picture held in the announcement. */
export const walletName = (name) => String(name ?? "").replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, 32) || "Unnamed wallet";
export const walletIcon = (icon) => (/^data:image\/(png|jpeg|webp|svg\+xml|gif)[;,]/i.test(String(icon ?? "").trim()) ? String(icon).trim() : null);
