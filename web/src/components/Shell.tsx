"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { chain, curve, faucetUrl, isTestnet, native, perpsRules } from "@/lib/network";
import { NetworkNotice } from "./LiveChain";
import { WalletButton, WalletNetwork } from "./Wallet";

const links = [["/swap", "Swap"], ...(perpsRules ? [["/perps", "Perps"]] : []), ["/liquidity", "Liquidity"], ["/pools", "Pools"], ...(curve ? [["/curve", "Curve"]] : []), ["/portfolio", "Portfolio"], ["/analytics", "Analytics"], ["/tokens", "Tokens"]];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname().replace(/\/$/, "");
  const [open, setOpen] = useState(false); // phones only: wider screens always show the links
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !header.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <>
      <header className="top" ref={header}>
        <Link href="/" className="brand" aria-label="Swapenta home"><img src="/mark.webp" alt="" width={42} height={42} /> <span>Swapenta</span></Link>
        <nav id="menu" aria-label="Main" data-open={open || undefined} onClick={(e) => (e.target as Element).closest("a") && setOpen(false)}>
          {links.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>)}
          <Link href="/about" className="phone" aria-current={path === "/about" ? "page" : undefined}>About</Link>
          <Link href="/settings" className="phone" aria-current={path === "/settings" ? "page" : undefined}>Settings</Link>
          {faucetUrl && <a href={faucetUrl} target="_blank" rel="noreferrer" className="phone">Get free test {native.symbol}</a>}
          <a href="https://x.com/Swapenta" target="_blank" rel="noreferrer" className="phone">X (Twitter)</a>
        </nav>
        <div className="top-end">
          <Link href="/settings" className="gear" aria-label="Settings" aria-current={path === "/settings" ? "page" : undefined}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden><path d="M4 7h9m5 0h2M4 17h2m5 0h9" /><circle cx="15.5" cy="7" r="2.5" /><circle cx="8.5" cy="17" r="2.5" /></svg>
          </Link>
          <WalletButton />
          <button ref={toggle} className="menu-toggle" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden><path d={open ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} /></svg>
          </button>
        </div>
      </header>
      <NetworkNotice />
      <WalletNetwork />
      <main>{children}</main>
      <footer>
        <p className="footer-links">
          <Link href="/about">About and roadmap</Link>
          {faucetUrl && <a href={faucetUrl} target="_blank" rel="noreferrer">Get free test {native.symbol}</a>}
          <a href="https://x.com/Swapenta" target="_blank" rel="noreferrer">Follow @Swapenta on X</a>
        </p>
        {isTestnet && <p>Running on {chain.name}. Tokens here have no value.</p>}
        <p>Independent project, not affiliated with QMS Network. The contracts are public but have not had a security audit.</p>
      </footer>
    </>
  );
}
