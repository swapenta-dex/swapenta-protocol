import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/figtree";
import "@fontsource-variable/unbounded";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = {
  title: { default: "Swapenta", template: "%s | Swapenta" },
  description: "Swap tokens and provide liquidity on QMS Testnet, and see when each trade becomes final.",
};
export const viewport: Viewport = { themeColor: "#141439", colorScheme: "dark", viewportFit: "cover" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body><Providers><Shell>{children}</Shell></Providers></body>
    </html>
  );
}
