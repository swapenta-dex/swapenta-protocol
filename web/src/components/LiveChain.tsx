"use client";
import { useBackup, useBlocks, usePools, useUnreachable } from "@/lib/data";
import { backups, chain } from "@/lib/network";

/** The real chain, right now: which block has run, and which one is permanent. */
export function LiveChain() {
  const { data, isError } = useBlocks();
  const number = (n?: bigint) => (n === undefined ? "…" : n.toLocaleString("en-US"));
  if (isError) return null; // NetworkNotice explains it, and old block numbers would look current
  return <p className="live"><span>Latest block <b className="num">{number(data?.latest)}</b></span><span>Final block <b className="num">{number(data?.final)}</b></span></p>;
}

const STALLED = 300; // seconds without a new block. QMS Testnet makes one about every 10 seconds

/** Says "live" only while the network answers and is still making blocks. */
export function NetworkPill() {
  const blocks = useBlocks();
  const down = useUnreachable(blocks) || blocks.isError;
  const stalled = !!blocks.data && blocks.dataUpdatedAt / 1000 - Number(blocks.data.timestamp) > STALLED;
  const [state, text] = down ? ["down", "is not answering"] : !blocks.data ? ["wait", ""] : stalled ? ["down", "has no new blocks"] : ["live", "live"];
  return <p className="pill" data-state={state} role="status"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden><path d="M12 2.500 21.500 9.400 17.900 20.600H6.100L2.500 9.400Z" /></svg>{chain.name} {text}</p>;
}

/** Shown on every page while the network's own RPC does not answer. */
export function NetworkNotice() {
  const blocks = useBlocks(15_000);
  const down = useUnreachable(blocks) || blocks.isError;
  const backup = useBackup(down && backups.length > 0);
  if (!down) return null;
  const reading = backup.data !== undefined && !backup.isError;
  return (
    <p className="notice" role="status">
      {reading
        ? `${chain.name} is not answering. Balances and prices come from its explorer for now. Transactions may fail, and finality cannot be confirmed until it returns.`
        : `${chain.name}${backup.isError ? " and its backup are" : " is"} not answering. Check your connection. Figures already on the page may be out of date, and transactions cannot be sent. Your tokens are not affected.`}
    </p>
  );
}

/** In place of pools that could not be read, so an outage never looks like an empty account. */
export function PoolsWaiting({ pools }: { pools: ReturnType<typeof usePools> }) {
  if (!useUnreachable(pools)) return <p className="note" role="status">Loading pools</p>;
  return (
    <div className="unreachable" role="alert">
      <p><b>Pools could not be loaded.</b> The network did not answer. Your tokens and pool shares are not affected.</p>
      <button className="button" onClick={() => pools.refetch()}>Try again</button>
    </div>
  );
}
