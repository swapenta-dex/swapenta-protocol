"use client";
import Link from "next/link";
import { Fragment, useId, useState } from "react";
import { valueOf } from "@repo/lib/activity.mjs";
import { usePrices } from "@/lib/activity";
import { amount, parseAmount, plainDigits, units, price, shortToken } from "@/lib/format";
import { useTokens } from "@/lib/created";
import { decimalsOf, idOf, tokenCreators, unitOf, type Market as MarketName, type Token } from "@/lib/network";
import { usePicture } from "@/lib/pictures";
import { dollars, realCoins, useMarketPrices } from "@/lib/market";
import { Modal } from "./Modal";

type Props = {
  label: string; token: Token | undefined; value: string; balance?: bigint; exclude?: Token; onMax?: () => void;
  /** The market this trade happens in. QMS has a different price in each. */ market?: MarketName;
  /** Which tokens may be chosen here. All of them when left out. */ allow?: (token: Token) => boolean;
  onValue: (text: string) => void; onToken: (token: Token) => void; balances?: Record<string, bigint>;
};

export function TokenField({ label, token, value, balance, exclude, onMax, onValue, onToken, balances, market, allow = () => true }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const own = token?.market ?? market ?? "new";
  const prices = usePrices(own);
  const choices = useTokens().filter((t) => t.address !== exclude?.address && allow(t));
  const raw = token && parseAmount(value, token.decimals);
  const worth = token && raw && !token.created ? (valueOf(raw, token.address, prices, decimalsOf) as number) : 0;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-main">
        <input
          id={id} inputMode="decimal" autoComplete="off" placeholder="0" value={value} maxLength={40} data-long={value.length > 9 ? "very" : value.length > 6 || undefined}
          onChange={(e) => {
            const text = plainDigits(e.target.value);
            if (/^\d*\.?\d*$/.test(text)) onValue(text);
          }}
        />
        <button className="token" onClick={() => setOpen(true)} aria-label={`${label}: ${token ? token.symbol : "choose a token"}`}>
          {token && <Coin token={token} />}{token ? token.symbol : "Choose token"} <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </div>
      {token && (
        <p className="field-foot">
          <span className="worth"><Market token={token} long />{worth > 0 && token !== unitOf[own] ? <span>Worth {units(worth)} {unitOf[own]!.symbol} in our pools</span> : <Price token={token} market={market} long />}</span>
          {balance !== undefined && <span>Balance {amount(balance, token.decimals)}</span>}
          {balance !== undefined && onMax && <button className="quiet" onClick={onMax}>Use max</button>}
        </p>
      )}
      {open && (
        <Modal title="Choose a token" onClose={() => setOpen(false)}>
          {[choices.filter((t) => !t.retired), choices.filter((t) => t.retired)].map((group, i) => group.length > 0 && (
            <Fragment key={i}>
              {i === 1 && <h3 className="group">Old tokens</h3>}
              {group.map((t) => (
                <button key={idOf(t)} className="row-button token-row" data-old={t.retired} onClick={() => (onToken(t), setOpen(false))}>
                  <Coin token={t} /><span><b>{t.symbol}</b><small>{t.name}{t.retired && ", old"}</small>{t.created && <small className="made">Created by a user, {shortToken(t.address)}</small>}</span>
                  <span className="end num"><Prices token={t} />{balances && <small>You have {amount(balances[idOf(t)] ?? 0n, t.decimals)}</small>}</span>
                </button>
              ))}
            </Fragment>
          ))}
          {tokenCreators.length > 0 && <Link className="row-button" href="/import">Import a created token</Link>}
          <PriceNote />
        </Modal>
      )}
    </div>
  );
}

const pictures: Record<string, string> = { USDT: "/tokens/usdt.webp", USDC: "/tokens/usdc.webp", WETH: "/tokens/eth.webp", WBTC: "/tokens/btc.webp", tUSDT: "/tokens/usdt.webp", tUSDC: "/tokens/usdc.webp", tETH: "/tokens/eth.webp", tBTC: "/tokens/btc.webp" };
/** Our own drawings, for tokens without a picture. QMS asks for consent before its logo is used. */
const faces: Record<string, [color: string, drawing: string]> = {
  QMS: ["#5b6cff", "M16 9.5a6.3 6.3 0 1 0 0 12.6 6.3 6.3 0 0 0 0-12.6M18.4 18.2l4.6 4.8"],
  tUSD: ["#0f8f86", "M10.5 9.5v7.3a5.5 5.5 0 0 0 11 0V9.5"],
};
/** The creator's own picture, or the first letter. The dashed ring stays either way, so it cannot pass for a listed token. */
function CreatedCoin({ token }: { token: Token }) {
  const { data } = usePicture(token.address);
  const [broken, setBroken] = useState<string | null>(null);
  return <span className="coin created" aria-hidden>{data && data !== broken ? <img src={data} alt="" width={32} height={32} onError={() => setBroken(data)} /> : token.symbol[0].toUpperCase()}</span>;
}
export function Coin({ token }: { token: Token }) {
  if (token.created) return <CreatedCoin key={token.address} token={token} />; // never one of our pictures, whatever the symbol
  if (pictures[token.symbol]) return <span className="coin" aria-hidden><img src={pictures[token.symbol]} alt="" width={32} height={32} /></span>;
  const [color, drawing] = faces[token.symbol] ?? ["#54658c", "M16 11v10M11 16h10"];
  return (
    <span className="coin" aria-hidden>
      <svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill={color} /><circle cx="16" cy="16" r="14.2" fill="none" stroke="#fff" strokeOpacity=".32" strokeWidth="1.2" /><path d={drawing} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}

/** What one token costs in our own pools of one market. Trades here set it, so it is never shown in dollars. */
export function Price({ token, long, market }: { token: Token; long?: boolean; market?: MarketName }) {
  const own = token.market ?? market ?? "new";
  const unit = unitOf[own];
  const value = usePrices(own)[token.address.toLowerCase()];
  if (!unit || value === undefined) return null;
  if (token.address === unit.address) return long ? <span>Pools count prices in {unit.symbol}</span> : null;
  return long ? <span>Our pools: 1 {token.symbol} = {price(value)} {unit.symbol}</span> : <small>Pool {price(value)} {unit.symbol}</small>;
}

/** The real price of the coin a test token is named after. */
export function Market({ token, long }: { token: Token; long?: boolean }) {
  const { data, isPending } = useMarketPrices();
  const real = token.created ? undefined : realCoins[token.symbol];
  if (!real) return long ? null : <span className="muted">No market price</span>;
  const price = data?.prices[real.id];
  if (!price) return long ? null : <span className="muted">{isPending ? "Loading" : "Unavailable"}</span>;
  return <span>{long && `Real ${real.symbol} price `}{dollars(price)}</span>;
}

export const Prices = ({ token }: { token: Token }) => <><Market token={token} /><Price token={token} /></>;

export function PriceNote() {
  const { data } = useMarketPrices();
  return (
    <p className="note">
      {data ? <>Dollar prices are for the real coins, from <a href={data.link} target="_blank" rel="noreferrer">{data.source}</a>.</> : "Real prices are not loading right now."}{" "}
      Pool prices come only from trades on Swapenta. They are not market prices, and test tokens have no value.
    </p>
  );
}
