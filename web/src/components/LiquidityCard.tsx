"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { formatUnits, parseEther, type Address } from "viem";
import { minusSlippage } from "@repo/lib/amm.mjs";
import { routerAbi } from "@/generated/abis";
import { reservesOf, samePool, useBalances, usePools, useUnreachable, type Pool } from "@/lib/data";
import { amount, parseAmount, percent, price } from "@/lib/format";
import { importedTokens, useCreatedInfo, useImported } from "@/lib/created";
import { contracts, idOf, native, partners, tokenAt, tokenBySymbol, tokens, type Token } from "@/lib/network";
import { fits, mayOpen, refusal, tradeMarket } from "@repo/lib/markets.mjs";
import { useSlippage } from "@/lib/settings";
import { useTx } from "@/lib/tx";
import { SlippageButton } from "./Slippage";
import { PoolsWaiting } from "./LiveChain";
import { CreatedNotice } from "./CreatedToken";
import { OutsideNotice } from "./OutsideNotice";
import { TokenField } from "./TokenField";
import { TxPanel } from "./TxPanel";
import { useConnected, WalletButton } from "./Wallet";

const GAS_RESERVE = parseEther("0.01");
const same = (x?: Token, y?: Token) => x?.address === y?.address;
/** The token to put beside this one when the other choice does not go with it. */
const partnerFor = (t: Token) => [native, ...partners].find((p) => !same(p, t) && fits(p, t))!;
/** A symbol for listed tokens, an address for created ones. */
const named = (text: string | null) => tokenBySymbol(text) ?? importedTokens().find((t) => idOf(t) === text?.toLowerCase());

export function LiquidityCard() {
  const params = useSearchParams();
  const [a, setA] = useState<Token | undefined>(() => named(params.get("a")) ?? tokens[0]);
  const [b, setB] = useState<Token | undefined>(() => named(params.get("b")) ?? tokenBySymbol("tUSD") ?? tokens[1]);
  const [mode, setMode] = useState<"add" | "remove">(params.get("remove") === null ? "add" : "remove");
  const pools = usePools();
  const unreachable = useUnreachable(pools);
  const pool = a && b && pools.data?.find((p) => samePool(p, a, b));
  const tx = useTx();
  useImported(); // names the tokens again once an import arrives
  const missing = [params.get("a"), params.get("b")].find((t) => t && /^0x[0-9a-f]{40}$/i.test(t) && !named(t));
  // Each token has few partners, so choosing one moves the other side when they do not go together.
  const choose = (set: (t: Token) => void, other: Token | undefined, setOther: (t: Token) => void) => (t: Token) => {
    set(t);
    if (other && !fits(t, other)) setOther(partnerFor(t));
  };
  return (
    <div className="stack">
      <section className="panel">
        <header><h1>Liquidity</h1><SlippageButton /></header>
        <div className="tabs" role="group" aria-label="Action">
          <button aria-pressed={mode === "add"} onClick={() => setMode("add")}>Add</button>
          <button aria-pressed={mode === "remove"} onClick={() => setMode("remove")}>Remove</button>
        </div>
        {missing && <p className="note">This link names a token you have not imported. <Link href={`/import?token=${missing}`}>Check it first</Link></p>}
        {mode === "add"
          ? <Add key={`${a?.address}${b?.address}`} a={a} b={b} setA={choose(setA, b, setB)} setB={choose(setB, a, setA)} pool={pool || undefined} loading={!pools.data || pools.isPlaceholderData} unreachable={unreachable} tx={tx} />
          : !pools.data ? <PoolsWaiting pools={pools} />
          : <Remove pools={pools.data.filter((p) => p.shares > 0n)} preferred={pool || undefined} tx={tx} />}
      </section>
      {tx.state && <TxPanel state={tx.state} onClose={tx.reset} />}
    </div>
  );
}

const shareAfter = (pool: Pool, added: bigint) => Number(((pool.shares + added) * 1_000_000n) / (pool.supply + added)) / 100;

type Tx = ReturnType<typeof useTx>;

function Add({ a, b, setA, setB, pool, loading, unreachable, tx }: { a?: Token; b?: Token; setA: (t: Token) => void; setB: (t: Token) => void; pool?: Pool; loading: boolean; unreachable: boolean; tx: Tx }) {
  const [text, setText] = useState({ side: "a" as "a" | "b", a: "", b: "" });
  const [slippage] = useSlippage();
  const balances = useBalances();
  const { connected, address } = useConnected();
  const market = a && b ? (((m) => (m === "both" ? undefined : (m ?? "new")))(tradeMarket(a, b)) as "new" | "old" | undefined) : undefined;
  const open = pool && pool.supply > 0n;
  const made = [a, b].find((t) => t?.created);
  const info = useCreatedInfo(made?.address ?? null);
  const curve = info.data?.found === "created" ? info.data.curve : null;
  const early = Boolean(curve && !curve.moved && (a?.native || b?.native));
  const refused = early ? "Opens when the curve reaches its goal" : a && b && !open && !mayOpen(a, b) ? refusal(a, b) : null;
  const [accepted, setAccepted] = useState(false); // the risk of a token that one wallet can mint
  const outside = [a, b].some((t) => t?.issuer);
  const [ra, rb] = open && a ? reservesOf(pool, a) : [0n, 0n];

  // In an open pool one amount decides the other. In a new pool the two amounts set the starting price.
  let valueA = a && parseAmount(text.a, a.decimals);
  let valueB = b && parseAmount(text.b, b.decimals);
  if (open) {
    if (text.side === "a") valueB = valueA ? (valueA * rb) / ra : null;
    else valueA = valueB ? (valueB * ra) / rb : null;
  }
  const shown = (side: "a" | "b") => {
    const [token, value] = side === "a" ? [a, valueA] : [b, valueB];
    if (!open || text.side === side) return text[side];
    return value && token ? amount(value, token.decimals, 9).replaceAll(",", "").replace("<", "") : "";
  };
  const over = (t?: Token, v?: bigint | null) => connected && t && v && balances.data && v + (t.native ? GAS_RESERVE : 0n) > (balances.data[idOf(t)] ?? 0n);
  const problem = !a || !b ? "Choose two tokens" : unreachable ? "Cannot reach the network" : loading ? "Loading pools" : refused ? refused : !valueA || !valueB ? "Enter an amount"
    : over(a, valueA) ? `Not enough ${a.symbol}` : over(b, valueB) ? `Not enough ${b.symbol}` : null;

  async function add() {
    if (!a || !b || !valueA || !valueB || !address || refused || (outside && !accepted)) return;
    const min = (v: bigint) => (open ? minusSlippage(v, slippage) : v);
    const ok = await tx.execute({
      title: `Add ${amount(valueA, a.decimals)} ${a.symbol} and ${amount(valueB, b.decimals)} ${b.symbol}`,
      approvals: ([[a, valueA], [b, valueB]] as const).filter(([t]) => !t.native).map(([t, v]) => ({ token: t.address, symbol: t.symbol, spender: contracts.SwapentaRouter, amount: v })),
      call: (until) => ({
        to: contracts.SwapentaRouter, abi: routerAbi, functionName: "addLiquidity", value: a.native ? valueA : b.native ? valueB : 0n,
        args: [a.address, b.address, valueA, valueB, min(valueA), min(valueB), address, until],
      }),
    });
    if (ok) setText({ side: "a", a: "", b: "" });
  }
  const max = (side: "a" | "b", t: Token) => {
    const raw = balances.data![idOf(t)] ?? 0n;
    const spendable = t.native ? (raw > GAS_RESERVE * 2n ? raw - GAS_RESERVE * 2n : 0n) : raw;
    setText((s) => ({ ...s, side, [side]: formatUnits(spendable, t.decimals) }));
  };

  return (
    <>
      <TokenField label="First token" token={a} value={shown("a")} balance={a && balances.data?.[idOf(a)]} balances={balances.data} exclude={b} market={market} allow={b?.created ? (t) => fits(t, b) : undefined}
        onValue={(v) => setText((s) => ({ ...s, side: "a", a: v }))} onToken={setA} onMax={a && (() => max("a", a))} />
      <TokenField label="Second token" token={b} value={shown("b")} balance={b && balances.data?.[idOf(b)]} balances={balances.data} exclude={a} market={market} allow={a?.created ? (t) => fits(t, a) : undefined}
        onValue={(v) => setText((s) => ({ ...s, side: "b", b: v }))} onToken={setB} onMax={b && (() => max("b", b))} />
      <OutsideNotice tokens={[a, b]}>
        <label className="consent"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /><span>I accept that the issuer can create more at any time and take the QMS I add.</span></label>
      </OutsideNotice>
      {[a, b].some((t) => t?.retired) && <p className="note">This is an old token. Its pool still works, and you can withdraw your liquidity at any time.</p>}
      {[a, b].map((t) => t?.created && <CreatedNotice key={t.address} token={t} />)}
      {a && b && !loading && !open && !refused && <p className="note">This pool does not exist yet. You will create it, and your two amounts set its first price. No official price exists for test tokens, and if yours differs from other places, others will trade against it.</p>}
      {open && valueA && a ? (
        <dl className="preview">
          <div><dt>Your share of the pool</dt><dd>{percent(shareAfter(pool, (valueA * pool.supply) / ra))}</dd></div>
          <div><dt>You earn</dt><dd>0.25% of each swap, by share</dd></div>
        </dl>
      ) : null}
      {!open && !loading && a && b && valueA && valueB && !refused ? <dl className="preview"><div><dt>First price</dt><dd>1 {a.symbol} = {price(Number(formatUnits(valueB, b.decimals)) / Number(formatUnits(valueA, a.decimals)))} {b.symbol}</dd></div></dl> : null}
      <p className="note">If the two prices drift apart, you can end up with less than if you had held the tokens.</p>
      {!connected ? <WalletButton wide /> : (
        <button className="primary" disabled={Boolean(problem) || tx.state?.busy || (outside && !accepted)} onClick={add}>{tx.state?.busy ? "Adding" : (problem ?? "Add liquidity")}</button>
      )}
    </>
  );
}

function Remove({ pools, preferred, tx }: { pools: Pool[]; preferred?: Pool; tx: Tx }) {
  const [chosen, setChosen] = useState<Address | undefined>();
  const [share, setShare] = useState(50);
  const [slippage] = useSlippage();
  const { connected, address } = useConnected();
  if (!connected) return <><p className="note">Connect your wallet to see the liquidity you have added.</p><WalletButton wide /></>;
  const pool = pools.find((p) => p.address === chosen) ?? pools.find((p) => p.address === preferred?.address) ?? pools[0];
  if (!pool) return <p className="note">You have not added liquidity yet. Choose Add to put tokens into a pool.</p>;

  const [t0, t1] = [tokenAt(pool.token0)!, tokenAt(pool.token1)!];
  const shares = (pool.shares * BigInt(share)) / 100n;
  const [out0, out1] = [(shares * pool.reserve0) / pool.supply, (shares * pool.reserve1) / pool.supply];

  async function remove() {
    if (!address) return;
    await tx.execute({
      title: `Remove ${share}% of your ${t0.symbol} and ${t1.symbol}`,
      approvals: [{ token: pool.address, symbol: "pool share", spender: contracts.SwapentaRouter, amount: shares }],
      call: (until) => ({
        to: contracts.SwapentaRouter, abi: routerAbi, functionName: "removeLiquidity",
        args: [t0.address, t1.address, shares, minusSlippage(out0, slippage), minusSlippage(out1, slippage), address, until, Boolean(t0.native || t1.native)],
      }),
    });
  }
  return (
    <>
      <label className="select">Pool
        <select value={pool.address} onChange={(e) => setChosen(e.target.value as Address)}>
          {pools.map((p) => { const [x, y] = [tokenAt(p.token0)!, tokenAt(p.token1)!]; return <option key={p.address} value={p.address}>{x.symbol} and {y.symbol}{(x.retired || y.retired) && ", old"}</option>; })}
        </select>
      </label>
      <label className="range">Amount to remove <output>{share}%</output>
        <input type="range" min={1} max={100} value={share} style={{ "--fill": `${share}%` } as CSSProperties} onChange={(e) => setShare(Number(e.target.value))} />
      </label>
      <div className="choices">{[25, 50, 75, 100].map((v) => <button key={v} aria-pressed={share === v} onClick={() => setShare(v)}>{v}%</button>)}</div>
      <dl className="preview">
        <div><dt>You receive about</dt><dd>{amount(out0, t0.decimals)} {t0.symbol}</dd></div>
        <div><dt>and</dt><dd>{amount(out1, t1.decimals)} {t1.symbol}</dd></div>
      </dl>
      <button className="primary" disabled={shares === 0n || tx.state?.busy} onClick={remove}>{tx.state?.busy ? "Removing" : "Remove liquidity"}</button>
    </>
  );
}
