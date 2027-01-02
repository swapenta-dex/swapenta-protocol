"use client";
import { listedPools } from "@repo/lib/created-tokens.mjs";
import { useBlocks, usePools, type Pool } from "@/lib/data";
import { isCreated } from "@/lib/network";

/** Only what the network itself answers. Nothing is shown in place of a figure that could not be read. */
export function Figures() {
  const blocks = useBlocks(), pools = usePools();
  const block = (n?: bigint) => (n === undefined || blocks.isError ? "…" : n.toLocaleString("en-US"));
  const open = pools.data && !pools.isError ? (listedPools(pools.data, isCreated) as Pool[]).filter((p) => p.supply > 0n).length : undefined;
  return (
    <dl className="home-figures">
      <div><dt>Latest block</dt><dd>{block(blocks.data?.latest)}</dd></div>
      <div><dt>Final block</dt><dd>{block(blocks.data?.final)}</dd></div>
      <div><dt>Open pools</dt><dd>{open ?? "…"}</dd></div>
      <div><dt>Fee per trade</dt><dd>0.30%</dd></div>
    </dl>
  );
}
