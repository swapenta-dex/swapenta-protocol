import { test } from "node:test";
import assert from "node:assert/strict";
import { walletApps, walletIcon, walletName } from "../lib/wallets.mjs";

const page = "https://swapenta.com/liquidity?a=tUSDT&b=tUSD";

test("every wallet link opens this exact page over https", () => {
  for (const { name, link } of walletApps) {
    const url = new URL(link(page));
    assert.equal(url.protocol, "https:", name);
    let text = url.href;
    for (let i = 0; i < 3; i++) text = decodeURIComponent(text);
    assert.ok(text.includes("swapenta.com/liquidity?a=tUSDT&b=tUSD"), name);
  }
});

test("page options stay inside the page's address and never become options of the wallet's link", () => {
  const params = (name) => [...new URL(walletApps.find((w) => w.name === name).link(page)).searchParams.keys()];
  assert.deepEqual(params("Trust Wallet"), ["coin_id", "url"]);
  assert.deepEqual(params("OKX Wallet"), ["deeplink"]);
  assert.deepEqual(params("Coinbase Wallet"), ["cb_url"]);
});

test("only a wallet used on the live site is marked as tested", () =>
  assert.deepEqual(walletApps.filter((w) => w.tested).map((w) => w.name), ["MetaMask"]));

test("a wallet cannot use its name or picture to mislead or to call out", () => {
  assert.equal(walletName("  Rabby\u202e Wallet\n"), "Rabby Wallet");
  assert.equal(walletName("x".repeat(500)).length, 32);
  assert.equal(walletName(undefined), "Unnamed wallet");
  assert.equal(walletIcon("https://tracker.example.com/a.png"), null);
  assert.equal(walletIcon("javascript:alert(1)"), null);
  assert.equal(walletIcon("data:text/html,<script>"), null);
  assert.equal(walletIcon("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
});
