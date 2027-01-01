import { explorer } from "@/lib/network";
import { stages, type TxState } from "@/lib/tx";
import { Penta } from "./Penta";

const clock = (t?: number) =>
  t === undefined ? "" : new Date(t * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** One block figure with an explorer link. */
function Block({ label, n }: { label: string; n?: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{n === undefined ? "…" : <a href={explorer("block", n)} target="_blank" rel="noreferrer">#{n.toLocaleString()}</a>}</dd>
    </div>
  );
}

export function TxPanel({ state, onClose }: { state: TxState; onClose: () => void }) {
  const failed = Boolean(state.error);
  const final = state.done >= 5 && !failed;
  // Show block data once the transaction is in a block (Executed) and not yet final.
  const tracking = state.done >= 4 && !failed;
  const waiting = tracking && !final && state.inclusion !== undefined;
  return (
    <section className="tx" data-failed={failed || undefined} aria-live="polite">
      <Penta done={state.done} active={!failed && state.done < 5} size={104} />
      <div>
        <h2>{state.title}</h2>
        <p>{state.error ?? state.message}</p>

        <ol>
          {stages.map((stage, i) => {
            const st = i < state.done ? "done" : i === state.done && !failed ? "now" : undefined;
            return (
              <li key={stage} data-state={st}>
                <span>{stage}</span>
                {state.at?.[i + 1] !== undefined ? (
                  <time>{clock(state.at[i + 1])}</time>
                ) : st === "now" && !state.busy ? (
                  <span className="awaiting">{stage === "Final" ? "Waiting for finality" : "In progress"}</span>
                ) : null}
              </li>
            );
          })}
        </ol>

        {tracking && (
          <dl className="tx-blocks">
            <Block label="Included in" n={state.inclusion} />
            <Block label="Latest block" n={state.latest} />
            <Block label="Final block" n={state.final} />
          </dl>
        )}

        {waiting &&
          (state.blocksLeft && state.blocksLeft > 0 ? (
            <p className="tx-wait">{state.blocksLeft.toLocaleString()} more {state.blocksLeft === 1 ? "block" : "blocks"} and yours is finalized. The network finalizes blocks in order, so this count is read from the network, not estimated.</p>
          ) : (
            <p className="tx-wait">Your block is next in line. Waiting for the network&apos;s finalization proof.</p>
          ))}

        {final && (
          <p className="final-note">Marked final by QMS&apos;s post-quantum finality layer, not by counting confirmations. Under QMS&apos;s rules a finalized block is not rolled back; on testnet its finalizers are run by QMS Network. <a href="/about#finality">How this works</a></p>
        )}

        <p className="tx-actions">
          {state.hash && <a href={explorer("tx", state.hash)} target="_blank" rel="noreferrer">View on explorer</a>}
          {!state.busy && <button className="quiet" onClick={onClose}>Close</button>}
        </p>
      </div>
    </section>
  );
}
