# Slime Strategies

Trading-bot strategies published as Solana NFTs: build a strategy, backtest it on CoinGecko onchain candles, publish it as a Metaplex Core NFT, and let anyone mint a run of it that paper-trades from that moment on.

Built for the CoinGecko x Superteam **Long Tail** hackathon on Solana (December 2026). Track: **Trading**.

**Built during the hackathon.** All code in this repository was written in the hackathon build window, starting 3 December 2026; the commit history shows it.

> Simulation only: no real orders, no real funds. NFTs are minted on Solana **devnet**.

## What it does

1. **Create** (`/create`): pick one of the trending Solana pools (or paste any pool address), choose a strategy type and tune its rules:
   - **Breakout**: buy a close above the N-bar high, exit on a trailing stop or take profit.
   - **Trend dip**: in an uptrend (price above EMA), buy RSI dips, sell when RSI recovers or on a stop.
   - **Grid**: buy levels below the start price, sell each filled level one step higher.
   - **DCA**: buy a slice every N bars, sell all at a profit target.
2. **Find best settings**: one click tests about 900 settings (every strategy type × timeframe × parameter grid) on the pool's CoinGecko candles and lists the best by leaderboard score; click one to apply it.
3. **Backtest**: up to 1000 candles (15m / 1h / 4h / 1d) of the pool from CoinGecko, with fees and slippage. Shows trades on the chart, the equity curve, return vs buy & hold, max drawdown, win rate.
4. **Publish**: mint the strategy as a Metaplex Core NFT from your wallet, **public** or **private**:
   - **Public**: the rules are encoded in the NFT's metadata URI, so they are on-chain and anyone can re-run the backtest.
   - **Private**: a *verifiable track record without giving the strategy away*. Only a sha256 commitment to the rules (plus the rules sealed with a server key) goes on-chain. The server still backtests and runs the strategy, so its results are public; only the current holder of the NFT can reveal the rules, by signing a message with their wallet. The browser then recomputes `sha256(salt ‖ rules)` and checks it against the commitment minted on-chain, which proves the track record was built with exactly these rules.
5. **Leaderboard** (`/`): every published strategy, found on-chain, ranked by its backtest.
6. **Run** (`/s/<strategy>` → `/r/<run>`): mint a run NFT of any strategy. The run paper-trades from the block time of its mint transaction on live CoinGecko candles, so its result is verifiable by anyone.
7. **My wallet** (`/me`): the connected wallet's strategies (created, and owned from other creators) and its paper runs, with live PnL, read from devnet. Strategy pages tag "Your strategy" / "You have a run".

## Strategy page and leaderboard

- Each strategy page opens with a **Strategy** panel in plain words: market, entry, exit, risk and execution rules, plus the parameters (masked for private strategies), generated from the same rules the engine runs (`src/lib/strategy/describe.ts`).
- **Performance** panel: total return, APR, win rate (won / lost), max drawdown, return vs buy & hold, closed trades, time in market, period.
- **APR** is simple, not compounded: `return % × 365 / days` of the tested period.
- **Leaderboard** (`/`) ranks strategies by `0.35·win rate + 0.4·return + 0.25·(return − buy & hold) − 0.5·max drawdown` (return terms clamped so one pump does not dominate). Strategies with fewer than 3 closed trades are listed last, unranked.

## What's new since Dec 1

Everything in this repository was written in the hackathon window (see the commit history). Highlights by date:

- **Dec 3–4**: strategy engine (4 templates), CoinGecko onchain OHLCV backtests, Metaplex Core strategy and run NFTs on devnet, on-chain gallery, paper-trading runs from the mint block time.
- **Dec 5**: private strategies (commit + sealed rules + holder-only reveal with wallet signature), performance panel (win rate, return, APR, drawdown, trades), leaderboard.
- **Dec 6**: plain-language strategy description on every strategy and run page and in the NFT metadata, neutral trading-terminal design, NFT metadata readable by Solana Explorer (CORS). Major pools first in the pool picker, thin trending pools filtered out; "Find best settings" parameter search. My wallet page, NFT image on strategy pages and in the leaderboard, NFT art in Solana colours.

## Screenshots

![gallery](docs/screenshots/1-gallery.png)

![backtest](docs/screenshots/2-backtest.png)

![strategy nft](docs/screenshots/3-strategy-nft.png)

## How CoinGecko API is used

All calls go through the server (`src/lib/coingecko.ts`), the key never reaches the browser.

| Endpoint | Used for |
|---|---|
| `GET /onchain/networks/solana/pools?sort=h24_volume_usd_desc` | major pools (SOL/USDC, SOL/USDT, …) at the top of the pool picker, filtered by liquidity |
| `GET /onchain/networks/solana/trending_pools` | trending long-tail pools in the pool picker, thin pools filtered out |
| `GET /onchain/networks/solana/pools/{address}` | pool name, DEX, price, liquidity |
| `GET /onchain/networks/solana/pools/{address}/ohlcv/{timeframe}` | candles for backtests and for paper-trading runs |

CoinGecko data is the core of the product: every backtest, every gallery ranking and every run's PnL is computed from it.
Every view that shows it carries a "Data by CoinGecko API" attribution right next to the data, as the hackathon rules require, linked per the [CoinGecko attribution guide](https://brand.coingecko.com/resources/attribution-guide).

## How Solana is used

- Strategies and runs are **Metaplex Core** NFTs on Solana devnet, minted from the user's wallet (Phantom, Solflare, any Wallet Standard wallet).
- A public strategy's rules live in its metadata URI (`/api/meta/s/<encoded rules>`); a private one's URI carries the commitment and the sealed rules (`/api/meta/p/<sha256 commitment>.<sealed>`); a run points to its strategy (`/api/meta/r/<strategy>`).
- Revealing a private strategy needs an ed25519 signature from the wallet that currently owns the NFT (`signMessage`, no transaction); the server checks it against the owner read from the chain.
- The gallery reads all strategies and runs directly from the chain with `getProgramAccounts` on the Core program (filtered by name prefix). No database.
- A run's start time is the block time of its mint transaction, read from the chain.
- The trading pools themselves are Solana DEX pools (Raydium, Orca, Meteora, PumpSwap and others).

## Run locally

```bash
npm install
cp .env.example .env.local   # put your CoinGecko API key in .env.local
npm run dev                  # http://localhost:3000
```

| Variable | Meaning |
|---|---|
| `COINGECKO_API_KEY` | CoinGecko API key (server only) |
| `COINGECKO_API_PLAN` | `demo` or `pro` |
| `STRATEGY_SECRET` | server key that seals private strategies (any long random string). Keep it stable: changing it makes existing private strategies unreadable. If unset, a key is derived from `COINGECKO_API_KEY` |
| `NEXT_PUBLIC_SOLANA_RPC` | optional, defaults to `https://api.devnet.solana.com` |

To mint, switch your wallet to **devnet** and get free devnet SOL at https://faucet.solana.com.

Engine smoke test on live data: `npx tsx scripts/smoke-backtest.mts`.

`.env.local` is git-ignored, and a pre-commit hook (`npm run check:secrets`) blocks commits that contain a key.

## Simulation rules

Spot, long only, $1,000 of paper capital. Market decisions are taken on a candle's close and filled at the next candle's open (no look-ahead). Grid orders are limit orders filled at their level. Every fill pays the strategy's fee + slippage.

Data by [CoinGecko API](https://www.coingecko.com/en/api/).
