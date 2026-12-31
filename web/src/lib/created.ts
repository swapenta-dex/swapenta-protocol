"use client";
import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { erc20Abi, zeroAddress, type Address } from "viem";
import { useConnection, usePublicClient } from "wagmi";
import { readSaved } from "@repo/lib/created-tokens.mjs";
import { creatorAbi, curveAbi, factoryAbi } from "@/generated/abis";
import { chain, contracts, partners, register, curve, tokenCreators, tokens, type Token } from "./network";

/** Symbols that a created token may not use. */
export const listedSymbols = [...tokens.map((t) => t.symbol), "WQMS"];

// Named after the first contract, so tokens imported before version 2 are still found.
const KEY = `swapenta:tokens:${chain.id}:${contracts.SwapentaTokenCreator?.toLowerCase()}`;
const LOCKED = "0x000000000000000000000000000000000000dEaD";
const none: Token[] = [];
const listeners = new Set<() => void>();
let current: { text: string | null; list: Token[] } = { text: null, list: none };

function read(): Token[] {
  if (!tokenCreators.length) return none;
  let text: string | null = null;
  try {
    text = localStorage.getItem(KEY);
  } catch {}
  if (text !== current.text) {
    current = { text, list: readSaved(text, listedSymbols) as Token[] };
    current.list.forEach(register);
  }
  return current.list;
}
function write(list: Token[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.map(({ address, name, symbol }) => ({ address, name, symbol }))));
  } catch {
    return false;
  }
  listeners.forEach((l) => l());
  return true;
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener); // another tab
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const importedTokens = read;
export const useImported = () => useSyncExternalStore(subscribe, read, () => none);
/** Listed tokens first, then those imported on this device. */
export const useTokens = () => [...tokens, ...useImported()];
export const importToken = (token: Token) => write([...read().filter((t) => !same(t.address, token.address)), token]);
export const forgetToken = (address: string) => write(read().filter((t) => !same(t.address, address)));

export type CurveState = { goal: bigint; reserve: bigint; sold: bigint; moved: boolean };
export type CreatedInfo = {
  token: Token; creator: Address; supply: bigint;
  /** What the creator still holds, in the wallet. */
  held: bigint;
  /** Null for tokens of the first Token Creator, whose creators received the whole supply. */ curve: CurveState | null;
  pools: { partner: Token; address: Address; supply: bigint; creatorShares: bigint; /** Shares at an address that nobody has a key for. */ locked: bigint }[];
};
export type Lookup = { found: "nothing" | "outside" } | ({ found: "created" } & CreatedInfo);

/** Everything the app says about a created token, read from the chain. Only our creator contracts can vouch for it. */
export function useCreatedInfo(address: Address | null) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["created", chain.id, address?.toLowerCase()],
    enabled: Boolean(address && tokenCreators.length),
    refetchInterval: 8_000,
    queryFn: async (): Promise<Lookup> => {
      const token = address!;
      const answers = await client!.multicall({ allowFailure: false, contracts: tokenCreators.map((c) => ({ address: c, abi: creatorAbi, functionName: "creatorOf", args: [token] }) as const) });
      const creator = answers.find((a) => a !== zeroAddress) ?? zeroAddress;
      if (creator === zeroAddress) return { found: (await client!.getCode({ address: token })) ? "outside" : "nothing" };
      const read = { address: token, abi: erc20Abi } as const;
      const [[name, symbol, decimals, supply, held], found] = await Promise.all([
        client!.multicall({
          allowFailure: false,
          contracts: [{ ...read, functionName: "name" }, { ...read, functionName: "symbol" }, { ...read, functionName: "decimals" }, { ...read, functionName: "totalSupply" }, { ...read, functionName: "balanceOf", args: [creator] }],
        }),
        client!.multicall({ allowFailure: false, contracts: partners.map((p) => ({ address: contracts.SwapentaFactory, abi: factoryAbi, functionName: "getPair", args: [token, p.address] }) as const) }),
      ]);
      const state = curve && answers[0] !== zeroAddress ? await client!.readContract({ address: curve, abi: curveAbi, functionName: "curves", args: [token] }) : null;
      const open = found.flatMap((pair, i) => (pair === zeroAddress ? [] : [{ partner: partners[i], address: pair }]));
      const shares = await client!.multicall({
        allowFailure: false,
        contracts: open.flatMap((p) => [{ address: p.address, abi: erc20Abi, functionName: "totalSupply" } as const, { address: p.address, abi: erc20Abi, functionName: "balanceOf", args: [creator] } as const, { address: p.address, abi: erc20Abi, functionName: "balanceOf", args: [LOCKED] } as const]),
      });
      return {
        found: "created", creator, supply, held, curve: state && { moved: state[1], goal: state[2], reserve: state[3], sold: state[4] },
        token: { address: token, name, symbol, decimals, created: true },
        pools: open.map((p, i) => ({ ...p, supply: shares[i * 3] as bigint, creatorShares: shares[i * 3 + 1] as bigint, locked: shares[i * 3 + 2] as bigint })).filter((p) => p.supply > 0n),
      };
    },
  });
}

/** The tokens this person has on a curve: those imported on this device and those the wallet created. */
export function useCurveTokens() {
  const client = usePublicClient();
  const mine = useMyTokens();
  const all = [...(mine.data?.tokens ?? []), ...useImported()].filter((t, i, list) => list.findIndex((x) => same(x.address, t.address)) === i);
  return useQuery({
    queryKey: ["curve-tokens", chain.id, all.map((t) => t.address).join()],
    enabled: Boolean(curve && all.length),
    refetchInterval: 15_000,
    queryFn: async () => {
      const states = await client!.multicall({ allowFailure: false, contracts: all.map((t) => ({ address: curve!, abi: curveAbi, functionName: "curves", args: [t.address] }) as const) });
      return all.flatMap((token, i) => {
        const [creator, moved, goal, reserve, sold] = states[i];
        return creator === zeroAddress ? [] : [{ token, moved, goal, reserve, sold }];
      });
    },
  });
}

/** The latest tokens the connected wallet created, newest first. They stay on chain, so nothing is lost if a page closes. */
export function useMyTokens() {
  const client = usePublicClient();
  const { address: user } = useConnection();
  return useQuery({
    queryKey: ["my-tokens", chain.id, user],
    enabled: Boolean(user && tokenCreators.length),
    refetchInterval: 15_000,
    queryFn: async () => {
      const counts = (await client!.multicall({ allowFailure: false, contracts: tokenCreators.map((c) => ({ address: c, abi: creatorAbi, functionName: "tokenCount", args: [user!] }) as const) })).map(Number);
      const count = counts.reduce((a, b) => a + b, 0);
      // The current contract comes first, so its newest tokens do too.
      const newest = tokenCreators.flatMap((c, k) => Array.from({ length: Math.min(counts[k], 20) }, (_, i) => ({ c, i: BigInt(counts[k] - 1 - i) }))).slice(0, 20);
      const found = await client!.multicall({ allowFailure: false, contracts: newest.map(({ c, i }) => ({ address: c, abi: creatorAbi, functionName: "tokenAt", args: [user!, i] }) as const) });
      const words = await client!.multicall({ allowFailure: false, contracts: found.flatMap((address) => [{ address, abi: erc20Abi, functionName: "name" } as const, { address, abi: erc20Abi, functionName: "symbol" } as const]) });
      return { count, tokens: found.map((address, i): Token => ({ address, name: words[i * 2], symbol: words[i * 2 + 1], decimals: 18, created: true })) };
    },
  });
}
