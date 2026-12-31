// Finds a nonce that makes a created token's address end in 5555. The contract checks the result, so a mistake here can
// only make a transaction fail. The ending is decoration: it never says who made a token. No network access here.
import { concat, getAddress, hexToBytes, bytesToHex, keccak256 } from "viem";

export const ENDING = "5555";
export const hasEnding = (address) => address.toLowerCase().endsWith(ENDING);

/** The bytes that decide an address: 0xff, the contract, the creator, 12 bytes of nonce and the hash of the token's code. */
export function searchData({ contract, creator, initCodeHash }) {
  const data = hexToBytes(concat(["0xff", contract, creator, "0x000000000000000000000000", initCodeHash]));
  if (data.length !== 85) throw new Error("Wrong input for an address search");
  return data;
}

/** Tries up to `tries` nonces after the one in `data`, which it moves forward. Returns the first that fits, or null. */
export function search(data, tries) {
  for (let i = 0; i < tries; i++) {
    for (let at = 52; at >= 41; at--) { data[at]++; if (data[at] !== 0) break; } // add one, and carry
    const hash = keccak256(data, "bytes");
    if (hash[31] === 0x55 && hash[30] === 0x55) return { nonce: BigInt(bytesToHex(data.slice(41, 53))), address: getAddress(bytesToHex(hash.slice(12))) };
  }
  return null;
}

/** Starts at a random nonce, so the same details can make another token. `rest` lets the page breathe between steps. */
export async function findAddress(input, { random, rest, signal, step = 1_200 }) {
  const data = searchData(input);
  data.set(random(8), 41); // the last four bytes stay for counting
  for (;;) {
    if (signal?.aborted) throw signal.reason;
    const found = search(data, step);
    if (found) return found;
    await rest();
  }
}
