import type { Metadata } from "next";
import { TokenDesk } from "@/components/TokenDesk";

export const metadata: Metadata = { title: "Tokens" };
export default function Page() {
  return <div className="narrow"><TokenDesk /></div>;
}
