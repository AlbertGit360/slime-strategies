import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { WalletProviders } from "@/components/WalletProviders";
import { WalletButton } from "@/components/WalletButton";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "StratMint · Proof of Strategy",
  description:
    "Trading-bot strategies published as Solana NFTs: mint a strategy, backtest it and run it in paper mode on live CoinGecko prices.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <WalletProviders>
          <header className="border-b border-zinc-800 bg-[#0b0c0e]">
            <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
              <Link href="/" className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-sm bg-emerald-400" aria-hidden />
                <span className="flex flex-col leading-none">
                  <span className="font-semibold tracking-tight">StratMint</span>
                  <span className="mt-0.5 text-[10px] uppercase tracking-[0.18em] text-zinc-500">Proof of Strategy</span>
                </span>
              </Link>
              <Link href="/" className="text-sm text-zinc-400 hover:text-zinc-100">
                Leaderboard
              </Link>
              <Link href="/market" className="text-sm text-zinc-400 hover:text-zinc-100">
                Marketplace
              </Link>
              <Link href="/create" className="text-sm text-zinc-400 hover:text-zinc-100">
                Create
              </Link>
              <Link href="/me" className="text-sm text-zinc-400 hover:text-zinc-100">
                My wallet
              </Link>
              <span className="rounded border border-zinc-700 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                devnet · paper trading
              </span>
              <div className="ml-auto">
                <WalletButton />
              </div>
            </nav>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
          <footer className="border-t border-zinc-800">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-zinc-500">
              <span>Simulation only. Not financial advice. NFTs live on Solana devnet.</span>
            </div>
          </footer>
        </WalletProviders>
      </body>
    </html>
  );
}
