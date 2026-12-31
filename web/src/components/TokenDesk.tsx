"use client";
import Link from "next/link";
import { useState } from "react";
import { parseEther } from "viem";
import { kitAbi } from "@/generated/abis";
import { useBalances, useBlocks, useKit } from "@/lib/data";
import { amount, plainDigits } from "@/lib/format";
import { chain, explorer, faucetUrl, isTestnet, kit, native, tokenCreator, tokens } from "@/lib/network";
import { useTx } from "@/lib/tx";
import { Coin, PriceNote, Prices } from "./TokenField";
import { TxPanel } from "./TxPanel";
import { useConnected, WalletButton } from "./Wallet";

export function TokenDesk() {
  const { address, connected } = useConnected();
  const balances = useBalances();
  const status = useKit();
  const blocks = useBlocks();
  const tx = useTx();
  const ready = status.data?.deployed;
  const wait = blocks.data && status.data ? Number(status.data.nextClaimAt - blocks.data.timestamp) : 0;
  const isOwner = kit && address?.toLowerCase() === kit.owner.toLowerCase();

  return (
    <div className="stack">
      <section>
        <h1>Tokens</h1>
        <ul className="token-list">
          {tokens.map((t) => (
            <li key={t.symbol}>
              <Coin token={t} /><span><b>{t.symbol}</b><small>{t.name}</small></span>
              <span className="end num"><Prices token={t} />{connected && balances.data && <small>You have {amount(balances.data[t.symbol], t.decimals)}</small>}</span>
              {t.native || !ready ? <span /> : <a href={explorer("address", t.address)} target="_blank" rel="noreferrer">Contract</a>}
            </li>
          ))}
        </ul>
        <PriceNote />
      </section>
      {tokenCreator && (
        <section className="card">
          <h2>Tokens created by users</h2>
          <p>Make your own test token, or use one that someone else made with Swapenta.</p>
          <p className="pair"><Link className="button" href="/create">Create a token</Link><Link className="button" href="/import">Import a token</Link></p>
        </section>
      )}
      {isTestnet && kit && (
        <section className="card">
          <h2>Get test tokens</h2>
          <p>Once a day you can take 1,000 each of tUSD, tUSDC and tUSDT, plus 0.01 tBTC and 0.5 tETH. They exist only for testing, have no value, and are not connected to the real coins.</p>
          <p>You also need {native.symbol} for network fees. {faucetUrl && <a href={faucetUrl} target="_blank" rel="noreferrer">Open the {native.symbol} faucet</a>}</p>
          {!connected ? <WalletButton wide /> : (
            <button className="primary" disabled={!ready || wait > 0 || tx.state?.busy}
              onClick={() => tx.execute({ title: "Get test tokens", call: { to: kit!.address, abi: kitAbi, functionName: "claim", args: [] } })}>
              {status.isPending ? "Checking" : !ready ? "Not open yet" : wait > 0 ? `Available again in ${wait > 3_600 ? `${Math.ceil(wait / 3_600)} hours` : `${Math.ceil(wait / 60)} minutes`}` : "Get test tokens"}
            </button>
          )}
        </section>
      )}
      {isTestnet && isOwner && status.data && !status.data.seeded && <Setup deployed={status.data.deployed} balance={balances.data?.[native.symbol] ?? 0n} tx={tx} onDone={status.refetch} />}
      {tx.state && <TxPanel state={tx.state} onClose={tx.reset} />}
    </div>
  );
}

/** Seen only by the deployer, until the first pools are open. */
function Setup({ deployed, balance, tx, onDone }: { deployed: boolean; balance: bigint; tx: ReturnType<typeof useTx>; onDone: () => void }) {
  const [text, setText] = useState("1");
  const value = /^\d+(\.\d+)?$/.test(text) ? parseEther(text) : 0n;
  const enough = value > 0n && value + parseEther("0.02") <= balance;
  return (
    <section className="card">
      <h2>Open Swapenta on {chain.name}</h2>
      <p>Only your deployer account sees this. Two steps: create the five test tokens, then open five pools. You receive the pool shares.</p>
      {!deployed ? (
        <button className="primary" disabled={tx.state?.busy}
          onClick={async () => { await tx.execute({ title: "Create test tokens", call: { to: kit!.deployer, data: kit!.data } }); onDone(); }}>
          Create test tokens
        </button>
      ) : (
        <>
          <label className="plain" htmlFor="seed">{native.symbol} to put in the {native.symbol} and tUSD pool. You have {amount(balance, 18)}.</label>
          <input id="seed" className="text" inputMode="decimal" value={text} onChange={(e) => setText(plainDigits(e.target.value))} />
          <button className="primary" disabled={!enough || tx.state?.busy}
            onClick={async () => { await tx.execute({ title: "Open the first pools", call: { to: kit!.address, abi: kitAbi, functionName: "seed", args: [], value } }); onDone(); }}>
            {enough ? "Open pools" : `Not enough ${native.symbol}`}
          </button>
        </>
      )}
    </section>
  );
}
