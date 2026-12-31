"use client";
import { useEffect, useState } from "react";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { walletApps, walletIcon, walletName } from "@repo/lib/wallets.mjs";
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
  const [here, setHere] = useState<{ found: boolean; phone: boolean; url: string } | null>(null);
  useEffect(() => {
    const { origin, pathname, search } = window.location;
    setHere({ found: "ethereum" in window, phone: window.matchMedia("(pointer: coarse)").matches, url: origin + pathname + search });
  }, []);
  // Wallets that announce themselves are listed by name. The generic entry is only a fallback.
  const named = connectors.filter((c) => c.id !== "injected");
  const shown = named.length ? named : here?.found ? connectors : [];

  return (
    <Modal title="Connect wallet" onClose={onClose}>
      {shown.map((connector) => {
        const icon = walletIcon(connector.icon);
        return (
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
            {icon && <img src={icon} alt="" width={28} height={28} />}
            {connector.id === "injected" ? "Browser wallet" : walletName(connector.name)}
          </button>
        );
      })}
      {here && shown.length === 0 && (here.phone ? (
        <>
          <p>This browser has no wallet. Open Swapenta inside your wallet app:</p>
          {walletApps.map((app) => (
            <a key={app.name} className="row-button" href={app.link(here.url)}><span className="grow">{app.name}</span>{!app.tested && <small>Not tested yet</small>}</a>
          ))}
          <p>Using another wallet? Copy this address into its built-in browser.</p>
          <Copy label="Copy address" value={here.url} />
        </>
      ) : <p>This browser has no wallet. Install a wallet extension for it, then reload this page. On a phone, open Swapenta inside your wallet app.</p>)}
      <p className="error" role="alert">{error}</p>
    </Modal>
  );
}

function Copy({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState<boolean | null>(null);
  const copy = () => navigator.clipboard.writeText(value).then(() => setDone(true), () => setDone(false));
  return <button className="row-button" onClick={copy} aria-live="polite">{done ? "Copied" : done === false ? "Copying was blocked" : label}</button>;
}

/** Wallets may connect while on another network, for example when the user declines to add ours. */
export function WalletNetwork() {
  const { connected } = useConnected();
  const { chainId } = useConnection();
  const { mutateAsync, isPending } = useSwitchChain();
  const [help, setHelp] = useState(false);
  if (!connected || chainId === chain.id) return null;
  const details = [["Network name", chain.name], ["RPC address", chain.rpcUrls.default.http[0]], ["Chain ID", String(chain.id)], ["Currency symbol", chain.nativeCurrency.symbol], ["Explorer", chain.blockExplorers!.default.url]];
  return (
    <div className="notice" role="status">
      <p>Your wallet is on another network. Swapenta works only on {chain.name}, and nothing can be sent until you switch.</p>
      <p className="notice-actions">
        <button className="button" disabled={isPending} onClick={() => mutateAsync({ chainId: chain.id }).catch(() => setHelp(true))}>{isPending ? "Check your wallet" : `Switch to ${chain.name}`}</button>
        <button className="quiet" onClick={() => setHelp(true)}>Add it by hand</button>
      </p>
      {help && (
        <Modal title={`Add ${chain.name}`} onClose={() => setHelp(false)}>
          <p>If your wallet did not switch, open its network settings, choose to add a custom network, and enter these. Tap a line to copy it.</p>
          {details.map(([label, value]) => <Detail key={label} label={label} value={value} />)}
        </Modal>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button className="row-button detail" onClick={() => navigator.clipboard.writeText(value).then(() => setDone(true), () => {})}>
      <small>{label}{done && ", copied"}</small><span>{value}</span>
    </button>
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
