"use client";
import { useBlocks } from "@/lib/data";
import { chain } from "@/lib/network";

/** The real chain, right now: which block has run, and which one is permanent. */
export function LiveChain() {
  const { data, isError } = useBlocks();
  const number = (n?: bigint) => (n === undefined ? "…" : n.toLocaleString("en-US"));
  if (isError && !data) return <p className="live">{chain.name} is not answering right now.</p>;
  return <p className="live"><span>Latest block <b className="num">{number(data?.latest)}</b></span><span>Final block <b className="num">{number(data?.final)}</b></span></p>;
}
