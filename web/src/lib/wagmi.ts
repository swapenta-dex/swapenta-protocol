import { createConfig, fallback, http, injected } from "wagmi";
import { BACKUP_METHODS } from "@repo/lib/networks.mjs";
import { backups, chain } from "./network";

export const config = createConfig({
  chains: [chain],
  connectors: [injected()], // also discovers every installed browser wallet
  transports: {
    // Always in this order. A backup is asked only when the RPC fails, and only for calls that read.
    // Retries are few on purpose: they multiply, and a user should hear about an outage within seconds.
    [chain.id]: fallback([http(undefined, { timeout: 8_000, retryCount: 1 }), ...backups.map((url) => http(url, { timeout: 8_000, retryCount: 1, methods: { include: BACKUP_METHODS } }))], { retryCount: 0 }),
  },
  pollingInterval: 4_000,
  ssr: true,
});
declare module "wagmi" {
  interface Register {
    config: typeof config;
  }
}
