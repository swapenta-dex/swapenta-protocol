import Link from "next/link";
import { Emblem } from "@/components/Emblem";
import { LiveChain, NetworkPill } from "@/components/LiveChain";

export default function Home() {
  return (
    <div className="home">
      <section className="hero">
        <NetworkPill />
        <Emblem />
        <h1>Swaps you can follow until they are final</h1>
        <p className="actions"><Link className="button primary" href="/swap">Start a swap</Link><Link className="button" href="/tokens">Get test tokens</Link></p>
        <LiveChain />
      </section>
      <section className="facts">
        <div><h2>See the cost first</h2><p>Price impact, fee and the least you can receive are shown before your wallet opens. If the price moves past your limit, the swap is cancelled.</p></div>
        <div><h2>No admin pause on withdrawals</h2><p>Our contracts have no admin function that can stop withdrawals. Issuers of outside tokens may still restrict or freeze their own tokens, and that can block withdrawals from a pool that holds them. Each approval covers one trade, not your whole balance.</p></div>
        <div><h2>One fee, split in the open</h2><p>Each pool takes 0.30%. Liquidity providers get 0.25% and 0.05% goes to the Swapenta treasury. The split is fixed in the contract.</p></div>
      </section>
      <section className="next">
        <h2>Building a complete DeFi platform on QMS</h2>
        <p>Swaps, liquidity and token launches work today. Limit orders, pool rewards and lending are among the things we plan to add.</p>
        <p><Link className="button" href="/about">See what works and what is planned</Link></p>
      </section>
    </div>
  );
}
