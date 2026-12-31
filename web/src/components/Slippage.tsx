"use client";
import { useState, type ReactNode } from "react";
import { percent, plainDigits } from "@/lib/format";
import { useSlippage } from "@/lib/settings";
import { Modal } from "./Modal";

export function SlippageButton() {
  const [bps] = useSlippage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="quiet" onClick={() => setOpen(true)}>Slippage limit {percent(bps)}</button>
      {open && <Modal title="Slippage limit" onClose={() => setOpen(false)}><SlippageForm onSaved={() => setOpen(false)} /></Modal>}
    </>
  );
}

export function SlippageForm({ onSaved = () => {} }: { onSaved?: () => void }): ReactNode {
  const [bps, setBps] = useSlippage();
  const [text, setText] = useState("");
  const custom = Math.round(Number(text) * 100);
  const valid = text !== "" && custom >= 1 && custom <= 5_000;
  return (
    <>
          <p>If the price moves against you by more than this before your swap runs, the swap is cancelled.</p>
          <div className="choices">
            {[10, 50, 100].map((v) => <button key={v} aria-pressed={bps === v} onClick={() => (setBps(v), setText(""), onSaved())}>{percent(v)}</button>)}
          </div>
          <form className="custom" onSubmit={(e) => { e.preventDefault(); if (valid) { setBps(custom); setText(""); onSaved(); } }}>
            <label htmlFor="custom-slippage">Your own limit, in percent</label>
            <div><input id="custom-slippage" inputMode="decimal" value={text} placeholder="0.50" onChange={(e) => /^\d{0,2}\.?\d{0,2}$/.test(plainDigits(e.target.value)) && setText(plainDigits(e.target.value))} />
              <button className="primary small" disabled={!valid}>Save</button></div>
          </form>
          {(valid ? custom : bps) > 300 && <p className="warning">Above 3%, others can profit by trading around your swap.</p>}
    </>
  );
}
