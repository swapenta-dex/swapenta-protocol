"use client";
import { useEffect, useState } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect } from "wagmi";
import { chain, explorer } from "@/lib/network";
import { explain } from "@/lib/errors";
import { shortAddress } from "@/lib/format";
import { Modal } from "./Modal";

export function useConnected() {
  const { address, isConnected } = useConnection();
  const [mounted, setMounted] = useState(false); // the static page is rendered without a wallet
  useEffect(() => setMounted(true), []);
  return { address: mounted ? address : undefined, connected: mounted && isConnected };
}

export function WalletButton({ wide = false }: { wide?: boolean }) {
  const { address, connected } = useConnected();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={wide ? "primary" : "account"} onClick={() => setOpen(true)}>
        {connected && !wide ? shortAddress(address!) : "Connect wallet"}
      </button>
      {open && (connected ? <Account address={address!} onClose={() => setOpen(false)} /> : <Connect onClose={() => setOpen(false)} />)}
    </>
  );
}

function Connect({ onClose }: { onClose: () => void }) {
  const connectors = useConnectors();
  const { mutateAsync, isPending } = useConnect();
  const [error, setError] = useState("");
  const [here, setHere] = useState<{ found: boolean; link: string } | null>(null);
  useEffect(() => {
    const { host, pathname, search } = window.location;
    setHere({ found: "ethereum" in window, link: `https://metamask.app.link/dapp/${host}${pathname}${search}` });
  }, []);
  // Wallets that announce themselves are listed by name. The generic entry is only a fallback.
  const named = connectors.filter((c) => c.id !== "injected");
  const shown = named.length ? named : here?.found ? connectors : [];

  return (
    <Modal title="Connect wallet" onClose={onClose}>
      {shown.map((connector) => (
        <button
          key={connector.uid}
          className="row-button"
          disabled={isPending}
          onClick={async () => {
            setError("");
            try {
              await mutateAsync({ connector, chainId: chain.id });
              onClose();
            } catch (e) {
              setError(explain(e));
            }
          }}
        >
          {connector.id === "injected" ? "Browser wallet" : connector.name}
        </button>
      ))}
      {here && shown.length === 0 && (
        <>
          <p>This browser has no wallet. On a phone, open Swapenta inside your wallet app.</p>
          <a className="button primary" href={here.link}>Open in MetaMask</a>
          <p className="muted">Using another wallet? Paste this site's address into its built-in browser.</p>
        </>
      )}
      <p className="error" role="alert">{error}</p>
    </Modal>
  );
}

function Account({ address, onClose }: { address: string; onClose: () => void }) {
  const { mutate } = useDisconnect();
  return (
    <Modal title="Your wallet" onClose={onClose}>
      <p className="address">{address}</p>
      <a className="row-button" href={explorer("address", address)} target="_blank" rel="noreferrer">View on explorer</a>
      <button className="row-button" onClick={() => (mutate(), onClose())}>Disconnect</button>
    </Modal>
  );
}
