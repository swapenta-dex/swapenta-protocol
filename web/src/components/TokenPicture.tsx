"use client";
import { useId, useState } from "react";
import type { Address } from "viem";
import { picturesAbi } from "@/generated/abis";
import { useBlocks } from "@/lib/data";
import { tokenPictures } from "@/lib/network";
import { makePicture, pictureHidden, usePicture, type Made } from "@/lib/pictures";
import { useTx } from "@/lib/tx";
import { TxPanel } from "./TxPanel";

/** Lets the wallet that created a token choose its picture. The contract refuses everyone else. */
export function TokenPicture({ token, symbol }: { token: Address; symbol: string }) {
  const id = useId();
  const [made, setMade] = useState<Made | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const now = usePicture(token);
  const network = useBlocks();
  const tx = useTx();
  if (!tokenPictures) return null;

  async function choose(file: File | undefined) {
    if (!file) return;
    setProblem(null);
    setMade(null);
    setAccepted(false);
    setReading(true);
    try {
      setMade(await makePicture(file));
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setReading(false);
    }
  }
  const save = async () => {
    if (!made || !accepted) return;
    await tx.execute({
      title: `Save the ${symbol} picture`,
      call: { to: tokenPictures!, abi: picturesAbi, functionName: "set", args: [token, made.data] },
      onExecuted: () => { setMade(null); setAccepted(false); },
    });
  };
  const remove = () => tx.execute({ title: `Remove the ${symbol} picture`, call: { to: tokenPictures!, abi: picturesAbi, functionName: "remove", args: [token] } });

  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Picture for {symbol}</h2>
      {pictureHidden(token) ? <p>Swapenta does not show a picture for this token.</p> : (
        <>
          <p>Optional. Choose a photo or logo, and it becomes a small round icon. Only the wallet that created {symbol} can set it.</p>
          {(made || now.data) && (
            <p className="with-coin"><span className="coin created big"><img src={made?.url ?? now.data!} alt={made ? "New picture" : "Current picture"} width={72} height={72} /></span>{made ? `New picture, ${(made.size / 1024).toFixed(1)} KB. Not saved yet.` : "Current picture"}</p>
          )}
          <label className="button file" htmlFor={id}>{reading ? "Preparing" : made ? "Choose another" : now.data ? "Replace it" : "Choose a picture"}</label>
          <input id={id} className="hidden-file" type="file" accept="image/png,image/jpeg,image/webp" disabled={reading || tx.state?.busy} onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
          {problem && <p className="error" role="alert">{problem}</p>}
          {made && (
            <>
              <p className="warning">It is stored on a public network. You can replace or remove it here, but old copies stay in the network's history. Do not use a private photo.</p>
              <label className="consent"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /><span>I may use this picture, and it does not copy the logo of another coin or project.</span></label>
              <button className="primary" disabled={!accepted || tx.state?.busy || network.isError} onClick={save}>{tx.state?.busy ? "Saving" : network.isError ? "Waiting for the network" : "Save picture"}</button>
            </>
          )}
          {!made && now.data && <button className="quiet" disabled={tx.state?.busy || network.isError} onClick={remove}>Remove the picture</button>}
        </>
      )}
      {tx.state && <TxPanel state={tx.state} onClose={tx.reset} />}
    </section>
  );
}
