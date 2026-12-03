# Slime Strategies

Trading-bot strategies published as Solana NFTs: mint a strategy, backtest it and run it in paper mode on live CoinGecko prices.

Built for the CoinGecko x Superteam **Long Tail** hackathon on Solana (December 2026).

## Status

Work in progress.

## Role of the CoinGecko API

Live prices for paper trading and historical market data for backtests.

## How it uses Solana

Each strategy is a Metaplex Core NFT on Solana devnet; users mint and run strategies from a Solana wallet.

## Run locally

```bash
npm install
cp .env.example .env.local   # then put your CoinGecko API key in .env.local
npm run dev
```

The CoinGecko key is used only on the server (`src/lib/coingecko.ts`) and is never sent to the browser.
`.env.local` is git-ignored, and a pre-commit hook (`npm run check:secrets`) blocks commits that contain a key.

Data by [CoinGecko API](https://www.coingecko.com/en/api).
