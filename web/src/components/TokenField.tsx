"use client";
import { useId, useState } from "react";
import { amount } from "@/lib/format";
import { tokens, type Token } from "@/lib/network";
import { Modal } from "./Modal";

type Props = {
  label: string; token: Token | undefined; value: string; balance?: bigint; exclude?: Token; onMax?: () => void;
  onValue: (text: string) => void; onToken: (token: Token) => void; balances?: Record<string, bigint>;
};

export function TokenField({ label, token, value, balance, exclude, onMax, onValue, onToken, balances }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field-main">
        <input
          id={id} inputMode="decimal" autoComplete="off" placeholder="0" value={value} maxLength={40}
          onChange={(e) => /^\d*[.,]?\d*$/.test(e.target.value) && onValue(e.target.value.replace(",", "."))}
        />
        <button className="token" onClick={() => setOpen(true)} aria-label={`${label}: ${token ? token.symbol : "choose a token"}`}>
          {token ? token.symbol : "Choose token"} <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </div>
      {token && balance !== undefined && <p className="field-foot">Balance {amount(balance, token.decimals)}{onMax && <button className="quiet" onClick={onMax}>Use max</button>}</p>}
      {open && (
        <Modal title="Choose a token" onClose={() => setOpen(false)}>
          {tokens.filter((t) => t !== exclude).map((t) => (
            <button key={t.symbol} className="row-button token-row" onClick={() => (onToken(t), setOpen(false))}>
              <Coin token={t} /><span><b>{t.symbol}</b> {t.name}</span>
              {balances && <span className="num">{amount(balances[t.symbol] ?? 0n, t.decimals)}</span>}
            </button>
          ))}
        </Modal>
      )}
    </div>
  );
}

const hues: Record<string, string> = { QMS: "#8fb4ff", tUSD: "#6fd0c0", tUSDC: "#7f9bff", tBTC: "#ffb25c", tETH: "#b9a5ff", tUSDT: "#8ee0a4" };
export function Coin({ token }: { token: Token }) {
  return <span className="coin" style={{ background: hues[token.symbol] ?? "#8fa3c8" }} aria-hidden>{token.symbol === "tUSDC" ? "C" : token.symbol === "tUSDT" ? "T" : token.symbol.replace(/^t/, "")[0]}</span>;
}
