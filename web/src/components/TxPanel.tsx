import { explorer } from "@/lib/network";
import { stages, type TxState } from "@/lib/tx";
import { Penta } from "./Penta";

export function TxPanel({ state, onClose }: { state: TxState; onClose: () => void }) {
  const failed = Boolean(state.error);
  const final = state.done >= 5 && !failed;
  return (
    <section className="tx" data-failed={failed || undefined} aria-live="polite">
      <Penta done={state.done} active={!failed && state.done < 5} size={104} />
      <div>
        <h2>{state.title}</h2>
        <p>{state.error ?? state.message}</p>
        <ol>
          {stages.map((stage, i) => (
            <li key={stage} data-state={i < state.done ? "done" : i === state.done && !failed ? "now" : undefined}>{stage}</li>
          ))}
        </ol>
        {final && (
          <p className="final-note">Marked final by QMS's post-quantum finality, not by counting confirmations. A finalized block can never be reversed. <a href="/about#finality">How this works</a></p>
        )}
        <p className="tx-actions">
          {state.hash && <a href={explorer("tx", state.hash)} target="_blank" rel="noreferrer">View on explorer</a>}
          {!state.busy && <button className="quiet" onClick={onClose}>Close</button>}
        </p>
      </div>
    </section>
  );
}
