import type { Address, Chain, Hex } from "viem";
import { appNetworks } from "@repo/lib/networks.mjs";
import testnet from "@repo/config/networks/testnet.json";
import mainnet from "@repo/config/networks/mainnet.json";
import testnetDeployment from "@repo/deployments/testnet.json";
import mainnetDeployment from "@repo/deployments/mainnet.json";
import testnetTokens from "@repo/config/tokens/testnet.json";
import mainnetTokens from "@repo/config/tokens/mainnet.json";
import perpsConfig from "@repo/config/perps.json";
import { perpsRules as readPerps } from "@repo/lib/perps.mjs";
import type { PerpsRules } from "./perps/venue";

type Contracts = { SwapentaFactory: Address; SwapentaRouter: Address; WQMS: Address };
type Kit = { address: Address; deployer: Address; owner: Address; data: Hex };
export type Token = { symbol: string; name: string; decimals: number; address: Address; native?: boolean };

const configs = { testnet, mainnet };
const lists = { testnet: testnetTokens, mainnet: mainnetTokens } as unknown as Record<string, { unit: string | null; kit: Kit | null; tokens: Token[] }>;
const available = appNetworks(configs, { testnet: testnetDeployment, mainnet: mainnetDeployment }) as unknown as {
  key: keyof typeof configs; chain: Chain; contracts: Contracts;
}[];

// Every address and endpoint in the app comes from here. Mainnet appears once its config, approval and deployment exist.
const wanted = process.env.NEXT_PUBLIC_NETWORK ?? "testnet";
const active = available.find((n) => n.key === wanted);
if (!active) throw new Error(`Network "${wanted}" is not enabled and deployed`);

export const chain = active.chain;
export const contracts = active.contracts;
export const isTestnet = configs[active.key].environment !== "mainnet";
/** Null where perps are switched off. The check refuses simulated trading on mainnet, so such a build fails. */
export const perpsRules = readPerps(perpsConfig, active.key, configs[active.key].environment) as unknown as PerpsRules | null;
export const faucetUrl = configs[active.key].faucetUrl;
export const kit = lists[active.key].kit;
export const operators = [configs[active.key].deployer, configs[active.key].treasury].flatMap((a) => (a ? [a.toLowerCase()] : []));
export const multicall3 = chain.contracts?.multicall3?.address;
export const explorerApi = `${chain.blockExplorers!.default.url}/api`;

const { symbol, decimals } = chain.nativeCurrency;
export const native: Token = { symbol, name: `${chain.name} coin`, decimals, address: contracts.WQMS, native: true };
export const tokens: Token[] = [native, ...lists[active.key].tokens];

/** Totals are shown in this token, using pool prices. */
export const unit = tokens.find((t) => t.symbol === lists[active.key].unit);
export const decimalsOf: Record<string, number> = Object.fromEntries(tokens.map((t) => [t.address.toLowerCase(), t.decimals]));

export const tokenAt = (address: string) => tokens.find((t) => t.address.toLowerCase() === address.toLowerCase());
export const tokenBySymbol = (s: string | null) => tokens.find((t) => t.symbol === s);
export const explorer = (kind: "tx" | "address", id: string) => `${chain.blockExplorers!.default.url}/${kind}/${id}`;
