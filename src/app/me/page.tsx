import type { Metadata } from "next";
import { MyWallet } from "./MyWallet";

export const metadata: Metadata = { title: "My wallet · StratMint" };

export default function MePage() {
  return <MyWallet />;
}
