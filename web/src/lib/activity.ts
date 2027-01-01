"use client";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { pad, toFunctionSelector, type AbiFunction, type Address, type Hex } from "viem";
import { useConnection, usePublicClient } from "wagmi";
import { decodeLogs, pricesIn, summarize } from "@repo/lib/activity.mjs";
import { listedPools, withCreatedPrices } from "@repo/lib/created-tokens.mjs";
import { curveHistory, poolTrades } from "@repo/lib/curve-history.mjs";
import { marketOf } from "@repo/lib/markets.mjs";
import { curveAbi } from "@/generated/abis";
import { useBlocks, usePools, type Pool } from "./data";
import { amount } from "./format";
import { chain, contracts, curve, decimalsOf, explorerApi, isCreated, kit, tokenAt, tokenCreators, tokenPictures, unitOf, type Market } from "./network";
import { recent } from "./recent";
import { historyState } from "@repo/lib/txstate.mjs";

type RawLog = { address: Address; blockNumber: Hex; timeStamp: Hex; logIndex: Hex; transactionHash: Hex; data: Hex; topics: (Hex | null)[] };
type RawTx = { hash: Hex; to: string; blockNumber: string; timeStamp: string; isError: string; methodId: string };
export type PoolEvent = { type: "Mint" | "Burn" | "Swap" | "ProtocolFeeCollected"; pool: Pool; block: number; time: number; index: number; hash: Hex; tokenIn: string; amountIn: bigint };

export type CurvePoint = { side: "launch" | "buy" | "sell"; time: number; hash: Hex; qms: bigint; tokens: bigint; /** QMS for one token, right after it. */ price: number; /** Made after the token left its curve. */ inPool?: boolean };
export type CurveHistory = { points: CurvePoint[]; state: { goal: bigint; reserve: bigint; sold: bigint }; pool: Address | null };

/** The public RPC only searches 100 blocks at a time, so history comes from the network's explorer. */
async function ask<T>(params: Record<string, string>): Promise<T[]> {
  const response = await fetch(`${explorerApi}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Explorer answered ${response.status}`);
  const { result } = await response.json();
  return Array.isArray(result) ? result : []; // "nothing found" comes back as text
}

const PAGE = 1_000;
async function logsOf(address: Address, only: Record<string, string> = {}): Promise<RawLog[]> {
  const all: RawLog[] = [];
  for (let fromBlock = "0"; all.length < 50 * PAGE; ) {
    const page = await ask<RawLog>({ module: "logs", action: "getLogs", address, fromBlock, toBlock: "latest", ...only });
    all.push(...page);
    const next = page.length ? String(Number(page[page.length - 1].blockNumber)) : fromBlock;
    if (page.length < PAGE || next === fromBlock) break;
    fromBlock = next; // repeats one block; duplicates are dropped when decoding
  }
  return all;
}

export function usePoolEvents() {
  const pools = usePools();
  const addresses = pools.data?.map((p) => p.address).join();
  return useQuery({
    queryKey: ["events", chain.id, addresses],
    enabled: Boolean(pools.data),
    refetchInterval: 30_000,
    queryFn: async () => {
      const logs = await Promise.all(pools.data!.map((p) => logsOf(p.address)));
      return decodeLogs(logs.flat(), pools.data!) as PoolEvent[];
    },
  });
}

/** Pools keep the lower address as token0. */
export const isFirst = (token: Address) => token.toLowerCase() < contracts.WQMS.toLowerCase();

/** Every trade of one token, on its curve and then in the pool it moved to. Null data means the explorer has not seen its launch yet. */
export function useCurveHistory(token: Address) {
  return useQuery({
    queryKey: ["curve-history", chain.id, token],
    enabled: Boolean(curve),
    refetchInterval: 15_000,
    queryFn: async (): Promise<CurveHistory | null> => {
      const history = curveHistory(await logsOf(curve!, { topic1: pad(token) }), token) as CurveHistory | null;
      if (!history?.pool) return history;
      const later = poolTrades(await logsOf(history.pool), token, isFirst(token)) as CurvePoint[];
      return { ...history, points: [...history.points, ...later] };
    },
  });
}

/** Pools of one market. Prices, totals and statistics never look at the other one. */
export const poolsIn = (market: Market, pools: Pool[]) => pools.filter((p) => marketOf(tokenAt(p.token0)!, tokenAt(p.token1)!) === market);

/** A pool with less than one USDC or tUSD on that side sets no price. */
const LEAST = 1;

/** What each token costs in this market's own pools, in its unit. QMS has a separate price in each market. */
export function usePrices(market: Market): Record<string, number> {
  const { data } = usePools();
  return useMemo(() => {
    const unit = unitOf[market];
    if (!unit || !data) return {};
    const own = poolsIn(market, data);
    return withCreatedPrices(pricesIn(unit.address, listedPools(own, isCreated), decimalsOf, LEAST), own, isCreated, decimalsOf);
  }, [data, market]);
}

const curveTitles: Record<string, string> = Object.fromEntries(([["create", "Created a test token"], ["buy", "Bought on a curve"], ["sell", "Sold on a curve"], ["collectFees", "Sent curve fees to the treasury"]] as const)
  .map(([name, title]) => [toFunctionSelector(curveAbi.find((x) => x.type === "function" && x.name === name) as AbiFunction), title]));

export type HistoryItem = { hash: Hex; title: string; time: number; state: "waiting" | "failed" | "executed" | "final" };

const say = (parts: { token: string; amount: bigint }[], join: string) =>
  parts.map(({ token, amount: value }) => `${amount(value, tokenAt(token)?.decimals ?? 18)} ${tokenAt(token)?.symbol ?? "?"}`).join(join);

export function useHistory() {
  const { address: user } = useConnection();
  const client = usePublicClient();
  const events = usePoolEvents();
  const blocks = useBlocks();
  const query = useQuery({
    queryKey: ["history", chain.id, user, events.dataUpdatedAt],
    enabled: Boolean(user && events.data),
    placeholderData: (previous) => previous,
    queryFn: async () => {
      const txs = await ask<RawTx>({ module: "account", action: "txlist", address: user!, sort: "desc", page: "1", offset: "200" });
      const router = contracts.SwapentaRouter.toLowerCase();
      const items = txs.flatMap((tx) => {
        const to = tx.to?.toLowerCase();
        const base = { hash: tx.hash, time: Number(tx.timeStamp), block: Number(tx.blockNumber), failed: tx.isError === "1" };
        if (to === router) {
          const found = summarize(events.data!.filter((e) => e.hash === tx.hash)) as { kind: string; parts: { token: string; amount: bigint }[] } | null;
          if (!found) return base.failed ? [{ ...base, title: "Trade or liquidity change" }] : [];
          const title = found.kind === "swap" ? `Swapped ${say(found.parts, " for ")}` : `${found.kind === "add" ? "Added" : "Removed"} ${say(found.parts, " and ")}`;
          return [{ ...base, title }];
        }
        if (kit && to === kit.address.toLowerCase()) return [{ ...base, title: tx.methodId === "0x4e71d92d" ? "Got test tokens" : "Opened the first pools" }];
        if (curve && to === curve.toLowerCase()) return [{ ...base, title: curveTitles[tx.methodId] ?? "Used a curve" }];
        if (tokenCreators.some((c) => c.toLowerCase() === to)) return [{ ...base, title: "Created a test token" }];
        if (tokenPictures && to === tokenPictures.toLowerCase()) return [{ ...base, title: "Changed a token picture" }];
        return [];
      });
      const known = new Set(txs.map((t) => t.hash));
      const local = await Promise.all(
        recent(user).filter((r) => !known.has(r.hash)).map(async (r) => {
          const receipt = await client!.getTransactionReceipt({ hash: r.hash }).catch(() => null);
          return { hash: r.hash, title: r.title, time: r.time, block: receipt ? Number(receipt.blockNumber) : Infinity, failed: receipt?.status === "reverted" };
        }),
      );
      return [...local, ...items].sort((a, b) => b.time - a.time);
    },
  });
  const final = Number(blocks.data?.final ?? 0);
  const items = query.data?.map(({ hash, title, time, block, failed }): HistoryItem => ({
    hash, title, time, state: historyState({ failed, block, final }),
  }));
  return { items, isError: query.isError || events.isError, isPending: !items };
}
