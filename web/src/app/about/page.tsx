import type { Metadata } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";
import { NetworkPill } from "@/components/LiveChain";
import { chain, faucetUrl, native } from "@/lib/network";

export const metadata: Metadata = {
  title: "About",
  description: "What Swapenta does on QMS Testnet today, and the plan to grow it into a complete DeFi platform.",
};

const source = "https://github.com/swapenta-dex/swapenta-protocol";

// Keep both lists in step with README.md and ROADMAP.md. An item moves to `today` only when it is live and tested.
type Item = [icon: IconName, name: string, text: string];
const today: [...Item, href: string][] = [
  ["swap", "Swap", "See every cost before you sign.", "/swap"],
  ["drop", "Liquidity", "Share 0.25% of each trade in your pool.", "/liquidity"],
  ["launch", "Token launch", "No free tokens for the creator. Liquidity ends up locked.", "/create"],
  ["chart", "Live charts", "Market cap and trades of tokens launched here.", "/curve"],
  ["final", "Finality", "Know when the network treats your trade as final.", "#finality"],
  ["wallet", "Portfolio", "Balances, pool shares and history.", "/portfolio"],
  ["bars", "Analytics", "Activity read from the network.", "/analytics"],
  ["practice", "Perps practice", "Learn with pretend money. No contracts.", "/perps"],
];

const plan: { title: string; needs: string; items: Item[] }[] = [
  {
    title: "Better trading", needs: "Builds on the pools we have",
    items: [
      ["limit", "Limit orders", "Trade only at the price you choose."],
      ["repeat", "Recurring buys", "Split one purchase over days or weeks."],
      ["chart", "Charts for every pool", "Not only for tokens launched here."],
      ["route", "Best route on QMS", "Compare exchanges and use the better price."],
      ["phone", "More wallets", "Phone wallets through WalletConnect."],
    ],
  },
  {
    title: "Earning and project tools", needs: "Needs new contracts and an outside review",
    items: [
      ["gift", "Pool rewards", "Projects reward their liquidity providers."],
      ["stable", "Stable pools", "Less price impact between equal-value tokens."],
      ["lock", "Liquidity locks", "Lock a pool share until a public date."],
      ["calendar", "Team vesting", "Release team tokens slowly and in public."],
    ],
  },
  {
    title: "Borrowing and leverage", needs: "Needs an independent price source and an audit",
    items: [
      ["lend", "Lending and borrowing", "Ours, or a lending app already on QMS."],
      ["perps", "Perps with contracts", "A testnet pilot with low leverage."],
    ],
  },
  {
    title: "When the network is ready", needs: "Depends on QMS and other parties",
    items: [
      ["bridge", "Test bridge", "Between Sepolia and QMS, run by validators."],
      ["shield", "Quantum-safe accounts", "If QMS opens these signatures to wallets."],
      ["flag", "Mainnet", "Only after QMS mainnet and a finished audit."],
    ],
  },
];

const rules: [IconName, string][] = [
  ["key", "You keep your keys. We never ask for a recovery phrase."],
  ["eye", "Costs and risks are shown before you sign."],
  ["code", "Contracts have no hidden powers, and their source is public."],
  ["tag", "Test prices and unfinished features are labelled."],
];

export default function About() {
  return (
    <article className="about">
      <header>
        <NetworkPill />
        <h1>Building a complete DeFi platform on QMS</h1>
        <p className="lead">Swapenta is a decentralized exchange and token launchpad on {chain.name}. Your own wallet signs every action, and your tokens stay under your control.</p>
      </header>

      <section>
        <h2>Live today</h2>
        <ul className="tiles">{today.map(([icon, name, text, href]) => <li key={name}><Link href={href}><Icon name={icon} /><b>{name}</b><span>{text}</span></Link></li>)}</ul>
      </section>

      <section>
        <h2>The plan</h2>
        <p>Not built yet, apart from early work on wallets and the perps practice screen. This is a plan and not a promise. Each step is tested before the next one starts.</p>
        <ol className="stages">{plan.map((stage) => (
          <li key={stage.title}>
            <h3>{stage.title}</h3>
            <p>{stage.needs}</p>
            <ul>{stage.items.map(([icon, name, text]) => <li key={name}><Icon name={icon} /><div><b>{name}</b><span>{text}</span></div></li>)}</ul>
          </li>
        ))}</ol>
      </section>

      <section id="finality">
        <h2>Finality you can trust</h2>
        <p>Most chains ask you to wait for confirmations and hope a block is not replaced. QMS instead marks a block as final; under its rules a finalized block is not rolled back, even by an attacker with more mining power. On testnet the finalizer set that provides this is run by QMS Network (below).</p>
        <ul className="rules">
          <li><Icon name="final" /><span>Every swap is followed until it is final, not just included.</span></li>
          <li><Icon name="shield" /><span>Finality is signed with a post-quantum signature (ML-DSA-44) alongside Ed25519, so it holds even against a quantum computer.</span></li>
          <li><Icon name="eye" /><span>On testnet the finalizer set is run by QMS Network, not yet by open staking. We show you finality from the network itself, and label what is still test-stage.</span></li>
        </ul>
      </section>

      <section>
        <h2>What stays the same</h2>
        <ul className="rules">{rules.map(([icon, text]) => <li key={text}><Icon name={icon} /><span>{text}</span></li>)}</ul>
      </section>

      <section className="caution">
        <h2>Before you use it</h2>
        <p>Swapenta runs on a test network only and has not had an independent security audit. Do not use it with real funds. There is no Swapenta token, and no reward or airdrop is promised.</p>
      </section>

      <section>
        <h2>Try it or talk to us</h2>
        <p>Make a swap with free test {native.symbol} and tell us what stopped you.</p>
        <p className="about-actions">
          <Link className="button" href="/swap">Start a swap</Link>
          {faucetUrl && <a className="button" href={faucetUrl} target="_blank" rel="noreferrer">Get free test {native.symbol}</a>}
        </p>
        <p className="about-links">
          <a href={source} target="_blank" rel="noreferrer">Source code</a>
          <a href="https://x.com/Swapenta" target="_blank" rel="noreferrer">@Swapenta on X</a>
          <a href="mailto:contact@swapenta.com">contact@swapenta.com</a>
        </p>
      </section>
    </article>
  );
}
