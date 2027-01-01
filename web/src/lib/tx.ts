"use client";
import { useCallback, useRef, useState } from "react";
import { encodeFunctionData, erc20Abi, numberToHex, type Abi, type Address, type Hex, type TransactionReceipt } from "viem";
import { getConnection, getConnectorClient, getPublicClient, switchChain } from "wagmi/actions";
import { finality, blocksToFinal } from "@repo/lib/finality.mjs";
import { REJECTED, receiptRejected, isStale, needsSwitch } from "@repo/lib/txstate.mjs";
import { config } from "./wagmi";
import { chain } from "./network";
import { explain, isOutage } from "./errors";
import { useRefresh } from "./data";
import { remember } from "./recent";
import { settings } from "./settings";

/** The five sides of the pentagon, in order. */
export const stages = ["Quoted", "Approved", "Signed", "Executed", "Final"] as const;

export type TxState = {
  title: string;
  /** How many of the five stages are complete. */
  done: number;
  message: string;
  hash?: Hex;
  error?: string;
  busy: boolean;
  /** Block the transaction was included in, once known. From the receipt. */
  inclusion?: number;
  /** Network's latest block height, refreshed while waiting for finality. */
  latest?: number;
  /** Network's last finalized block height (the `finalized` tag). */
  final?: number;
  /** Blocks from the inclusion height down to the finalized height; 0 means finalized. */
  blocksLeft?: number;
  /** Unix seconds when each stage was first reached, by stage index (1..5). */
  at?: Record<number, number>;
};
type Approval = { token: Address; symbol: string; spender: Address; amount: bigint };
type Call = { to: Address; abi: Abi | readonly unknown[]; functionName: string; args: readonly unknown[]; value?: bigint; /** For calls that can cost more by the time they run. */ leastGas?: bigint };
type Request = { title: string; /** Runs once the transaction has succeeded, before it is final. */ onExecuted?: (receipt: TransactionReceipt) => void; approvals?: Approval[]; call: Call | ((deadline: bigint) => Call) | { to: Address; data: Hex } };

async function deadline(): Promise<bigint> {
  const block = await getPublicClient(config)!.getBlock(); // chain time, since a phone's clock can be wrong
  return block.timestamp + BigInt(settings.deadline() * 60);
}

async function send({ leastGas = 0n, ...tx }: { to: Address; data: Hex; value?: bigint; leastGas?: bigint }): Promise<Hex> {
  const reader = getPublicClient(config)!;
  const wallet = await getConnectorClient(config, { chainId: chain.id });
  const from = wallet.account.address;
  const estimate = await reader.estimateGas({ account: from, ...tx });
  const params = [{ from, to: tx.to, data: tx.data, value: numberToHex(tx.value ?? 0n), gas: numberToHex(estimate * 120n > leastGas * 100n ? (estimate * 120n) / 100n : leastGas) }];
  const request = () => wallet.request({ method: "eth_sendTransaction", params } as never) as Promise<Hex>;
  try {
    return await request();
  } catch (error) {
    // MetaMask grants accounts per network. A network added after connecting can have none, so ask for both together.
    if (!/must provide an Ethereum address/i.test(String((error as Error)?.message))) throw error;
    await wallet.request({
      method: "wallet_requestPermissions",
      params: [{ eth_accounts: {}, "endowment:permitted-chains": { caveats: [{ type: "restrictNetworkSwitching", value: [numberToHex(chain.id)] }] } }],
    } as never);
    return request();
  }
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Waits for the result. The transaction is already out, so an outage must not end the wait. */
async function confirm(hash: Hex) {
  const until = Date.now() + 10 * 60_000;
  let receipt: TransactionReceipt | undefined;
  while (!receipt) {
    try {
      receipt = await getPublicClient(config)!.waitForTransactionReceipt({ hash, timeout: Math.max(1_000, until - Date.now()) });
    } catch (error) {
      if (!isOutage(error) || Date.now() >= until) throw error;
      await pause(3_000);
    }
  }
  if (receiptRejected(receipt)) throw new Error(REJECTED);
  return receipt;
}

export function useTx() {
  const [state, setState] = useState<TxState | null>(null);
  const run = useRef(0);
  const refresh = useRefresh();

  const execute = useCallback(
    async ({ title, approvals = [], call, onExecuted }: Request): Promise<boolean> => {
      const id = ++run.current;
      const show = (next: Partial<TxState>) =>
        !isStale(id, run.current) &&
        setState((s) => {
          const at = next.done !== undefined && next.done !== s!.done ? { ...s!.at, [next.done]: Math.floor(Date.now() / 1000) } : s!.at;
          return { ...s!, ...next, at };
        });
      const now = () => Math.floor(Date.now() / 1000);
      setState({ title, done: 1, message: "Checking", busy: true, at: { 1: now() } });
      let hash: Hex | undefined;
      try {
        const reader = getPublicClient(config)!;
        if (needsSwitch(getConnection(config).chainId, chain.id)) await switchChain(config, { chainId: chain.id });
        const { account } = await getConnectorClient(config, { chainId: chain.id });

        for (const { token, symbol, spender, amount } of approvals) {
          const allowance = await reader.readContract({ address: token, abi: erc20Abi, functionName: "allowance", args: [account.address, spender] });
          if (allowance >= amount) continue;
          show({ message: `Allow ${symbol} in your wallet. This covers only the amount you entered.` });
          const approval = await send({ to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, amount] }) });
          show({ message: `Waiting for the ${symbol} approval` });
          await confirm(approval);
        }
        show({ done: 2, message: "Confirm in your wallet" });

        let tx: { to: Address; data: Hex; value?: bigint; leastGas?: bigint };
        if ("data" in call) tx = call;
        else {
          const made = typeof call === "function" ? call(await deadline()) : call; // read last, so time spent on approvals does not use it up
          // A dry run first, so a transaction that would fail is explained here and never reaches the wallet.
          await reader.simulateContract({ account: account.address, address: made.to, ...made } as never);
          tx = { to: made.to, value: made.value, leastGas: made.leastGas, data: encodeFunctionData(made as never) };
        }
        hash = await send(tx);
        remember({ hash, title, user: account.address });
        show({ done: 3, hash, message: "Waiting for the next block" });

        let receipt = await confirm(hash);
        show({ done: 4, message: "Executed. Waiting for the network to make it permanent.", busy: false, inclusion: Number(receipt.blockNumber) });
        onExecuted?.(receipt);
        refresh();
        for (let i = 0; i < 600 && !isStale(id, run.current); i++) {
          // Both answers come only from the network's own RPC. The backup is never asked for blocks.
          const [tip, last] = await Promise.all([
            reader.getBlockNumber().catch(() => null),
            reader.getBlock({ blockTag: "finalized" }).catch(() => null),
          ]);
          const block = last && last.number >= receipt.blockNumber ? await reader.getBlock({ blockNumber: receipt.blockNumber }).catch(() => null) : null;
          const left = blocksToFinal(receipt.blockNumber, last?.number ?? null);
          // Display is best-effort and sticky: only overwrite a figure when this round actually read it,
          // so a failed round (an outage) keeps the last good values instead of flashing to zero or blank.
          // `latest` may be served by a backup RPC, so ignore a tip below our own inclusion block (a wrong chain).
          const fresh: Partial<TxState> = {};
          if (tip !== null && tip >= receipt.blockNumber) fresh.latest = Number(tip);
          if (last) {
            fresh.final = Number(last.number);
            if (left !== null) fresh.blocksLeft = Number(left);
          }
          show(fresh);
          const state = finality(receipt, last?.number, block);
          if (state === "final") {
            show({ done: 5, message: "Final. This can no longer be reversed.", blocksLeft: 0 });
            break;
          }
          if (state === "moved") {
            show({ done: 3, message: "The network replaced the block. Waiting for your transaction to run again." });
            receipt = await confirm(hash);
            show({ done: 4, message: "Executed. Waiting for the network to make it permanent." });
          }
          await pause(3_000);
        }
        return true;
      } catch (error) {
        const timedOut = (error as Error)?.name === "WaitForTransactionReceiptTimeoutError" || (hash && isOutage(error));
        show({ busy: false, error: timedOut ? "Still waiting for the network. Check the explorer before you try again." : explain(error) });
        refresh(); // the figures on screen may be the reason it failed
        return false;
      }
    },
    [refresh],
  );
  const reset = useCallback(() => {
    run.current++;
    setState(null);
  }, []);
  return { state, execute, reset };
}
