import type { Metadata } from "next";
import { PerpsDesk } from "@/components/perps/PerpsDesk";
import "./perps.css";

export const metadata: Metadata = { title: "Perps demo" };
export default function Page() {
  return <PerpsDesk />;
}
