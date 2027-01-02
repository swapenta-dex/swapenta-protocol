import Link from "next/link";
import "./home.css";
import { Figures } from "@/components/home/Figures";
import { Hero3D } from "@/components/home/Hero3D";
import { NetworkPill } from "@/components/LiveChain";
import { curve } from "@/lib/network";

const places = [
  ["/swap", "swap", "Swap", "Trade test tokens"],
  ["/liquidity", "liquidity", "Liquidity", "Add to a pool or withdraw"],
  ...(curve ? [["/curve", "launch", "Launch", "Tokens on the curve"]] : []),
  ["/pools", "pools", "Pools", "Every open pool"],
  ["/portfolio", "portfolio", "Portfolio", "Your tokens and history"],
  ["/tokens", "tokens", "Test tokens", "Get some to start"],
];

export default function Home() {
  return (
    <div className="home">
      <section className="home-hero">
        <NetworkPill />
        <Hero3D />
        <div className="home-intro">
          <h1>Swapenta</h1>
          <p className="home-lead">Decentralized exchange on QMS Testnet</p>
          <p className="home-sub">Swaps you can follow until they are final.</p>
          <p className="home-actions">
            <Link className="button primary" href="/swap">Swap now</Link>
            <Link className="button" href="/create">Create token</Link>
          </p>
        </div>
      </section>

      <Figures />

      <div className="home-places" role="navigation" aria-label="Parts of Swapenta">
        {places.map(([href, art, name, what]) => (
          <Link key={href} href={href}>
            <img src={`/home/${art}.webp`} alt="" width={224} height={224} loading="lazy" decoding="async" draggable={false} />
            <b>{name}</b>
            <span>{what}</span>
          </Link>
        ))}
      </div>

      <section className="home-launch">
        <div>
          <h2>Launch your token on Swapenta</h2>
          <p>The supply is fixed and you pay only the network fee. At its goal the token moves to a pool, and that liquidity is locked for good.</p>
          <p><Link className="button primary" href="/create">Create token</Link></p>
        </div>
        <img src="/home/coin.webp" alt="" width={560} height={560} loading="lazy" decoding="async" draggable={false} />
      </section>

      <section className="home-facts">
        <div><h2>See the cost first</h2><p>Price impact, fee and the least you can receive are shown before your wallet opens. If the price moves past your limit, the swap is cancelled.</p></div>
        <div><h2>No admin pause on withdrawals</h2><p>Our contracts have no admin function that can stop withdrawals. Issuers of outside tokens may still restrict or freeze their own tokens, and that can block withdrawals from a pool that holds them. Each approval covers one trade, not your whole balance.</p></div>
        <div><h2>One fee, split in the open</h2><p>Each pool takes 0.30%. Liquidity providers get 0.25% and 0.05% goes to the Swapenta treasury. The split is fixed in the contract.</p></div>
      </section>

      <section className="home-next">
        <h2>Building a complete DeFi platform on QMS</h2>
        <p>Swaps, liquidity and token launches work today. Limit orders, pool rewards and lending are among the things we plan to add.</p>
        <p><Link className="button" href="/about">See what works and what is planned</Link></p>
      </section>
    </div>
  );
}
