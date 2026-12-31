import assert from "node:assert/strict";
import { test } from "node:test";
import { isPrivateFile, problemsIn } from "../scripts/scan-secrets.mjs";
import { unreviewed } from "../scripts/check-slither.mjs";
import { parseAmount, plainDigits, price } from "../web/src/lib/format.ts";

const hex = "ab".repeat(32); // assembled here so that this file does not trip the scan itself
test("the scan catches private values", () => {
  for (const line of [
    ["PRIVATE", "_KEY=0x", hex].join(""),
    ["deployer", "Key: '", hex, "'"].join(""),
    ["-----BEGIN EC PRIVATE", " KEY-----"].join(""),
    ["mnemonic", ": \"", Array(12).fill("abandon").join(" "), "\""].join(""),
    ["gh", "p_", "a1B2".repeat(9)].join(""),
    ["api", "Key = \"", "q9".repeat(10), "\""].join(""),
    ["https://user", ":pass", "@rpc.example.com"].join(""),
  ]) assert.equal(problemsIn(line).length > 0, true, line.slice(0, 20));
});
test("the scan leaves addresses, hashes and links alone", () => {
  for (const line of [`"transaction": "0x${hex}"`, '"deployer": "0xd8b41919BF354193AB6FFD39f5fFc327510d308A"', "https://testnet.qmsscan.io/api?module=logs"]) assert.deepEqual(problemsIn(line), []);
});
test("private working papers and key files are refused", () => {
  for (const name of [".env", "web/.env.local", "a/b.pem", "docs/full-technical-report.md", "contracts/test/Review.t.sol", "version-2-security-plan.md"]) assert.equal(isPrivateFile(name), true, name);
  for (const name of [".env.example", "SECURITY-REVIEW.md", "contracts/test/Router.t.sol"]) assert.equal(isPrivateFile(name), false, name);
});
test("a new or repeated Slither result is not accepted", () => {
  const result = (impact, check) => ({ impact, check, elements: [{ type: "function", name: "swap", type_specific_fields: { parent: { type: "contract", name: "Pair" } } }] });
  const reviewed = [{ check: "known", where: "Pair.swap", times: 1 }];
  assert.deepEqual(unreviewed([result("High", "known"), result("Low", "other")], reviewed), []);
  assert.equal(unreviewed([result("High", "known"), result("High", "known")], reviewed).length, 1);
  assert.equal(unreviewed([result("Medium", "new")], reviewed).length, 1);
});
test("amounts typed with Arabic or Persian digits are read correctly", () => {
  for (const [typed, plain] of [["100", "100"], ["١٠٠", "100"], ["۱۰۰", "100"], ["١٠٠٫٥", "100.5"], ["0,5", "0.5"], ["1,000", "1000"], ["1,234,567.5", "1234567.5"], ["1,5", "1.5"], ["0,500", "0.500"]]) assert.equal(plainDigits(typed), plain);
  assert.equal(parseAmount(plainDigits("١٠٠٫٥"), 6), 100_500_000n);
  assert.equal(parseAmount("0.1234567", 6), null);
});

test("a price is not rounded to a whole number", () => {
  for (const [value, shown] of [[1.003338, "1.0033"], [353.5463, "353.55"], [51156.42, "51,156"], [1647.61, "1,647.6"], [1234567.8, "1,234,568"], [0.000123456, "0.00012346"], [1, "1"]]) assert.equal(price(value), shown);
});
