"use client";
import { useId, useState, type ReactNode } from "react";

/** One line of a cost summary. The button explains the term in place, so it works by touch as well. */
export function InfoRow({ label, hint, level, children }: { label: string; hint: string; level?: "warn" | "bad"; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div data-level={level}>
      <dt>{label} <button className="info" aria-label={`What is ${label.toLowerCase()}?`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><i>i</i></button></dt>
      {children}
      <dd className="hint" id={id} hidden={!open} style={{ textAlign: "left", fontWeight: 400, color: "var(--muted)" }}>{hint}</dd>
    </div>
  );
}
