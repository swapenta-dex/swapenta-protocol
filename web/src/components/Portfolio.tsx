"use client";
import Link from "next/link";
import { parseAbi } from "viem";
import { valueOf } from "@repo/lib/activity.mjs";
import { useBalances, usePools } from "@/lib/data";
import { useHistory, usePrices } from "@/lib/activity";
import { amount, percent, shortAddress, units } from "@/lib/format";
import { contracts, decimalsOf, explorer, idOf, isCreated, native, tokenAt, tokens, unit } from "@/lib/network";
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

function Holdings() {
  const balances = useBalances();
  const pools = usePools();
  const prices = usePrices();
  const imported = useImported();
  const mine = pools.data?.filter((p) => p.shares > 0n) ?? [];
  const value = (raw: bigint, token: string) => valueOf(raw, token, prices, decimalsOf) as number;
  const inWallet = balances.data ? tokens.reduce((sum, t) => sum + value(balances.data[idOf(t)] ?? 0n, t.address), 0) : 0;
  const parts = mine.map((p) => {
    const [a, b] = [(p.shares * p.reserve0) / p.supply, (p.shares * p.reserve1) / p.supply];
    // Whoever creates a token also sets its first price, so its pools are listed but never counted.
    const made = isCreated(p.token0) || isCreated(p.token1);
    return { pool: p, a, b, made, value: made ? 0 : value(a, p.token0) + value(b, p.token1) };
  });
  const inPools = parts.reduce((sum, p) => sum + p.value, 0);

  return (
    <>
      <section>
        <h1>Portfolio</h1>
        {unit && balances.data && pools.data && (
          <p className="headline"><b className="num">{units(inWallet + inPools)} {unit.symbol}</b><span>At current pool prices. Test tokens have no real value.{imported.length > 0 && " Tokens created by users are not counted."}</span></p>
        )}
        <ul className="token-list">
          {tokens.map((t) => (
            <li key={t.symbol}><Coin token={t} /><span><b>{t.symbol}</b> {t.name}</span><span className="num">{balances.data ? amount(balances.data[idOf(t)] ?? 0n, t.decimals) : ""}</span><span /></li>
          ))}
        </ul>
        {imported.length > 0 && (
          <>
            <h2 className="gap">Tokens created by users</h2>
            <ul className="token-list">
              {imported.map((t) => (
                <li key={t.address}><Coin token={t} /><span><b>{t.symbol}</b> {t.name}<small>{shortAddress(t.address)}</small></span><span className="num">{balances.data ? amount(balances.data[idOf(t)] ?? 0n, t.decimals) : ""}</span><Link href={`/import?token=${t.address}`}>Details</Link></li>
              ))}
            </ul>
          </>
        )}
        {balances.data && <Unwrap value={balances.data.WQMS} />}
      </section>
      <section>
        <h2>Pool shares</h2>
        {!pools.data ? <PoolsWaiting pools={pools} /> : !parts.length ? <p className="note">You have not added liquidity yet. <Link href="/liquidity">Add some</Link></p> : (
          <ul className="rows">
            {parts.map(({ pool, a, b, value, made }) => {
              const [x, y] = [tokenAt(pool.token0)!, tokenAt(pool.token1)!];
              return (
                <li key={pool.address}>
                  <span><b>{x.symbol} and {y.symbol}</b><small>{amount(a, x.decimals)} {x.symbol}, {amount(b, y.decimals)} {y.symbol}</small></span>
                  <span className="end">{made ? <small>Not counted</small> : unit && <b className="num">{units(value)} {unit.symbol}</b>}<small>{percent(Number((pool.shares * 1_000_000n) / pool.supply) / 100)} of pool</small></span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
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
