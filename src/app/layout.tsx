import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { WalletProviders } from "@/components/WalletProviders";
import { WalletButton } from "@/components/WalletButton";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Slime Strategies",
  description:
    "Trading-bot strategies published as Solana NFTs: mint a strategy, backtest it and run it in paper mode on live CoinGecko prices.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <WalletProviders>
          <header className="border-b border-white/10">
            <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
              <Link href="/" className="text-lg font-semibold">
                🟢 Slime Strategies
              </Link>
              <Link href="/" className="opacity-80 hover:opacity-100">
                Gallery
              </Link>
              <Link href="/create" className="opacity-80 hover:opacity-100">
                Create
              </Link>
              <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs text-amber-300">devnet · paper trading</span>
              <div className="ml-auto">
                <WalletButton />
              </div>
            </nav>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
          <footer className="border-t border-white/10">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs opacity-80">
              <span>Simulation only. Not financial advice. NFTs live on Solana devnet.</span>
              <CoinGeckoAttribution />
            </div>
          </footer>
        </WalletProviders>
      </body>
    </html>
  );
}
