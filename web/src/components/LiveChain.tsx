"use client";
import { useBlocks } from "@/lib/data";
import { backups, chain } from "@/lib/network";

/** The real chain, right now: which block has run, and which one is permanent. */
export function LiveChain() {
  const { data, isError } = useBlocks();
  const number = (n?: bigint) => (n === undefined ? "…" : n.toLocaleString("en-US"));
  if (isError) return null; // NetworkNotice explains it, and old block numbers would look current
  return <p className="live"><span>Latest block <b className="num">{number(data?.latest)}</b></span><span>Final block <b className="num">{number(data?.final)}</b></span></p>;
}

/** Shown on every page while the network's own RPC does not answer. */
export function NetworkNotice() {
  const { isError } = useBlocks(15_000);
  if (!isError) return null;
  return (
    <p className="notice" role="status">
      {chain.name} is not answering. {backups.length > 0 && "Balances and prices come from its explorer for now. "}Transactions may fail, and finality cannot be confirmed until it returns.
    </p>
  );
}
