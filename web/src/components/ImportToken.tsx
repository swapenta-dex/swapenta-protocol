"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { getAddress, isAddress, isAddressEqual, type Address as Hex20 } from "viem";
import { misleading } from "@repo/lib/created-tokens.mjs";
import { forgetToken, importToken, listedSymbols, useCreatedInfo, useImported, useMyTokens } from "@/lib/created";
import { useBlocks } from "@/lib/data";
import { shortToken } from "@/lib/format";
import { chain, tokenAt, tokenCreators, tokens } from "@/lib/network";
import { CreatedFacts } from "./CreatedToken";
import { NotOpen } from "./CreateToken";
import { Coin } from "./TokenField";
import { TokenPicture } from "./TokenPicture";
import { useConnected } from "./Wallet";

/** The address, or what is wrong with it. Capital letters in an address are a checksum, so a mistyped one is caught. */
function readAddress(text: string): { address: Hex20 | null; problem: string | null } {
  if (!text) return { address: null, problem: null };
  if (!/^0x[0-9a-fA-F]{40}$/.test(text)) return { address: null, problem: "An address starts with 0x and has 42 characters" };
  if (!isAddress(text)) return { address: null, problem: "This address has a mistake in it. Copy it again" };
  return { address: getAddress(text), problem: null };
}

export function ImportToken() {
  const id = useId();
  const [text, setText] = useState(useSearchParams().get("token") ?? "");
  const [accepted, setAccepted] = useState("");
  const [blocked, setBlocked] = useState(false);
  const { address, problem } = readAddress(text.trim());
  const listed = address && tokens.some((t) => t.address.toLowerCase() === address.toLowerCase());
  const info = useCreatedInfo(listed ? null : address);
  const network = useBlocks();
  const imported = useImported();
  const { address: user } = useConnected();
  if (!tokenCreators.length) return <NotOpen title="Import a token" />;

  const found = info.data?.found === "created" ? info.data : null;
  const refused = found && (found.token.decimals !== 18 ? "This token does not follow our rules." : misleading(found.token.name, found.token.symbol, listedSymbols));
  const here = address && imported.some((t) => t.address.toLowerCase() === address.toLowerCase());
  const twin = found && !here && imported.find((t) => t.symbol.toUpperCase() === found.token.symbol.toUpperCase());
  return (
    <div className="stack">
      <section className="card">
        <h1>Import a token</h1>
        <p>Only tokens made with Swapenta can be imported, on the bonding curve or with the first Token Creator. Their supply is fixed, and no one can freeze or tax them.</p>
        <div className="form-field">
          <label htmlFor={id}>Token address</label>
          <input id={id} className="text" value={text} placeholder="0x…" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-invalid={Boolean(problem)} aria-describedby={`${id}-help`} onChange={(e) => { setText(e.target.value); setBlocked(false); }} />
          <p id={`${id}-help`} className="error">{problem}</p>
        </div>
        <div role="status" className="stack">
          {listed && <p>{tokenAt(address!)!.symbol} is already on Swapenta.</p>}
          {address && !listed && info.isPending && <p>{info.failureCount ? "The network is not answering. Trying again" : "Checking"}</p>}
          {info.isError && !info.data && <p className="error">This address could not be checked, because the network did not answer. <button className="quiet" onClick={() => info.refetch()}>Try again</button></p>}
          {info.data?.found === "nothing" && <p className="error">There is no contract at this address on {chain.name}.</p>}
          {info.data?.found === "outside" && <p className="error">This was not made with Swapenta, so it cannot be used here.</p>}
        </div>
        {found && (
          <>
            <h2 className="with-coin"><Coin token={found.token} /> {found.token.symbol}, {found.token.name}</h2>
            <CreatedFacts info={found} />
            {refused ? <p className="error" role="alert">This token cannot be imported. {refused.replace(/ Choose another.*$/, "")}</p> : here ? (
              <><p>This token is on this device.</p><p className="pair"><Link className="button" href={!found.curve ? `/liquidity?a=${found.token.address}&b=tUSD` : found.curve.moved ? `/swap?from=QMS&to=${found.token.address}` : `/curve?token=${found.token.address}`}>{found.curve ? "Buy or sell" : "Add liquidity"}</Link><button className="button" onClick={() => forgetToken(found.token.address)}>Remove from this device</button></p></>
            ) : (
              <>
                {twin && <p className="warning">You already have another {twin.symbol}, at {shortToken(twin.address)}. They are different tokens.</p>}
                <p className="warning">Anyone can create a token with any free name. {found.curve ? "Large holders can sell at any time, and the price can fall by nearly all it gained." : "The creator may sell everything or withdraw the liquidity, and its pool value can fall to nothing."}</p>
                <label className="consent"><input type="checkbox" checked={accepted === address} onChange={(e) => setAccepted(e.target.checked ? address! : "")} /><span>I got this address from someone I trust, and I checked it.</span></label>
                <button className="primary" disabled={accepted !== address || network.isError} onClick={() => setBlocked(!importToken(found.token))}>{network.isError ? "Waiting for the network" : `Import ${found.token.symbol}`}</button>
                {blocked && <p className="error" role="alert">Your browser blocks storage, so the token cannot be kept. Leave private browsing and try again.</p>}
              </>
            )}
          </>
        )}
      </section>
      {found && !refused && user && isAddressEqual(user, found.creator) && <TokenPicture key={found.token.address} token={found.token.address} symbol={found.token.symbol} />}
      <Mine onPick={(a) => { setText(a); setAccepted(""); window.scrollTo(0, 0); }} />
      {imported.length > 0 && (
        <section className="card">
          <h2>On this device</h2>
          <List tokens={imported} action="Details" onPick={(a) => { setText(a); window.scrollTo(0, 0); }} />
        </section>
      )}
    </div>
  );
}

function List({ tokens, action, onPick }: { tokens: { address: Hex20; symbol: string; name: string; decimals: number }[]; action: string; onPick: (address: Hex20) => void }) {
  return (
    <ul className="token-list">
      {tokens.map((t) => <li key={t.address}><Coin token={{ ...t, created: true }} /><span><b>{t.symbol}</b><small>{t.name}</small><small>{shortToken(t.address)}</small></span><span /><button className="quiet" onClick={() => onPick(t.address)}>{action}</button></li>)}
    </ul>
  );
}

function Mine({ onPick }: { onPick: (address: Hex20) => void }) {
  const { connected } = useConnected();
  const mine = useMyTokens();
  if (!connected) return null;
  return (
    <section className="card">
      <h2>Tokens you created</h2>
      {mine.data?.tokens.length ? <><List tokens={mine.data.tokens} action="Check" onPick={onPick} />{mine.data.count > 20 && <p>The latest 20 of {mine.data.count}. Import older ones by address.</p>}</>
        : <p>{mine.data ? <>None yet. <Link href="/create">Create one</Link></> : mine.isError || mine.failureCount ? "Your tokens could not be read, because the network did not answer." : "Loading"}</p>}
    </section>
  );
}
