import type { Metadata } from "next";
import Link from "next/link";
import { NetworkPill } from "@/components/LiveChain";
import { chain, faucetUrl, native } from "@/lib/network";

export const metadata: Metadata = {
  title: "About",
  description: "What Swapenta does on QMS Testnet today, and the plan to grow it into a complete DeFi platform.",
};

const source = "https://github.com/swapenta-dex/swapenta-protocol";

// Keep both lists in step with README.md and ROADMAP.md. An item moves to `today` only when it is live and tested.
const today: [string, string, string?][] = [
  ["Swap", "Trade one token for another, through up to three pools. You see the fee, the price impact and the least you can receive before you sign.", "/swap"],
  ["Finality tracking", "Follow each trade until the network can no longer reverse it, instead of being told it is done too early."],
  ["Liquidity", "Add two tokens to a pool and earn 0.25% of every trade in it, shared by your part of the pool.", "/liquidity"],
  ["Token launch", "Create a token without writing code. It starts on a curve, its creator gets none for free, and at its goal it moves to a pool with its liquidity locked for good.", "/create"],
  ["Live charts", "Market cap, candles and the latest trades of every token launched on a curve, before and after it moves to its pool.", "/curve"],
  ["Portfolio and history", "Your balances, your pool shares and your past transactions in one place.", "/portfolio"],
  ["Analytics", "Pools and trading activity, read from the network itself.", "/analytics"],
  ["Perps practice", "Learn how leveraged trading works with pretend money. It has no contracts, so nothing can be won or lost.", "/perps"],
];

const plan: { title: string; intro: string; items: [string, string][] }[] = [
  {
    title: "First: better trading",
    intro: "These build on the pools that already exist and need no outside price.",
    items: [
      ["Limit orders", "Choose your price. The trade happens only if the market reaches it."],
      ["Recurring buys", "Split one purchase into smaller ones over days or weeks."],
      ["Charts for every pool", "The same live chart for all tokens, not only those launched here."],
      ["Best route on QMS", "Compare prices with other exchanges on the network and use the better one."],
      ["More wallets", "Connect phone wallets with WalletConnect, and test each wallet before we list it."],
    ],
  },
  {
    title: "Next: earning and tools for projects",
    intro: "These need new contracts, reviewed by someone who did not write them.",
    items: [
      ["Pool rewards", "A project can reward the people who provide liquidity for its token, from its own supply."],
      ["Stable pools", "Lower price impact between tokens that should have the same value."],
      ["Liquidity locks", "Anyone can lock their pool share until a date that everyone can check."],
      ["Team vesting", "Release a team's tokens slowly, on a public schedule that cannot be changed."],
    ],
  },
  {
    title: "Later: borrowing and leverage",
    intro: "These start only with an independent price source on QMS. A pool's own price can be moved by one large trade, so it is not safe for loans.",
    items: [
      ["Lending and borrowing", "Earn from tokens you lend, or borrow against tokens you keep. We may connect to a lending app already on QMS instead of building another."],
      ["Perps with contracts", "A testnet pilot with test tokens and low leverage, separate from the swap pools."],
    ],
  },
  {
    title: "When the network is ready",
    intro: "These depend on QMS or on other parties, so we cannot set their timing.",
    items: [
      ["Test bridge", "Move test tokens between Sepolia and QMS. It would rely on a group of validators, and the app would say so."],
      ["Quantum-safe accounts", "Support post-quantum signatures for users if QMS makes them available to wallets and apps."],
      ["Mainnet", "Only after QMS mainnet opens, an independent audit is complete and its findings are fixed."],
    ],
  },
];

export default function About() {
  return (
    <article className="about">
      <header>
        <NetworkPill />
        <h1>Building a complete DeFi platform on QMS</h1>
        <p className="lead">Swapenta is a decentralized exchange and token launchpad on {chain.name}. You can already swap, provide liquidity and launch a token. The plan is to add the other things people need from DeFi, so they can do them in one place and keep control of their own tokens.</p>
      </header>

      <section>
        <h2>How it works</h2>
        <p>You connect your own wallet, and it signs every action. Swapenta has no accounts and never holds your keys. Trades go straight to contracts on the network, and their code is public.</p>
        <p>Each pool takes 0.30% of a trade: 0.25% goes to the people who provide its liquidity and 0.05% to the Swapenta treasury. The contract fixes this split, and nobody can change it.</p>
      </section>

      <section>
        <h2>What you can use today</h2>
        <p>All of this is live on {chain.name}, with tokens that have no value.</p>
        <dl>{today.map(([name, text, href]) => <div key={name}><dt>{href ? <Link href={href}>{name}</Link> : name}</dt><dd>{text}</dd></div>)}</dl>
      </section>

      <section>
        <h2>What we plan to build</h2>
        <p>Nothing in this part exists yet, apart from first work on wallet support and the perps practice screen. It is a plan and not a promise. Each step is built, tested and documented before the next one starts.</p>
        {plan.map((stage) => (
          <div key={stage.title} className="stage">
            <h3>{stage.title}</h3>
            <p>{stage.intro}</p>
            <dl>{stage.items.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
          </div>
        ))}
      </section>

      <section>
        <h2>What stays the same</h2>
        <ul>
          <li>You keep your keys. We never ask for a recovery phrase.</li>
          <li>Costs and risks are shown before you sign.</li>
          <li>Contracts have no hidden powers, and their source is public.</li>
          <li>Test prices and unfinished features are labelled as what they are.</li>
        </ul>
      </section>

      <section>
        <h2>Before you use it</h2>
        <p>Swapenta runs on a test network only and has not had an independent security audit. Do not use it with real funds. There is no Swapenta token, and no reward or airdrop is promised.</p>
      </section>

      <section>
        <h2>Try it or talk to us</h2>
        <p>Get free test {native.symbol}, make a swap and tell us what stopped you. Reports from testers decide what we fix first.</p>
        <p className="about-links">
          {faucetUrl && <a href={faucetUrl} target="_blank" rel="noreferrer">Get free test {native.symbol}</a>}
          <Link href="/swap">Start a swap</Link>
          <a href={source} target="_blank" rel="noreferrer">Source code</a>
          <a href="https://x.com/Swapenta" target="_blank" rel="noreferrer">@Swapenta on X</a>
          <a href="mailto:contact@swapenta.com">contact@swapenta.com</a>
        </p>
      </section>
    </article>
  );
}
