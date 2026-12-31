"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { isAddressEqual, parseEventLogs, type Address as Hex20 } from "viem";
import { usePublicClient } from "wagmi";
import { ENDING, findAddress, hasEnding } from "@repo/lib/ending.mjs";
import { misleading, nameProblem, symbolProblem } from "@repo/lib/created-tokens.mjs";
import launch from "@repo/config/launch.json";
import { curveAbi } from "@/generated/abis";
import { importToken, listedSymbols } from "@/lib/created";
import { useBlocks } from "@/lib/data";
import { testDollars } from "@/lib/format";
import { chain, curve, native } from "@/lib/network";
import { useTx } from "@/lib/tx";
import { Address } from "./CreatedToken";
import { TokenPicture } from "./TokenPicture";
import { TxPanel } from "./TxPanel";
import { useConnected, WalletButton } from "./Wallet";

const supplyText = "1,000,000,000";
const goalQms = Number(launch.testnet.goalUsd) / Number(launch.testnet.testUsdPerQms);

export function NotOpen({ title }: { title: string }) {
  return <section className="card"><h1>{title}</h1><p>This is not open yet. Its contract has not been deployed on {chain.name}.</p><Link className="button" href="/tokens">See the test tokens</Link></section>;
}

export function CreateToken() {
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [tried, setTried] = useState(false);
  const [step, setStep] = useState<"form" | "warnings">("form");
  const [accepted, setAccepted] = useState(false);
  const [made, setMade] = useState<{ address: Hex20; name: string; symbol: string } | null>(null);
  const { connected, address } = useConnected();
  const network = useBlocks();
  const tx = useTx();
  const place = useAddressFor(step === "warnings" && !made ? address : undefined, name, symbol);
  if (!curve) return <NotOpen title="Create a test token" />;

  const problems = { name: nameProblem(name), symbol: symbolProblem(symbol) };
  const copy = !problems.name && !problems.symbol ? misleading(name, symbol, listedSymbols) : null;
  const valid = !problems.name && !problems.symbol && !copy;
  const say = (field: keyof typeof problems, value: string) => (tried || value ? problems[field] : null);

  async function create() {
    if (!valid || !accepted || !address || !place.data) return;
    setMade(null);
    await tx.execute({
      title: `Create ${symbol}`,
      call: { to: curve!, abi: curveAbi, functionName: "create", args: [name, symbol, place.data.nonce] },
      onExecuted: (receipt) => {
        // Taken from our contract's own record of this transaction, not guessed.
        const event = parseEventLogs({ abi: curveAbi, eventName: "Created", logs: receipt.logs }).find((e) => isAddressEqual(e.address, curve!) && isAddressEqual(e.args.creator, address));
        if (event) setMade({ address: event.args.token, name, symbol });
      },
    });
  }

  if (made) return <Created made={made} final={tx.state?.done === 5} tx={tx} onAgain={() => { setMade(null); tx.reset(); setName(""); setSymbol(""); setStep("form"); setAccepted(false); setTried(false); }} />;

  return (
    <div className="stack">
      {step === "form" ? (
        <form className="card" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (valid) { setStep("warnings"); window.scrollTo(0, 0); } }}>
          <h1>Create a test token</h1>
          <p>It works on {chain.name} only and has no value. Nothing below can be changed later.</p>
          <p>Every token has a fixed supply of {supplyText}, sold on a bonding curve. The price starts low, rises with each purchase and falls with each sale. You receive none, and buy like everyone else.</p>
          <Field label="Name" hint="For example Moon Coin" value={name} max={32} onChange={setName} problem={say("name", name)} />
          <Field label="Symbol" hint="For example MOON" value={symbol} max={10} onChange={setSymbol} problem={say("symbol", symbol)} />
          {copy && <p className="error" role="alert">{copy}</p>}
          <button className="primary">Continue</button>
          <p>Have an address already? <Link href="/import">Import a token</Link></p>
        </form>
      ) : (
        <section className="card">
          <h1>Before you create it</h1>
          <dl className="facts-list">
            <div><dt>Name</dt><dd>{name}</dd></div><div><dt>Symbol</dt><dd>{symbol}</dd></div>
            <div><dt>Supply, fixed</dt><dd>{supplyText}</dd></div><div><dt>You receive</dt><dd>None</dd></div>
            <div><dt>Sold on the curve</dt><dd>800,000,000</dd></div>
            <div><dt>Kept for the pool</dt><dd>200,000,000</dd></div>
            <div><dt>Goal, fixed when created</dt><dd>{goalQms.toLocaleString("en-US")} {native.symbol} in the curve</dd></div>
            <div><dt>Swapenta fee for creating</dt><dd>None</dd></div>
            <div><dt>Network fee</dt><dd>Shown in your wallet, in test {native.symbol}</dd></div>
            <div><dt>Address</dt><dd>{place.data ? <Ending address={place.data.address} /> : !connected ? "Shown when your wallet is connected" : place.isError ? "The network did not answer" : `Finding one that ends in ${ENDING}`}</dd></div>
            <div><dt>Fee on each trade</dt><dd>0.30%. On the curve, all of it goes to the treasury</dd></div>
          </dl>
          <ul className="warnings">
            <li><b>You receive no tokens.</b> To own some, buy them on the curve at the price everyone pays. Others can buy before you.</li>
            <li><b>Early buyers can gain from later ones.</b> The first tokens are the cheapest, and their buyers can sell at any time. People who buy late can lose most of what they paid.</li>
            <li><b>At the goal it moves by itself.</b> All {native.symbol} on the curve and the remaining tokens go into a Swapenta pool. No one can withdraw that liquidity, and that includes you and Swapenta.</li>
            <li><b>The goal uses a made-up price.</b> For testing, the goal is counted as {testDollars(launch.testnet.goalUsd)} only by a made-up price of {testDollars(launch.testnet.testUsdPerQms)} for 1 {native.symbol}. That price is not a market price, and the dollars are a calculation, not a real value.</li>
            <li><b>It is permanent.</b> No one can change the name, symbol or supply, mint more, freeze a holder, or delete it. That includes you and Swapenta.</li>
            <li><b>It will be marked "Created by a user".</b> Swapenta does not review tokens, and creating one here is not an approval.</li>
            <li><b>It is a test.</b> It has no value, and it disappears if {chain.name} is reset. Never sell it for real money.</li>
          </ul>
          {place.isError && <p className="error" role="alert">The address could not be prepared. <button className="quiet" onClick={() => place.refetch()}>Try again</button></p>}
          <label className="consent"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /><span>I have read this, and the details above are correct.</span></label>
          {!connected ? <WalletButton wide /> : (
            <button className="primary" disabled={!accepted || !place.data || tx.state?.busy || network.isError} onClick={create}>{tx.state?.busy ? "Creating" : network.isError ? "Waiting for the network" : "Create token"}</button>
          )}
          <button className="quiet" disabled={tx.state?.busy} onClick={() => { setStep("form"); setAccepted(false); tx.reset(); }}>Back to the details</button>
        </section>
      )}
      {tx.state && <TxPanel state={tx.state} onClose={tx.reset} />}
    </div>
  );
}

/** Finds the token's address before anything is signed. It depends on the wallet, the name and the symbol. */
function useAddressFor(creator: Hex20 | undefined, name: string, symbol: string) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["token-address", curve, creator, name, symbol],
    enabled: Boolean(creator && curve),
    staleTime: Infinity,
    gcTime: 0, // the same details later are another token, and need another address
    refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      const initCodeHash = await client!.readContract({ address: curve!, abi: curveAbi, functionName: "initCodeHash", args: [name, symbol] });
      return findAddress({ contract: curve!, creator: creator!, initCodeHash }, {
        random: (n: number) => crypto.getRandomValues(new Uint8Array(n)), rest: () => new Promise((r) => setTimeout(r)), signal,
      }) as Promise<{ address: Hex20; nonce: bigint }>;
    },
  });
}

const Ending = ({ address }: { address: Hex20 }) => <span className="ending">{address.slice(0, -ENDING.length)}<b>{hasEnding(address) ? address.slice(-ENDING.length) : address.slice(-4)}</b></span>;

function Field({ label, hint, value, max, problem, onChange }: { label: string; hint: string; value: string; max: number; problem: string | null; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="text" value={value} placeholder={hint} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={max + 1} aria-invalid={Boolean(problem)} aria-describedby={`${id}-help`} onChange={(e) => onChange(e.target.value)} />
      <p id={`${id}-help`} className={problem ? "error" : "muted"}>{problem ?? ""}</p>
    </div>
  );
}

function Created({ made, final, tx, onAgain }: { made: { address: Hex20; name: string; symbol: string }; final: boolean; tx: ReturnType<typeof useTx>; onAgain: () => void }) {
  const [blocked, setBlocked] = useState(false);
  const go = () => {
    if (importToken({ ...made, decimals: 18, created: true })) window.location.href = `/curve?token=${made.address}`;
    else setBlocked(true);
  };
  return (
    <div className="stack">
      {tx.state && <TxPanel state={tx.state} onClose={onAgain} />}
      <section className="card">
        <h1>{made.symbol} is created</h1>
        <p>All {supplyText} {made.symbol} are on its curve, and anyone can buy now. You hold none yet.</p>
        <p>Keep this address: the full address is the only sure way to recognise your token. The ending alone is not, because others can copy it.</p>
        <Address value={made.address} />
        <h2>Buy some yourself</h2>
        <p>{final ? "You pay the same price as everyone else." : "The button opens once the token is final, usually within a minute."}</p>
        <button className="button" disabled={!final} onClick={go}>Buy {made.symbol}</button>
        {blocked && <p className="error" role="alert">Your browser blocks storage, so the token cannot be kept on this device. Leave private browsing and import it by its address.</p>}
        <p>If you leave this page, find your token under <Link href="/curve">Curve</Link>.</p>
      </section>
      {final && <TokenPicture token={made.address} symbol={made.symbol} />}
    </div>
  );
}
