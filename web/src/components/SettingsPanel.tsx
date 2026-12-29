"use client";
import { useState } from "react";
import { chain, contracts, explorer } from "@/lib/network";
import { forget } from "@/lib/recent";
import { useDeadline } from "@/lib/settings";
import { SlippageForm } from "./Slippage";

export function SettingsPanel() {
  const [minutes, setMinutes] = useDeadline();
  const [cleared, setCleared] = useState(false);
  return (
    <div className="stack">
      <h1>Settings</h1>
      <section className="card"><h2>Slippage limit</h2><SlippageForm /></section>
      <section className="card">
        <h2>Time limit</h2>
        <p>If a swap has not run after this many minutes, the network refuses it.</p>
        <div className="choices">{[10, 20, 30, 60].map((m) => <button key={m} aria-pressed={minutes === m} onClick={() => setMinutes(m)}>{m}</button>)}</div>
      </section>
      <section className="card">
        <h2>Network</h2>
        <dl className="preview">
          <div><dt>Name</dt><dd>{chain.name}</dd></div>
          <div><dt>Chain ID</dt><dd>{chain.id}</dd></div>
          {Object.entries(contracts).map(([name, address]) => <div key={name}><dt>{name.replace("Swapenta", "")}</dt><dd><a href={explorer("address", address)} target="_blank" rel="noreferrer">{address.slice(0, 8)}…{address.slice(-6)}</a></dd></div>)}
        </dl>
      </section>
      <section className="card">
        <h2>This device</h2>
        <p>Swapenta remembers your settings and recently sent transactions here. Your history on the network cannot be erased.</p>
        <button className="button" disabled={cleared} onClick={() => (forget(), setCleared(true))}>{cleared ? "Cleared" : "Clear recent transactions"}</button>
      </section>
    </div>
  );
}
