import type { Address, Chain, Hex } from "viem";
import { appNetworks } from "@repo/lib/networks.mjs";
import registry from "@/generated/networks.json";
import perpsConfig from "@repo/config/perps.json";
import { perpsRules as readPerps } from "@repo/lib/perps.mjs";
import type { PerpsRules } from "./perps/venue";

type Contracts = { SwapentaTokenCreator?: Address; SwapentaCurve?: Address; SwapentaTokenPictures?: Address; SwapentaFactory: Address; SwapentaRouter: Address; WQMS: Address };
type Kit = { address: Address; deployer: Address; owner: Address; data: Hex };
export type Token = { symbol: string; name: string; decimals: number; address: Address; native?: boolean; /** Made by a user with Token Creator, and imported on this device. */ created?: boolean;
  /** Which of the two separate markets it trades in. See lib/markets.mjs. */ market?: Market; /** An old token: its pools stay, and it gets no new ones. */ retired?: boolean;
  /** For tokens that Swapenta did not make: the wallet that can mint them without limit. */ issuer?: Address };
export type Market = "new" | "old";

type Entry = {
  config: { environment: string; faucetUrl: string | null; deployer: string | null; treasury: string | null };
  tokens: { units: Partial<Record<Market, string>>; kit: Kit | null; tokens: Token[] };
};
const entries = registry as unknown as Record<string, Entry>;
const pick = <K extends string>(part: K) => Object.fromEntries(Object.entries(registry).map(([key, entry]) => [key, (entry as Record<string, unknown>)[part]]));
const available = appNetworks(pick("config"), pick("deployment")) as unknown as { key: string; chain: Chain; backups: string[]; contracts: Contracts }[];

// Every address and endpoint in the app comes from the registry in config/. One build serves one network for now.
const wanted = process.env.NEXT_PUBLIC_NETWORK ?? "testnet";
const active = available.find((n) => n.key === wanted);
if (!active) throw new Error(`Network "${wanted}" is not enabled and deployed`);
const { config, tokens: list } = entries[active.key];

export const chain = active.chain;
export const contracts = active.contracts;
/** Addresses that can still answer balances and prices when the network's RPC does not. */
export const backups = active.backups;
export const isTestnet = config.environment !== "mainnet";
/** Null where perps are switched off. The check refuses simulated trading on mainnet, so such a build fails. */
export const perpsRules = readPerps(perpsConfig, active.key, config.environment) as unknown as PerpsRules | null;
export const faucetUrl = config.faucetUrl;
export const kit = list.kit;
export const operators = [config.deployer, config.treasury].flatMap((a) => (a ? [a.toLowerCase()] : []));
export const multicall3 = chain.contracts?.multicall3?.address;
export const explorerApi = `${chain.blockExplorers!.default.url}/api`;

const { symbol, decimals } = chain.nativeCurrency;
export const native: Token = { symbol, name: `${chain.name} coin`, decimals, address: contracts.WQMS, native: true };
export const tokens: Token[] = [native, ...list.tokens];

/** Each market counts in its own token, from its own pools. The two are never added together. */
export const unitOf: Record<Market, Token | undefined> = { new: tokens.find((t) => t.symbol === list.units.new), old: tokens.find((t) => t.symbol === list.units.old) };
export const unit = unitOf.old;
export const decimalsOf: Record<string, number> = Object.fromEntries(tokens.map((t) => [t.address.toLowerCase(), t.decimals]));

/**
 * The bonding curve, which creates tokens and sells them first. Null until it is deployed and recorded, and then the page says so.
 * The variables exist for tests on a local copy of the network. They are never set for a published build.
 */
export const curve: Address | null = isTestnet ? (contracts.SwapentaCurve ?? (process.env.NEXT_PUBLIC_CURVE as Address | undefined) ?? null) : null;
/** Every contract whose tokens the app accepts. Tokens from the first version stay usable. */
export const tokenCreators: Address[] = isTestnet ? [curve, contracts.SwapentaTokenCreator].flatMap((a) => (a ? [a] : [])) : [];

/** Null until its contract is deployed and recorded, like the one above. Created tokens then show their first letter. */
export const tokenPictures: Address | null = tokenCreators.length ? (contracts.SwapentaTokenPictures ?? (process.env.NEXT_PUBLIC_TOKEN_PICTURES as Address | undefined) ?? null) : null;

const imported = new Map<string, Token>();
/** Lets the rest of the app name an imported token. Listed tokens can never be replaced. */
export function register(token: Token) {
  const key = token.address.toLowerCase();
  if (tokens.some((t) => t.address.toLowerCase() === key)) return;
  imported.set(key, token);
  decimalsOf[key] = token.decimals;
}
export const isCreated = (address: string) => imported.has(address.toLowerCase());
/** What a token is called in balances and links. Created tokens can share a symbol, so they go by address. */
export const idOf = (token: Token) => (token.created ? token.address.toLowerCase() : token.symbol);
/** Created tokens pair only with these. */
export const partners = [unit, native].flatMap((t) => (t ? [t] : []));

export const tokenAt = (address: string) => tokens.find((t) => t.address.toLowerCase() === address.toLowerCase()) ?? imported.get(address.toLowerCase());
export const tokenBySymbol = (s: string | null) => tokens.find((t) => t.symbol === s);
export const explorer = (kind: "tx" | "address" | "block", id: string | number) => `${chain.blockExplorers!.default.url}/${kind}/${id}`;
