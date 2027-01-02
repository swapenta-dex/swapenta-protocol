"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { erc20Abi, formatUnits, getAddress, isAddress, parseEther, type Address as Hex20 } from "viem";
import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import launch from "@repo/config/launch.json";
import { misleading } from "@repo/lib/created-tokens.mjs";
import { leastTokens, priceOf, progressBps, quoteBuy, quoteSell } from "@repo/lib/curve.mjs";
import { curveAbi } from "@/generated/abis";
import { importToken, listedSymbols, useCreatedInfo, useCurveTokens, type CreatedInfo } from "@/lib/created";
import { useBalances, useBlocks } from "@/lib/data";
import { amount, testDollars, parseAmount, percent, plainDigits, price, shortToken } from "@/lib/format";
import { chain, curve as curveAddress, idOf, native } from "@/lib/network";
import { useSlippage } from "@/lib/settings";
import { useTx } from "@/lib/tx";
import { CreatedNotice } from "./CreatedToken";
import { NotOpen } from "./CreateToken";
import { CurveChart } from "./CurveChart";
import { InfoRow } from "./Info";
import { SlippageButton } from "./Slippage";
import { Coin } from "./TokenField";
import { TxPanel } from "./TxPanel";
import { useConnected, WalletButton } from "./Wallet";

const GAS_RESERVE = parseEther("0.01");
/** Any purchase can become the one that moves the token, if others buy first. That one costs about 330,000. */
const MOVE_GAS = 500_000n;
const Q = native.symbol;

/** Buys and sells a token while it is on its curve. */
export function CurveCard() {
  const text = useSearchParams().get("token") ?? "";
  const token = isAddress(text) ? getAddress(text) : null;
  const info = useCreatedInfo(token);
  if (!curveAddress) return <NotOpen title="Bonding curve" />;
  if (!token) return <Home broken={Boolean(text)} />;
  if (info.isError && !info.data) return <Note title="Bonding curve">The network did not answer. <button className="quiet" onClick={() => info.refetch()}>Try again</button></Note>;
  if (!info.data) return <Note title="Bonding curve">Loading</Note>;
  if (info.data.found !== "created" || !info.data.curve) return <Note title="No curve here">This address has no Swapenta curve. {info.data.found === "created" && "The token was made with the first Token Creator."}</Note>;
  const refused = misleading(info.data.token.name, info.data.token.symbol, listedSymbols);
  if (refused) return <Note title="Not shown">{refused.replace(/ Choose another.*$/, "")}</Note>;
  return <Trade key={token} info={info.data} curve={info.data.curve} />;
}

const goalQms = (Number(launch.testnet.goalUsd) / Number(launch.testnet.testUsdPerQms)).toLocaleString("en-US");
const [goalDollars, testPrice] = [testDollars(launch.testnet.goalUsd), testDollars(launch.testnet.testUsdPerQms)];

/** Without a token: what a curve is, and the ones this person has. Tokens of strangers are never listed, since names can mislead. */
function Home({ broken }: { broken: boolean }) {
  const { connected } = useConnected();
  const found = useCurveTokens();
  return (
    <div className="stack">
      <section className="card">
        <h1>Bonding curve</h1>
        {broken && <p className="error" role="alert">That is not a token address. Copy it again.</p>}
        <p>New tokens start here at a low price. Each purchase raises it and each sale lowers it. When a token holds {goalQms} {Q}, it moves by itself to a Swapenta pool whose liquidity nobody can withdraw.</p>
        <p className="pair"><Link className="button" href="/create">Create a token</Link><Link className="button" href="/import">Open by address</Link></p>
      </section>
      <Warnings />
      <section className="card">
        <h2>Your tokens on a curve</h2>
        {found.data?.length ? (
          <ul className="token-list">
            {found.data.map((c) => (
              <li key={c.token.address}><Coin token={c.token} /><span><b>{c.token.symbol}</b><small>{c.token.name}</small><small>{shortToken(c.token.address)}</small></span><span className="end num">{c.moved ? "In its pool" : percent(progressBps(c))}</span><Link href={c.moved ? `/import?token=${c.token.address}` : `/curve?token=${c.token.address}`}>{c.moved ? "Details" : "Open"}</Link></li>
            ))}
          </ul>
        ) : <p>{found.isError ? "They could not be read, because the network did not answer." : found.isLoading ? "Loading" : connected ? "None yet. Tokens you create or import appear here." : "Connect your wallet to see tokens you created. Tokens imported on this device appear here too."}</p>}
        {!connected && <WalletButton wide />}
      </section>
    </div>
  );
}

const Warnings = () => (
  <ul className="warnings" aria-label="Warnings">
    <li><b>You can lose most of what you pay.</b> The price falls each time someone sells. Early buyers can sell at any time, and people who buy late usually lose the most.</li>
    <li><b>The price of {Q} here is made up.</b> The goal of {goalQms} test {Q} is counted as {goalDollars} only by a test price of {testPrice} for 1 {Q}. It is not a market price, and the dollars are not a real value.</li>
    <li><b>Anyone can create a token.</b> Swapenta does not review them. Everything here is a test and has no value.</li>
  </ul>
);

const Note = ({ title, children }: { title: string; children: ReactNode }) => <section className="card"><h1>{title}</h1><p>{children}</p></section>;

function Trade({ info, curve }: { info: CreatedInfo; curve: NonNullable<CreatedInfo["curve"]> }) {
  const { token } = info;
  const id = useId();
  const [mode, setMode] = useState<"buy" | "sell">("buy");
  const [text, setText] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [large, setLarge] = useState("");
  const [slippage] = useSlippage();
  const { connected, address } = useConnected();
  const balances = useBalances();
  const held = useHeld(token.address, address);
  const network = useBlocks();
  const tx = useTx();

  const buying = mode === "buy";
  const typed = parseAmount(text, 18);
  const buy = buying && typed ? quoteBuy(curve, typed) : null;
  const sell = !buying && typed ? quoteSell(curve, typed) : null;
  const quote = buy ?? sell;
  const balance = buying ? balances.data?.[idOf(native)] : held.data;
  const minTokens = buy && leastTokens(buy, slippage);
  const minQms = sell && (sell.qms * BigInt(10_000 - slippage)) / 10_000n;
  const largeKey = `${mode}${text}`;
  const risky = Boolean(quote && quote.impactBps >= 1_000);
  const problem = network.isError ? "Waiting for the network"
    : !typed ? "Enter an amount"
    : balance !== undefined && typed + (buying ? GAS_RESERVE : 0n) > balance ? `Not enough ${buying ? Q : token.symbol}`
    : !quote ? "This amount is too small" : null;

  async function trade() {
    if (!quote || !typed || !address || !accepted || problem) return;
    const ok = await tx.execute({
      title: buy ? `Buy about ${amount(buy.tokens, 18)} ${token.symbol}` : `Sell ${amount(typed, 18)} ${token.symbol}`,
      approvals: buy ? [] : [{ token: token.address, symbol: token.symbol, spender: curveAddress!, amount: typed }],
      call: (until) => buy
        ? { to: curveAddress!, abi: curveAbi, functionName: "buy", args: [token.address, minTokens!, until], value: typed, leastGas: MOVE_GAS }
        : { to: curveAddress!, abi: curveAbi, functionName: "sell", args: [token.address, typed, minQms!, until] },
      onExecuted: () => { importToken(token); }, // so it shows in the portfolio on this device
    });
    if (ok) setText("");
  }

  if (curve.moved) return (
    <div className="stack">
      <Head info={info} />
      <CurveChart token={token} curve={curve} pool={info.pools.find((p) => p.partner.native)?.address} />
      <section className="card">
        <h2>It moved to its pool</h2>
        <p>The curve reached its goal and is closed for good. All its {Q} and the remaining tokens are in a Swapenta pool, and nobody can withdraw that liquidity.</p>
        <button className="button" onClick={() => { importToken(token); window.location.href = `/swap?from=${Q}&to=${token.address}`; }}>Trade on the Swap page</button>
      </section>
      {tx.state && <TxPanel state={tx.state} onClose={tx.reset} />}
    </div>
  );

  const progress = progressBps(curve);
  return (
    <div className="stack">
      <Head info={info} />
      <CurveChart token={token} curve={curve} />
      <section className="card">
        <div className="progress-head"><h2>Way to the pool</h2><b className="num">{percent(progress)}</b></div>
        <div className="progress" role="progressbar" aria-label="Way to the pool" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(progress / 100)}><span style={{ width: `${progress / 100}%` }} /></div>
        <p>{amount(curve.reserve, 18)} of {amount(curve.goal, 18)} {Q}. Sales lower it, and fees do not count. This goal was fixed when the token was created.</p>
        <dl className="facts-list">
          <div><dt>Price now</dt><dd>1 {Q} = {price(1 / priceOf(curve))} {token.symbol}</dd></div>
          <div><dt>Sold so far</dt><dd>{amount(curve.sold, 18)} of 800,000,000</dd></div>
        </dl>
      </section>
      <Warnings />
      <section className="panel">
        <header>
          <div className="tabs" role="group" aria-label="Buy or sell">
            <button data-side="buy" aria-pressed={buying} onClick={() => { setMode("buy"); setText(""); }}>Buy</button>
            <button data-side="sell" aria-pressed={!buying} onClick={() => { setMode("sell"); setText(""); }}>Sell</button>
          </div>
          <SlippageButton />
        </header>
        <div className="form-field">
          <label htmlFor={id}>{buying ? `You pay, in ${Q}` : `You sell, in ${token.symbol}`}</label>
          <input id={id} className="text" inputMode="decimal" autoComplete="off" placeholder="0" value={text} maxLength={40} onChange={(e) => setText(plainDigits(e.target.value))} />
          {connected && balance !== undefined && (
            <p>You have {amount(balance, 18)} {buying ? Q : token.symbol} <button className="quiet" onClick={() => setText(formatUnits(buying ? (balance > GAS_RESERVE * 2n ? balance - GAS_RESERVE * 2n : 0n) : balance, 18))}>Use max</button></p>
          )}
        </div>
        {quote && (
          <dl className="preview">
            <InfoRow label="You receive about" hint="At the price on the curve right now, after the fee."><dd>{buy ? `${amount(buy.tokens, 18)} ${token.symbol}` : `${amount(sell!.qms, 18)} ${Q}`}</dd></InfoRow>
            <InfoRow label="You receive at least" hint="Your protection. If someone trades just before you and the price passes this limit, nothing happens and you keep your money."><dd>{buy ? `${amount((minTokens! * buy.cost) / typed!, 18)} ${token.symbol}` : `${amount(minQms!, 18)} ${Q}`}</dd></InfoRow>
            <InfoRow label="Price impact" level={quote.impactBps >= 1_000 ? "bad" : quote.impactBps >= 300 ? "warn" : undefined} hint="How much worse your average price is than the price now. It grows with the size of the trade."><dd>{percent(quote.impactBps)}</dd></InfoRow>
            <InfoRow label="Fee, 0.30%" hint="Taken from the QMS side of the trade and already included above. On the curve, all of it goes to the Swapenta treasury."><dd>{amount(quote.fee, 18)} {Q}</dd></InfoRow>
          </dl>
        )}
        {buy?.moves && <p className="note"><b>This purchase reaches the goal.</b> You pay {amount(buy.cost, 18)} {Q}{buy.back > 0n && `, and ${amount(buy.back, 18)} ${Q} comes back to you in the same transaction`}. The token then moves to its pool.</p>}
        <label className="consent"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /><span>I understand that the price falls when others sell, and that I can lose most of what I pay.</span></label>
        {risky && <label className="consent"><input type="checkbox" checked={large === largeKey} onChange={(e) => setLarge(e.target.checked ? largeKey : "")} /><span>This trade is large for the curve. I accept a price impact of {percent(quote!.impactBps)}.</span></label>}
        {!connected ? <WalletButton wide /> : (
          <button className="primary" data-side={mode} disabled={Boolean(problem) || !accepted || (risky && large !== largeKey) || tx.state?.busy} onClick={trade}>{tx.state?.busy ? (buying ? "Buying" : "Selling") : (problem ?? (buying ? `Buy ${token.symbol}` : `Sell ${token.symbol}`))}</button>
        )}
      </section>
      {tx.state && <TxPanel state={tx.state} onClose={tx.reset} />}
      <CreatedNotice token={token} onCurve />
    </div>
  );
}

const Head = ({ info }: { info: CreatedInfo }) => <h1 className="with-coin"><Coin token={info.token} /> {info.token.symbol}, {info.token.name}</h1>;

function useHeld(token: Hex20, user: Hex20 | undefined) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["held", chain.id, token, user], enabled: Boolean(user), refetchInterval: 8_000,
    queryFn: () => client!.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [user!] }),
  });
}
