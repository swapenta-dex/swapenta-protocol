import { join } from "node:path";
import type { NextConfig } from "next";

const root = join(import.meta.dirname, "..");

const config: NextConfig = {
  output: "export", // plain files: no server to run or trust
  turbopack: { root },
  outputFileTracingRoot: root,
};
export default config;
