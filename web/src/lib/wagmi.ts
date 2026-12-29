import { createConfig, http, injected } from "wagmi";
import { chain } from "./network";

export const config = createConfig({
  chains: [chain],
  connectors: [injected()], // also discovers every installed browser wallet
  transports: { [chain.id]: http(undefined, { retryCount: 2 }) },
  pollingInterval: 4_000,
  ssr: true,
});
declare module "wagmi" {
  interface Register {
    config: typeof config;
  }
}
