import type { Metadata } from "next";
import { SettingsPanel } from "@/components/SettingsPanel";

export const metadata: Metadata = { title: "Settings" };
export default function Page() {
  return <div className="narrow"><SettingsPanel /></div>;
}
