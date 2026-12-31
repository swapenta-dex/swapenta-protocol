"use client";
import Link from "next/link";
import { parseAbi } from "viem";
import { valueOf } from "@repo/lib/activity.mjs";
import { useBalances, usePools, type Pool } from "@/lib/data";
import { poolsIn, useHistory, usePrices } from "@/lib/activity";
import { amount, percent, shortAddress, units } from "@/lib/format";
import { contracts, decimalsOf, explorer, idOf, isCreated, native, tokenAt, tokens, unitOf, type Market, type Token } from "@/lib/network";
import { useImported } from "@/lib/created";
import { useTx } from "@/lib/tx";
import { PoolsWaiting } from "./LiveChain";
import { TxPanel } from "./TxPanel";
import { Coin } from "./TokenField";
import { useConnected, WalletButton } from "./Wallet";

const states = { waiting: "Waiting", failed: "Failed, nothing moved", executed: "Executed", final: "Final" };

export function Portfolio() {
  const { connected } = useConnected();
  if (!connected) return <div className="card"><h1>Portfolio</h1><p>Connect your wallet to see your balances, pool shares and past trades.</p><WalletButton wide /></div>;
  return <div className="stack roomy"><Holdings /><History /></div>;
}

type Part = { pool: Pool; a: bigint; b: bigint; made: boolean; value: number };

/** One market's holdings, counted in its own token. QMS in the wallet is counted once, with the new tokens. */
function useMarket(market: Market) {
  const balances = useBalances();
  const pools = usePools();
  const prices = usePrices(market);
  const unit = unitOf[market];
  const value = (raw: bigint, token: string) => valueOf(raw, token, prices, decimalsOf) as number;
  const own = tokens.filter((t) => (t.native ? market === "new" : t.market === market));
  const inWallet = balances.data ? own.reduce((sum, t) => sum + value(balances.data[idOf(t)] ?? 0n, t.address), 0) : 0;
  const parts: Part[] = poolsIn(market, pools.data?.filter((p) => p.shares > 0n) ?? []).map((p) => {
    const [a, b] = [(p.shares * p.reserve0) / p.supply, (p.shares * p.reserve1) / p.supply];
    // Whoever creates a token also sets its first price, so its pools are listed but never counted.
    const made = isCreated(p.token0) || isCreated(p.token1);
    return { pool: p, a, b, made, value: made ? 0 : value(a, p.token0) + value(b, p.token1) };
  });
  // Without a pool there is no price, and a total of 0 would be wrong.
  const priced = Boolean(unit && balances.data && pools.data && prices[native.address.toLowerCase()] !== undefined);
  return { unit, own, parts, total: priced ? inWallet + parts.reduce((sum, p) => sum + p.value, 0) : null };
}

function Holdings() {
  const balances = useBalances();
  const pools = usePools();
  const imported = useImported();
  const [fresh, old] = [useMarket("new"), useMarket("old")];
  const count = (t: Token) => <span className="num">{balances.data ? amount(balances.data[idOf(t)] ?? 0n, t.decimals) : ""}</span>;
  const line = (t: Token) => <li key={t.address} data-old={t.retired}><Coin token={t} /><span><b>{t.symbol}</b> {t.name}{t.retired && ", old"}</span>{count(t)}<span /></li>;
  return (
    <>
      <section>
        <h1>Portfolio</h1>
        {fresh.total !== null && fresh.unit && (
          <p className="headline"><b className="num">{units(fresh.total)} {fresh.unit.symbol}</b><span>QMS and the new test tokens, at prices in our own pools. Test tokens have no real value.{imported.length > 0 && " Tokens created by users are not counted."}</span></p>
        )}
        {fresh.total === null && pools.data && balances.data && <p className="note">No total yet, because the {fresh.unit?.symbol} pool that sets prices is empty or too small.</p>}
        <ul className="token-list">{fresh.own.map(line)}</ul>
        {imported.length > 0 && (
          <>
            <h2 className="gap">Tokens created by users</h2>
            <ul className="token-list">
              {imported.map((t) => (
                <li key={t.address}><Coin token={t} /><span><b>{t.symbol}</b> {t.name}<small>{shortAddress(t.address)}</small></span>{count(t)}<Link href={`/import?token=${t.address}`}>Details</Link></li>
              ))}
            </ul>
          </>
        )}
        {balances.data && <Unwrap value={balances.data.WQMS} />}
      </section>
      <section>
        <h2>Pool shares</h2>
        {!pools.data ? <PoolsWaiting pools={pools} /> : !fresh.parts.length ? <p className="note">None in the new pools yet. <Link href="/pools">See the pools</Link></p> : <Shares parts={fresh.parts} unit={fresh.unit} />}
      </section>
      <section>
        <h2 className="part">tUSD and old tokens</h2>
        {old.total !== null && old.unit && <p className="headline small"><b className="num">{units(old.total)} {old.unit.symbol}</b><span>Counted apart, in {old.unit.symbol}, from the old pools only. It cannot be compared with the total above.</span></p>}
        <ul className="token-list">{old.own.map(line)}</ul>
        {pools.data && old.parts.length > 0 && <><h3 className="group">Pool shares</h3><Shares parts={old.parts} unit={old.unit} remove /></>}
      </section>
    </>
  );
}

function Shares({ parts, unit, remove }: { parts: Part[]; unit?: Token; remove?: boolean }) {
  return (
    <ul className="rows">
      {parts.map(({ pool, a, b, value, made }) => {
        const [x, y] = [tokenAt(pool.token0)!, tokenAt(pool.token1)!];
        return (
          <li key={pool.address}>
            <span><b>{x.symbol} and {y.symbol}</b><small>{amount(a, x.decimals)} {x.symbol}, {amount(b, y.decimals)} {y.symbol}</small>{remove && <Link href={`/liquidity?a=${idOf(x)}&b=${idOf(y)}&remove`}>Remove</Link>}</span>
            <span className="end">{made ? <small>Not counted</small> : unit && <b className="num">{units(value)} {unit.symbol}</b>}<small>{percent(Number((pool.shares * 1_000_000n) / pool.supply) / 100)} of pool</small></span>
          </li>
        );
      })}
    </ul>
  );
}

/** Treasury fees arrive wrapped, so whoever holds some can turn it back into the native coin. */
function Unwrap({ value }: { value: bigint }) {
  const tx = useTx();
  if (value === 0n && !tx.state) return null; // stay until the result has been read
  const text = amount(value, native.decimals);
  return (
    <div className="stack">
      {value > 0n && <p className="unwrap"><span>You also hold {text} WQMS, the wrapped form of {native.symbol}.</span>
        <button className="button" disabled={tx.state?.busy} onClick={() => tx.execute({
          title: `Unwrap ${text} WQMS`,
          call: { to: contracts.WQMS, abi: parseAbi(["function withdraw(uint256 amount)"]), functionName: "withdraw", args: [value] },
        })}>Unwrap</button></p>}
      {tx.state && <TxPanel state={tx.state} onClose={tx.reset} />}
    </div>
  );
}

function History() {
  const { items, isError, isPending } = useHistory();
  return (
    <section>
      <h2>Transaction history</h2>
      {isError ? <p className="note">The explorer did not answer, so past transactions cannot be shown. Your tokens are not affected.</p>
        : isPending ? <p className="note">Loading history</p>
        : !items!.length ? <p className="note">Nothing here yet. <Link href="/swap">Make your first swap</Link></p> : (
          <ul className="rows">
            {items!.map((item) => (
              <li key={item.hash}>
                <span><b>{item.title}</b><small>{new Date(item.time * 1000).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</small></span>
                <span className="end"><small data-state={item.state}>{states[item.state]}</small><a href={explorer("tx", item.hash)} target="_blank" rel="noreferrer">Details</a></span>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
