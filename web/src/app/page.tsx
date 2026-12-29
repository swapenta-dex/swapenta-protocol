import Link from "next/link";
import { Emblem } from "@/components/Emblem";
import { LiveChain } from "@/components/LiveChain";

export default function Home() {
  return (
    <div className="home">
      <section className="hero">
        <Emblem />
        <h1>Swaps you can follow until they are final</h1>
        <p className="actions"><Link className="button primary" href="/swap">Start a swap</Link><Link className="button" href="/tokens">Get test tokens</Link></p>
        <LiveChain />
      </section>
      <section className="facts">
        <div><h2>See the cost first</h2><p>Price impact, fee and the least you can receive are shown before your wallet opens. If the price moves past your limit, the swap is cancelled.</p></div>
        <div><h2>Your tokens stay yours</h2><p>Nobody can pause withdrawals or change the contracts, including the people who built them. Each approval covers one trade, not your whole balance.</p></div>
        <div><h2>One fee, split in the open</h2><p>Each pool takes 0.30%. Liquidity providers get 0.25% and 0.05% goes to the Swapenta treasury. The split is fixed in the contract.</p></div>
      </section>
    </div>
  );
}
