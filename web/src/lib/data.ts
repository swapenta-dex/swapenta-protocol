"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { erc20Abi, zeroAddress, type Address } from "viem";
import { useConnection, usePublicClient } from "wagmi";
import { fits } from "@repo/lib/markets.mjs";
import { factoryAbi, kitAbi, pairAbi } from "@/generated/abis";
import { useImported } from "./created";
import { chain, contracts, idOf, kit, partners, tokens, type Token } from "./network";

export type Pool = {
  address: Address; token0: Address; token1: Address; reserve0: bigint; reserve1: bigint; supply: bigint; shares: bigint;
  /** Treasury fees waiting in the pool, in token order. */
  owed0: bigint; owed1: bigint;
};

const pairs = tokens.flatMap((a, i) => tokens.slice(i + 1).filter((b) => fits(a, b)).map((b) => [a, b] as const));
const known = new Map<string, Address>(); // pair addresses never change once created

/** True when there is nothing to show because nobody answered: after the first failure, or after ten silent seconds. */
export function useUnreachable({ data, isError, failureCount }: { data: unknown; isError: boolean; failureCount: number }) {
  const [slow, setSlow] = useState(false);
  const empty = data === undefined;
  useEffect(() => {
    if (!empty) return setSlow(false);
    const timer = setTimeout(() => setSlow(true), 10_000);
    return () => clearTimeout(timer);
  }, [empty]);
  return empty && (isError || failureCount > 0 || slow);
}

/**
 * Pools that lib/markets.mjs allows: new tokens with QMS, old ones with tUSD, and imported ones with either. Anyone
 * can create a pool, so others are never shown.
 */
export function usePools() {
  const client = usePublicClient();
  const { address: user } = useConnection();
  const imported = useImported();
  const wanted = [...pairs, ...imported.flatMap((t) => partners.map((p) => [t, p] as const))];
  const id = (a: Token, b: Token) => a.address + b.address;
  return useQuery({
    queryKey: ["pools", chain.id, user, imported.map((t) => t.address).join()],
    placeholderData: (previous, query) => (query?.queryKey[2] === user ? previous : undefined), // never another account's shares
    refetchInterval: 8_000,
    queryFn: async (): Promise<Pool[]> => {
      const missing = wanted.filter(([a, b]) => !known.has(id(a, b)));
      const found = await client!.multicall({
        allowFailure: false,
        contracts: missing.map(([a, b]) => ({ address: contracts.SwapentaFactory, abi: factoryAbi, functionName: "getPair", args: [a.address, b.address] }) as const),
      });
      found.forEach((pair, i) => pair !== zeroAddress && known.set(id(missing[i][0], missing[i][1]), pair));

      const live = wanted.flatMap(([a, b]) => {
        const address = known.get(id(a, b));
        if (!address) return [];
        const [token0, token1] = a.address.toLowerCase() < b.address.toLowerCase() ? [a, b] : [b, a];
        return [{ address, token0: token0.address, token1: token1.address }];
      });
      const state = await client!.multicall({
        allowFailure: false,
        contracts: live.flatMap(({ address }) => [
          { address, abi: pairAbi, functionName: "getReserves" } as const,
          { address, abi: pairAbi, functionName: "totalSupply" } as const,
          { address, abi: pairAbi, functionName: "balanceOf", args: [user ?? zeroAddress] } as const,
          { address, abi: pairAbi, functionName: "protocolFee0" } as const,
          { address, abi: pairAbi, functionName: "protocolFee1" } as const,
        ]),
      });
      return live.map((pool, i) => {
        const [reserve0, reserve1] = state[i * 5] as readonly [bigint, bigint];
        return { ...pool, reserve0, reserve1, supply: state[i * 5 + 1] as bigint, shares: user ? (state[i * 5 + 2] as bigint) : 0n, owed0: state[i * 5 + 3] as bigint, owed1: state[i * 5 + 4] as bigint };
      });
    },
  });
}

/** Balances by `idOf` a token. */
export function useBalances() {
  const client = usePublicClient();
  const { address: user } = useConnection();
  const imported = useImported();
  return useQuery({
    queryKey: ["balances", chain.id, user, imported.map((t) => t.address).join()],
    placeholderData: (previous, query) => (query?.queryKey[2] === user ? previous : undefined), // never another account's
    enabled: Boolean(user),
    refetchInterval: 8_000,
    queryFn: async () => {
      const listed = [...tokens.filter((t) => !t.native), ...imported];
      const [nativeBalance, wrapped, rest] = await Promise.all([
        client!.getBalance({ address: user! }),
        client!.readContract({ address: contracts.WQMS, abi: erc20Abi, functionName: "balanceOf", args: [user!] }),
        client!.multicall({ contracts: listed.map((t) => ({ address: t.address, abi: erc20Abi, functionName: "balanceOf", args: [user!] }) as const) }),
      ]);
      const out: Record<string, bigint> = Object.fromEntries(listed.map((t, i) => [idOf(t), rest[i].status === "success" ? (rest[i].result as bigint) : 0n]));
      for (const t of tokens) if (t.native) out[t.symbol] = nativeBalance;
      out.WQMS = wrapped;
      return out;
    },
  });
}

export function useBlocks(every = 4_000) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["blocks", chain.id],
    refetchInterval: every,
    queryFn: async () => {
      const [latest, final] = await Promise.all([client!.getBlock(), client!.getBlock({ blockTag: "finalized" })]);
      return { latest: latest.number, final: final.number, timestamp: latest.timestamp };
    },
  });
}

/** Asked only while the RPC is failing: does the backup still answer? */
export function useBackup(enabled: boolean) {
  const client = usePublicClient();
  return useQuery({ queryKey: ["backup", chain.id], enabled, refetchInterval: 15_000, retry: false, queryFn: () => client!.getBlockNumber({ cacheTime: 0 }) });
}

export function useKit() {
  const client = usePublicClient();
  const { address: user } = useConnection();
  return useQuery({
    queryKey: ["kit", chain.id, user],
    enabled: Boolean(kit),
    refetchInterval: 15_000,
    queryFn: async () => {
      const code = await client!.getCode({ address: kit!.address });
      if (!code) return { deployed: false, seeded: false, nextClaimAt: 0n };
      const [seeded, nextClaimAt] = await client!.multicall({
        allowFailure: false,
        contracts: [
          { address: kit!.address, abi: kitAbi, functionName: "seeded" },
          { address: kit!.address, abi: kitAbi, functionName: "nextClaimAt", args: [user ?? zeroAddress] },
        ],
      });
      return { deployed: true, seeded, nextClaimAt };
    },
  });
}

export function useRefresh() {
  const queries = useQueryClient();
  return () => queries.invalidateQueries();
}

export const samePool = (pool: Pool, a: Token, b: Token) => {
  const [x, y] = [a.address.toLowerCase(), b.address.toLowerCase()];
  const [p, q] = [pool.token0.toLowerCase(), pool.token1.toLowerCase()];
  return (p === x && q === y) || (p === y && q === x);
};
/** Reserves in the order the caller names the tokens. */
export const reservesOf = (pool: Pool, a: Token): [bigint, bigint] =>
  pool.token0.toLowerCase() === a.address.toLowerCase() ? [pool.reserve0, pool.reserve1] : [pool.reserve1, pool.reserve0];
