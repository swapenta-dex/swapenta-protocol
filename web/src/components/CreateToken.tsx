"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { isAddressEqual, parseEventLogs, type Address as Hex20 } from "viem";
import { misleading, nameProblem, supplyProblem, symbolProblem } from "@repo/lib/created-tokens.mjs";
import { creatorAbi } from "@/generated/abis";
import { importToken, listedSymbols } from "@/lib/created";
import { useBlocks } from "@/lib/data";
import { plainDigits } from "@/lib/format";
import { chain, native, tokenCreator, unit } from "@/lib/network";
import { useTx } from "@/lib/tx";
import { Address } from "./CreatedToken";
import { TokenPicture } from "./TokenPicture";
import { TxPanel } from "./TxPanel";
import { useConnected, WalletButton } from "./Wallet";

const grouped = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export function NotOpen({ title }: { title: string }) {
  return <section className="card"><h1>{title}</h1><p>Token Creator is not open yet. Its contract has not been deployed on {chain.name}.</p><Link className="button" href="/tokens">See the test tokens</Link></section>;
}

export function CreateToken() {
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [supply, setSupply] = useState("");
  const [tried, setTried] = useState(false);
  const [step, setStep] = useState<"form" | "warnings">("form");
  const [accepted, setAccepted] = useState(false);
  const [made, setMade] = useState<{ address: Hex20; name: string; symbol: string } | null>(null);
  const { connected, address } = useConnected();
  const network = useBlocks();
  const tx = useTx();
  if (!tokenCreator) return <NotOpen title="Create a test token" />;

  const problems = { name: nameProblem(name), symbol: symbolProblem(symbol), supply: supplyProblem(supply) };
  const copy = !problems.name && !problems.symbol ? misleading(name, symbol, listedSymbols) : null;
  const valid = !problems.name && !problems.symbol && !problems.supply && !copy;
  const say = (field: keyof typeof problems, value: string) => (tried || value ? problems[field] : null);

  async function create() {
    if (!valid || !accepted || !address) return;
    setMade(null);
    await tx.execute({
      title: `Create ${symbol}`,
      call: { to: tokenCreator!, abi: creatorAbi, functionName: "create", args: [name, symbol, BigInt(supply)] },
      onExecuted: (receipt) => {
        // Taken from our contract's own record of this transaction, not guessed.
        const event = parseEventLogs({ abi: creatorAbi, eventName: "TokenCreated", logs: receipt.logs }).find((e) => isAddressEqual(e.address, tokenCreator!) && isAddressEqual(e.args.creator, address));
        if (event) setMade({ address: event.args.token, name, symbol });
      },
    });
  }

  if (made) return <Created made={made} final={tx.state?.done === 5} tx={tx} onAgain={() => { setMade(null); tx.reset(); setName(""); setSymbol(""); setSupply(""); setStep("form"); setAccepted(false); setTried(false); }} />;

  return (
    <div className="stack">
      {step === "form" ? (
        <form className="card" noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (valid) { setStep("warnings"); window.scrollTo(0, 0); } }}>
          <h1>Create a test token</h1>
          <p>It works on {chain.name} only and has no value. Nothing below can be changed later.</p>
          <Field label="Name" hint="For example Moon Coin" value={name} max={32} onChange={setName} problem={say("name", name)} />
          <Field label="Symbol" hint="For example MOON" value={symbol} max={10} onChange={setSymbol} problem={say("symbol", symbol)} />
          <Field label="Supply" hint="For example 1000000" value={supply} max={40} numeric onChange={(v) => setSupply(plainDigits(v))} problem={say("supply", supply)} note={!problems.supply ? `${grouped(supply)} ${symbol || "tokens"}` : undefined} />
          {copy && <p className="error" role="alert">{copy}</p>}
          <button className="primary">Continue</button>
          <p>Have an address already? <Link href="/import">Import a token</Link></p>
        </form>
      ) : (
        <section className="card">
          <h1>Before you create it</h1>
          <dl className="facts-list">
            <div><dt>Name</dt><dd>{name}</dd></div><div><dt>Symbol</dt><dd>{symbol}</dd></div>
            <div><dt>Supply</dt><dd>{grouped(supply)}</dd></div><div><dt>Swapenta fee for creating</dt><dd>None</dd></div>
            <div><dt>Network fee</dt><dd>Shown in your wallet, in test {native.symbol}</dd></div>
            <div><dt>Later swaps in its pools</dt><dd>0.30%, as in every pool</dd></div>
          </dl>
          <ul className="warnings">
            <li><b>You will own the whole supply.</b> You can sell it or withdraw liquidity at any time, and everyone will see that. Tell people who use your token.</li>
            <li><b>It is permanent.</b> No one can change the name, symbol or supply, mint more, or delete it. That includes you and Swapenta.</li>
            <li><b>It will be marked "Created by a user".</b> Swapenta does not review tokens, and creating one here is not an approval.</li>
            <li><b>It is a test.</b> It has no value, and it disappears if {chain.name} is reset. Never sell it for real money.</li>
          </ul>
          <label className="consent"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /><span>I have read this, and the details above are correct.</span></label>
          {!connected ? <WalletButton wide /> : (
            <button className="primary" disabled={!accepted || tx.state?.busy || network.isError} onClick={create}>{tx.state?.busy ? "Creating" : network.isError ? "Waiting for the network" : "Create token"}</button>
          )}
          <button className="quiet" disabled={tx.state?.busy} onClick={() => { setStep("form"); setAccepted(false); tx.reset(); }}>Back to the details</button>
        </section>
      )}
      {tx.state && <TxPanel state={tx.state} onClose={tx.reset} />}
    </div>
  );
}

function Field({ label, hint, value, max, numeric, note, problem, onChange }: { label: string; hint: string; value: string; max: number; numeric?: boolean; note?: string; problem: string | null; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="text" value={value} placeholder={hint} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} inputMode={numeric ? "numeric" : "text"} maxLength={max + 1} aria-invalid={Boolean(problem)} aria-describedby={`${id}-help`} onChange={(e) => onChange(e.target.value)} />
      <p id={`${id}-help`} className={problem ? "error" : "muted"}>{problem ?? note ?? ""}</p>
    </div>
  );
}

function Created({ made, final, tx, onAgain }: { made: { address: Hex20; name: string; symbol: string }; final: boolean; tx: ReturnType<typeof useTx>; onAgain: () => void }) {
  const [blocked, setBlocked] = useState(false);
  const open = (partner: string) => {
    if (importToken({ ...made, decimals: 18, created: true })) window.location.href = `/liquidity?a=${made.address}&b=${partner}`;
    else setBlocked(true);
  };
  return (
    <div className="stack">
      {tx.state && <TxPanel state={tx.state} onClose={onAgain} />}
      <section className="card">
        <h1>{made.symbol} is created</h1>
        <p>The whole supply is in your wallet. Keep this address: it is the only sure way to recognise your token.</p>
        <Address value={made.address} />
        <h2>Open a pool</h2>
        <p>{final ? "Choose what to pair it with. The two amounts you add set its first price." : "You can open a pool once the token is final, usually within a minute."}</p>
        <p className="pair">
          {unit && <button className="button" disabled={!final} onClick={() => open(unit!.symbol)}>With {unit.symbol}</button>}
          <button className="button" disabled={!final} onClick={() => open(native.symbol)}>With {native.symbol}</button>
        </p>
        {blocked && <p className="error" role="alert">Your browser blocks storage, so the token cannot be kept on this device. Leave private browsing and import it by its address.</p>}
        <p>If you leave this page, find your token under <Link href="/import">Import a token</Link>.</p>
      </section>
      {final && <TokenPicture token={made.address} symbol={made.symbol} />}
    </div>
  );
}
