"use client";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { poolsFor } from "@repo/lib/created-tokens.mjs";
import { tradeMarket, tradePools } from "@repo/lib/markets.mjs";
import { minusSlippage, plusSlippage, quoteExactIn, quoteExactOut } from "@repo/lib/amm.mjs";
import { routerAbi } from "@/generated/abis";
import { useBalances, usePools, useUnreachable } from "@/lib/data";
import { importedTokens } from "@/lib/created";
import { amount, parseAmount, percent } from "@/lib/format";
import { contracts, tokenAt, tokenBySymbol, tokens, type Token, faucetUrl, idOf, isCreated, native } from "@/lib/network";
import { useSlippage } from "@/lib/settings";
import { useTx } from "@/lib/tx";
import { formatUnits, parseEther, type Address } from "viem";
import { InfoRow } from "./Info";
import { OutsideNotice } from "./OutsideNotice";
import { SlippageButton } from "./Slippage";
import { CreatedNotice } from "./CreatedToken";
import { TokenField } from "./TokenField";
import { TxPanel } from "./TxPanel";
import { useConnected, WalletButton } from "./Wallet";

type Quote = { path: Address[]; amountIn: bigint; amountOut: bigint; impactBps: number; feeBps: number };
const GAS_RESERVE = parseEther("0.01"); // kept back so "Use max" leaves enough for the fee

/** A symbol for listed tokens, an address for created ones. */
const named = (text: string | null) => tokenBySymbol(text) ?? importedTokens().find((t) => idOf(t) === text?.toLowerCase());

/** The pair that opens when the address names none: QMS with USDC, our deepest QMS pool on 1 January 2027. */
const firstPartner = (from: Token) => (from.native ? tokenBySymbol("USDC") : from.issuer ? native : undefined);

export function SwapCard() {
  const params = useSearchParams();
  const [from, setFrom] = useState<Token>(() => named(params.get("from")) ?? tokens[0]);
  const [to, setTo] = useState<Token | undefined>(() => [named(params.get("to")), firstPartner(from), tokenBySymbol("tUSD"), ...tokens].find((t) => t && t.address !== from.address));
  const [text, setText] = useState("");
  const [exact, setExact] = useState<"in" | "out">("in");
  const [accepted, setAccepted] = useState("");
  const [slippage] = useSlippage();
  const pools = usePools();
  const unreachable = useUnreachable(pools);
  const balances = useBalances();
  const { connected, address } = useConnected();
  const tx = useTx();

  const typed = to && parseAmount(text, exact === "in" ? from.decimals : to.decimals);
  const quote = useMemo<Quote | null>(() => {
    if (!typed || !to || !pools.data) return null;
    const find = exact === "in" ? quoteExactIn : quoteExactOut;
    return find(tradePools(poolsFor(pools.data, isCreated, from.address, to.address), tokenAt, from, to), from.address, to.address, typed) as Quote | null;
  }, [typed, to, from, exact, pools.data]);

  const crossing = to ? tradeMarket(from, to) : null;
  const market = crossing === "both" ? undefined : ((crossing ?? "new") as "new" | "old");
  const balance = balances.data?.[idOf(from)];
  const limit = quote && (exact === "in" ? minusSlippage(quote.amountOut, slippage) : plusSlippage(quote.amountIn, slippage));
  const spend = quote && (exact === "in" ? quote.amountIn : limit!);
  const risky = quote ? quote.impactBps >= 1_000 : false;
  const riskKey = `${from.address}${to?.address}${exact}${text}`;
  const [trusted, setTrusted] = useState(""); // the created token whose warning was accepted
  const unread = Boolean(to?.created && trusted !== to.address);

  const typedToken = exact === "in" ? from : to;
  const tooFine = typedToken ? (text.split(".")[1]?.length ?? 0) > typedToken.decimals : false;
  const problem =
    !to ? "Choose a token"
    : crossing === "both" ? "Swap to QMS first"
    : unreachable ? "Cannot reach the network"
    : pools.isPending ? "Loading pools"
    : !typed ? (tooFine ? `${typedToken!.symbol} allows ${typedToken!.decimals} decimals` : "Enter an amount")
    : !quote && pools.isPlaceholderData ? "Loading pools"
    : !quote ? "Not enough liquidity for this swap"
    : connected && balance !== undefined && spend! > balance ? `Not enough ${from.symbol}`
    : null;

  const other = quote && to ? (exact === "in" ? formatInput(quote.amountOut, to.decimals) : formatInput(quote.amountIn, from.decimals)) : "";

  async function swap() {
    if (!quote || !to || !limit || !address || unread) return;
    const value = from.native ? spend! : 0n;
    const ok = await tx.execute({
      title: `Swap ${amount(quote.amountIn, from.decimals)} ${from.symbol} for ${amount(quote.amountOut, to.decimals)} ${to.symbol}`,
      approvals: from.native ? [] : [{ token: from.address, symbol: from.symbol, spender: contracts.SwapentaRouter, amount: spend! }],
      call: (until) => ({
        to: contracts.SwapentaRouter, abi: routerAbi, value,
        ...(exact === "in"
          ? { functionName: "swapExactInput", args: [quote.amountIn, limit, quote.path, address, until, Boolean(to.native)] }
          : { functionName: "swapExactOutput", args: [quote.amountOut, limit, quote.path, address, until, Boolean(to.native)] }),
      }),
    });
    if (ok) setText("");
  }

  return (
    <div className="stack">
      <section className="panel">
        <header><h1>Swap</h1><SlippageButton /></header>
        <TokenField
          label={exact === "out" && quote ? "You pay about" : "You pay"} token={from} value={exact === "in" ? text : other} balance={balance} balances={balances.data} exclude={to} market={market}
          onValue={(v) => (setExact("in"), setText(v))} onToken={setFrom}
          onMax={() => {
            const spendable = from.native ? (balance! > GAS_RESERVE ? balance! - GAS_RESERVE : 0n) : balance!;
            setExact("in");
            setText(formatUnits(spendable, from.decimals));
          }}
        />
        <button className="flip" aria-label="Switch direction" onClick={() => { if (to) { setFrom(to); setTo(from); setExact("in"); setText(other && exact === "in" ? other : text); } }}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M8 4v15m0 0-4-4m4 4 4-4M16 20V5m0 0-4 4m4-4 4 4" /></svg>
        </button>
        <TokenField
          label={exact === "in" && quote ? "You receive about" : "You receive"} token={to} value={exact === "out" ? text : other} balance={to && balances.data?.[idOf(to)]} balances={balances.data} exclude={from} market={market}
          onValue={(v) => (setExact("out"), setText(v))} onToken={setTo}
        />

        {quote && to && (
          <dl className="preview">
            <InfoRow label={exact === "in" ? "You receive at least" : "You pay at most"} hint="Your protection. If the price moves past this before the swap runs, the swap is cancelled."><dd>{amount(limit!, (exact === "in" ? to : from).decimals)} {(exact === "in" ? to : from).symbol}</dd></InfoRow>
            <InfoRow label="Price impact" level={quote.impactBps >= 1_000 ? "bad" : quote.impactBps >= 300 ? "warn" : undefined} hint="How much your own trade moves the price. It grows with the size of the trade compared with the pool."><dd className={quote.impactBps < 300 ? "good" : undefined}>{percent(quote.impactBps)}</dd></InfoRow>
            <InfoRow label="Pool fee" hint="Taken from the amount you pay and already included above. Each pool on the route charges 0.30%: 0.25% to its liquidity providers, 0.05% to the treasury."><dd>{percent(quote.feeBps)}</dd></InfoRow>
            <InfoRow label="Route" hint="The pools your trade passes through. Swapenta picks the route that gives you the most."><dd>{quote.path.map((a) => tokenAt(a)?.symbol).join(" → ")}</dd></InfoRow>
          </dl>
        )}
        {crossing === "both" && <p className="note">{from.symbol} and {to!.symbol} trade in separate markets, each with its own prices. Swap {from.symbol} to QMS, then QMS to {to!.symbol}.</p>}
        <OutsideNotice tokens={[from, to]} />
        {from.created && <CreatedNotice token={from} />}
        {to?.created && (
          <CreatedNotice token={to}>
            <label className="consent"><input type="checkbox" checked={!unread} onChange={(e) => setTrusted(e.target.checked ? to.address : "")} /><span>I checked the address, and I accept that this token can lose all its pool value.</span></label>
          </CreatedNotice>
        )}
        {risky && (
          <label className="consent">
            <input type="checkbox" checked={accepted === riskKey} onChange={(e) => setAccepted(e.target.checked ? riskKey : "")} />
            <span>This trade is large for the pool. I accept losing {percent(quote!.impactBps)} to price impact.</span>
          </label>
        )}
        {!connected && text && problem && problem !== "Enter an amount" && <p className="note" role="status">{problem}</p>}
        {!connected ? <WalletButton wide /> : (
          <button className="primary" disabled={Boolean(problem) || tx.state?.busy || unread || (risky && accepted !== riskKey)} onClick={swap}>
            {tx.state?.busy ? "Swapping" : (problem ?? "Swap")}
          </button>
        )}
        {faucetUrl && (!connected || (balances.data && balances.data[native.symbol] < GAS_RESERVE)) && (
          <p className="note">You need {native.symbol} for network fees. <a href={faucetUrl} target="_blank" rel="noreferrer">Get free test {native.symbol}</a></p>
        )}
      </section>
      {tx.state && <TxPanel state={tx.state} onClose={tx.reset} />}
    </div>
  );
}

/** Long results are cut for display only. The full value is what gets sent. */
function formatInput(value: bigint, decimals: number) {
  return amount(value, decimals, 9).replaceAll(",", "").replace("<", "");
}
