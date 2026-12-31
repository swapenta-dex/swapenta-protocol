import type { Address, Chain, Hex } from "viem";
import { appNetworks } from "@repo/lib/networks.mjs";
import registry from "@/generated/networks.json";
import perpsConfig from "@repo/config/perps.json";
import { perpsRules as readPerps } from "@repo/lib/perps.mjs";
import type { PerpsRules } from "./perps/venue";

type Contracts = { SwapentaTokenCreator?: Address; SwapentaFactory: Address; SwapentaRouter: Address; WQMS: Address };
type Kit = { address: Address; deployer: Address; owner: Address; data: Hex };
export type Token = { symbol: string; name: string; decimals: number; address: Address; native?: boolean; /** Made by a user with Token Creator, and imported on this device. */ created?: boolean };

type Entry = {
  config: { environment: string; faucetUrl: string | null; deployer: string | null; treasury: string | null };
  tokens: { unit: string | null; kit: Kit | null; tokens: Token[] };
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

/** Totals are shown in this token, using pool prices. */
export const unit = tokens.find((t) => t.symbol === list.unit);
export const decimalsOf: Record<string, number> = Object.fromEntries(tokens.map((t) => [t.address.toLowerCase(), t.decimals]));

/**
 * Null until the contract is deployed and recorded. Until then the pages say so and nothing links to them.
 * The variable exists for tests on a local copy of the network. It is never set for a published build.
 */
export const tokenCreator: Address | null = isTestnet ? (contracts.SwapentaTokenCreator ?? (process.env.NEXT_PUBLIC_TOKEN_CREATOR as Address | undefined) ?? null) : null;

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
/** New pools are opened only against these. */
export const partners = [unit, native].flatMap((t) => (t ? [t] : []));

export const tokenAt = (address: string) => tokens.find((t) => t.address.toLowerCase() === address.toLowerCase()) ?? imported.get(address.toLowerCase());
export const tokenBySymbol = (s: string | null) => tokens.find((t) => t.symbol === s);
export const explorer = (kind: "tx" | "address", id: string) => `${chain.blockExplorers!.default.url}/${kind}/${id}`;
