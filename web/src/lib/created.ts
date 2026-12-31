"use client";
import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { erc20Abi, zeroAddress, type Address } from "viem";
import { useConnection, usePublicClient } from "wagmi";
import { readSaved } from "@repo/lib/created-tokens.mjs";
import { creatorAbi, factoryAbi } from "@/generated/abis";
import { chain, contracts, partners, register, tokenCreator, tokens, type Token } from "./network";

/** Symbols that a created token may not use. */
export const listedSymbols = [...tokens.map((t) => t.symbol), "WQMS"];

const KEY = `swapenta:tokens:${chain.id}:${tokenCreator?.toLowerCase()}`; // tokens from another creator contract are never mixed in
const none: Token[] = [];
const listeners = new Set<() => void>();
let current: { text: string | null; list: Token[] } = { text: null, list: none };

function read(): Token[] {
  if (!tokenCreator) return none;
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

export type CreatedInfo = {
  token: Token; creator: Address; supply: bigint;
  /** What the creator still holds, in the wallet. */
  held: bigint;
  pools: { partner: Token; address: Address; supply: bigint; creatorShares: bigint }[];
};
export type Lookup = { found: "nothing" | "outside" } | ({ found: "created" } & CreatedInfo);

/** Everything the app says about a created token, read from the chain. Only our creator contract can vouch for it. */
export function useCreatedInfo(address: Address | null) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["created", chain.id, address?.toLowerCase()],
    enabled: Boolean(address && tokenCreator),
    refetchInterval: 15_000,
    queryFn: async (): Promise<Lookup> => {
      const token = address!;
      const creator = await client!.readContract({ address: tokenCreator!, abi: creatorAbi, functionName: "creatorOf", args: [token] });
      if (creator === zeroAddress) return { found: (await client!.getCode({ address: token })) ? "outside" : "nothing" };
      const read = { address: token, abi: erc20Abi } as const;
      const [[name, symbol, decimals, supply, held], found] = await Promise.all([
        client!.multicall({
          allowFailure: false,
          contracts: [{ ...read, functionName: "name" }, { ...read, functionName: "symbol" }, { ...read, functionName: "decimals" }, { ...read, functionName: "totalSupply" }, { ...read, functionName: "balanceOf", args: [creator] }],
        }),
        client!.multicall({ allowFailure: false, contracts: partners.map((p) => ({ address: contracts.SwapentaFactory, abi: factoryAbi, functionName: "getPair", args: [token, p.address] }) as const) }),
      ]);
      const open = found.flatMap((pair, i) => (pair === zeroAddress ? [] : [{ partner: partners[i], address: pair }]));
      const shares = await client!.multicall({
        allowFailure: false,
        contracts: open.flatMap((p) => [{ address: p.address, abi: erc20Abi, functionName: "totalSupply" } as const, { address: p.address, abi: erc20Abi, functionName: "balanceOf", args: [creator] } as const]),
      });
      return {
        found: "created", creator, supply, held,
        token: { address: token, name, symbol, decimals, created: true },
        pools: open.map((p, i) => ({ ...p, supply: shares[i * 2] as bigint, creatorShares: shares[i * 2 + 1] as bigint })).filter((p) => p.supply > 0n),
      };
    },
  });
}

/** The latest tokens the connected wallet created, newest first. They stay on chain, so nothing is lost if a page closes. */
export function useMyTokens() {
  const client = usePublicClient();
  const { address: user } = useConnection();
  return useQuery({
    queryKey: ["my-tokens", chain.id, user],
    enabled: Boolean(user && tokenCreator),
    refetchInterval: 15_000,
    queryFn: async () => {
      const count = Number(await client!.readContract({ address: tokenCreator!, abi: creatorAbi, functionName: "tokenCount", args: [user!] }));
      const newest = Array.from({ length: Math.min(count, 20) }, (_, i) => BigInt(count - 1 - i));
      const found = await client!.multicall({ allowFailure: false, contracts: newest.map((i) => ({ address: tokenCreator!, abi: creatorAbi, functionName: "tokenAt", args: [user!, i] }) as const) });
      const words = await client!.multicall({ allowFailure: false, contracts: found.flatMap((address) => [{ address, abi: erc20Abi, functionName: "name" } as const, { address, abi: erc20Abi, functionName: "symbol" } as const]) });
      return { count, tokens: found.map((address, i): Token => ({ address, name: words[i * 2], symbol: words[i * 2 + 1], decimals: 18, created: true })) };
    },
  });
}
