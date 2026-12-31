import type { Metadata } from "next";
import { CreateToken } from "@/components/CreateToken";

export const metadata: Metadata = { title: "Create a test token" };
export default function Page() {
  return <div className="narrow"><CreateToken /></div>;
}
