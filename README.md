# StratMint

*Proof of Strategy.*

**A marketplace of trading strategies built on CoinGecko API data.** Traders build a strategy, backtest it on CoinGecko onchain candles, mint it as a Solana NFT and sell licences to it at their own price and supply, or give them away for free. Buyers search the marketplace by token, APR, win rate or drawdown and buy a licence in one transaction that pays the author directly. Anyone can start a paper-trading run of a strategy that is tracked from the block it was minted in, so every track record is verifiable.

Built for the CoinGecko x Superteam **Long Tail** hackathon on Solana (December 2026). Track: **Trading**.

**Live (Solana devnet): https://stratmint-sol.vercel.app**

**Built during the hackathon.** All code in this repository was written in the hackathon build window, starting 3 December 2026; the commit history shows it.

> Simulation only: no real orders, no real funds. NFTs are minted on Solana **devnet**.

## What it does

**Seller**

1. **Create** (`/create`): pick a pool (major Solana pools such as SOL/USDC first, then trending long-tail pools with thin ones filtered out), a **backtest period** (30 days, 90 days, 1 year, 2 years or Max; a younger pool is tested from its first candle) and a strategy type:
   - templates **Breakout**, **Trend dip**, **Grid**, **DCA** with tunable parameters;
   - **Custom**: a rule builder. Entry and exit are up to 4 conditions each, combined with AND / OR: RSI level, price vs EMA/SMA, EMA/SMA cross, breakout of the N-candle high or low, volume spike, price change over N candles. Plus stop loss, take profit and trailing stop.
2. **Find best settings**: tests up to ~1,100 settings (every template × each timeframe that fits the period × a parameter grid) on the pool's CoinGecko candles. It is an **out-of-sample** search: settings are picked on the first ⅔ of the period and ranked by the last ⅓, which the pick never saw, and each result shows both (fit / test). Free: 1 search per day and the top result; a **Pro Pass** NFT (0.1 devnet SOL) unlocks unlimited searches and every result.
3. **Backtest** with fees and slippage: trades on the chart, equity curve, return vs buy & hold, APR, win rate, max drawdown.
4. **Mint** the strategy as a Metaplex Core NFT, **public** (rules in the metadata URI) or **private** (only a sha256 commitment on-chain; see below), and choose its licences: **not for sale**, **free** (one per wallet, for promo or small strategies) or **paid** at a price and supply. The **mint fee** scales with the data the strategy uses (candles in its period, custom conditions) plus 2% of the asking price, and is paid in the same transaction.

**Buyer**

5. **Marketplace** (`/market`): every strategy with its backtest, filtered by token or name, type, min APR, min win rate, max drawdown; sorted by score, APR, return or price.
6. **Buy**: one transaction in which the buyer pays the holder and the NFT moves to the buyer (details below). A private strategy's rules unlock for the new holder through Reveal.
7. **Run** (`/s/<strategy>` → `/r/<run>`): mint a run NFT of any strategy. It paper-trades from the block time of its mint on live CoinGecko candles.
8. **My wallet** (`/me`): Created, Listed (with Remove from sale), Runs (live PnL, whose strategy) and Purchased.

**Honest backtests.** Results carry warnings where a number could mislead: no stop loss (so the win rate counts winners only), a position still open at the end (with its unrealised result), or most of the profit from the 3 best trades. The leaderboard counts an open position in the win rate, so a strategy that never sells at a loss cannot show 100%.

**NFT images from the strategy itself.** Every strategy, licence and run NFT shows the strategy's own equity curve over the pool's price, its trades and headline numbers, drawn from its backtest. The backtest behind the image ends at the mint time, so an NFT keeps the track record it was minted with.

**Private strategies.** A verifiable track record without giving the strategy away. The metadata URI carries `sha256(salt ‖ rules)` and the rules sealed with a server key. The server backtests and runs the strategy, so its results are public; only the current holder can reveal the rules, by signing a message with their wallet, and the browser checks them against the commitment minted on-chain.

## Strategy page and leaderboard

- Each strategy page opens with a **Strategy** panel in plain words: market, entry, exit, risk and execution rules, plus the parameters (masked for private strategies), generated from the same rules the engine runs (`src/lib/strategy/describe.ts`).
- **Performance** panel: total return, APR, win rate (won / lost), max drawdown, return vs buy & hold, closed trades, time in market, period.
- **APR** is simple, not compounded: `return % × 365 / days` of the tested period.
- **Leaderboard** (`/`) has a search (name, token, pool, DEX), a filter by strategy type and a list or grid view. It ranks strategies by `0.35·win rate + 0.4·return + 0.25·(return − buy & hold) − 0.5·max drawdown` (return terms clamped so one pump does not dominate). Strategies with fewer than 3 closed trades are listed last, unranked.

## What's new since Dec 1

Everything in this repository was written in the hackathon window (see the commit history). Highlights by date:

- **Dec 10**: showcase of demo strategies minted on devnet, roadmap on the home page (StratMint Terminal), chain reads that survive devnet rate limits.
- **Dec 9**: new home page (animated logo with the strategy types in orbit; leaderboard search, type filter, list / grid view), Pro Pass applies only to the wallet that unlocked it.
- **Dec 8**: honest backtests (stop loss for DCA, warnings, open position in the win rate, out-of-sample Find best settings), NFT images drawn from each strategy's curve and frozen at mint, free licences, vector logo, CoinGecko attribution with its logo in the footer.
- **Dec 3–4**: strategy engine (4 templates), CoinGecko onchain OHLCV backtests, Metaplex Core strategy and run NFTs on devnet, on-chain gallery, paper-trading runs from the mint block time.
- **Dec 5**: private strategies (commit + sealed rules + holder-only reveal with wallet signature), performance panel (win rate, return, APR, drawdown, trades), leaderboard.
- **Dec 7 (rename)**: the project is now StratMint, *Proof of Strategy*. New NFTs use the `StratMint:` / `StratLic:` / `StratRun:` / `StratPass:` name prefixes; everything minted before keeps working (the app reads the old prefixes too, and the server keys are unchanged). Pool search by ticker, name or address.
- **Dec 6 (resale)**: a secondary market on devnet. Holders resell licences and original strategy NFTs at their own price; each resale is one transaction that pays the seller, a 5% royalty to the author and a 2% marketplace fee. The rights to sell licences and receive their payments move with the original NFT. Licence floor and original price on the marketplace, Sell / Cancel sale / Edit licences in My wallet and on strategy pages.
- **Dec 6 (licences)**: a strategy is sold as licences, not as a one-of-one NFT. The author keeps the original and sets the licence price and supply (or unlimited); each buyer mints a licence NFT and pays the author in the same transaction; private rules unlock for licence holders; sold / supply on the marketplace, Stop selling in My wallet.
- **Dec 6 (marketplace)**: listing at mint (Transfer Delegate + price attribute), one-transaction buy co-signed by the marketplace key, Marketplace page with filters, Listed / Purchased in My wallet, mint fee by data complexity + listing fee, backtest periods up to Max with paged CoinGecko history, Custom rule-builder strategies, Find best settings gated by a Pro Pass NFT.
- **Dec 6**: plain-language strategy description on every strategy and run page and in the NFT metadata, neutral trading-terminal design, NFT metadata readable by Solana Explorer (CORS). Major pools first in the pool picker, thin trending pools filtered out; "Find best settings" parameter search. My wallet page, NFT image on strategy pages and in the leaderboard, NFT art in Solana colours.

## Screenshots

Live: **https://stratmint-sol.vercel.app** (Solana devnet).

![home](docs/screenshots/1-home.png)

![strategy page](docs/screenshots/2-strategy.png)

![marketplace](docs/screenshots/3-market.png)

![private strategy](docs/screenshots/4-private.png)

NFT images are drawn from each strategy's own backtest (strategy, private strategy, licence):

![nft images](docs/screenshots/5-nft.png)

## How CoinGecko API is used

All calls go through the server (`src/lib/coingecko.ts`), the key never reaches the browser.

| Endpoint | Used for |
|---|---|
| `GET /onchain/networks/solana/pools?sort=h24_volume_usd_desc` | major pools (SOL/USDC, SOL/USDT, …) at the top of the pool picker, filtered by liquidity |
| `GET /onchain/networks/solana/trending_pools` | trending long-tail pools in the pool picker, thin pools filtered out |
| `GET /onchain/search/pools?network=solana` | pool search by ticker, token name or address in the pool picker |
| `GET /onchain/networks/solana/pools/{address}` | pool name, DEX, price, liquidity |
| `GET /onchain/networks/solana/pools/{address}/ohlcv/{timeframe}` | candles for backtests, Find best settings, runs and NFT images; paged back with `before_timestamp` for long periods (up to 9,000 candles per backtest) |

CoinGecko data is the core of the product: every backtest, every gallery ranking and every run's PnL is computed from it.
Every page carries a "Data by CoinGecko API" attribution with the CoinGecko logo in the site footer, as the hackathon rules require, linked per the [CoinGecko attribution guide](https://brand.coingecko.com/resources/attribution-guide).

## How Solana is used

- Strategies and runs are **Metaplex Core** NFTs on Solana devnet, minted from the user's wallet (Phantom, Solflare, any Wallet Standard wallet).
- A public strategy's rules live in its metadata URI (`/api/meta/s/<encoded rules>`); a private one's URI carries the commitment and the sealed rules (`/api/meta/p/<sha256 commitment>.<sealed>`); a run points to its strategy (`/api/meta/r/<strategy>`).
- Revealing a private strategy needs an ed25519 signature from the wallet that currently owns the NFT (`signMessage`, no transaction); the server checks it against the owner read from the chain.
- The gallery reads all strategies and runs directly from the chain with `getProgramAccounts` on the Core program (filtered by name prefix: `StratMint:` strategies, `StratRun:` runs, `StratLic:` licences, `StratPass:` passes; assets minted before the rename to StratMint keep their original prefixes on-chain, and the app reads those too). No database.
- A run's start time is the block time of its mint transaction, read from the chain.
- The trading pools themselves are Solana DEX pools (Raydium, Orca, Meteora, PumpSwap and others).
- **Licences without a custom program.** A strategy for sale has an `Attributes` plugin with `price_sol` and `supply` (0 = unlimited), set by the author at mint; `price_sol` = `free` gives licences away (one per wallet, within the supply, and the sale transaction then has no payment). A sale is one transaction built by the server (`/api/market/license`): a System Program transfer of the price from the buyer to the holder of the original, then a Core `create` of a `StratLic:` licence asset owned by the buyer, whose update authority is the marketplace key. Only the server can sign that, so a licence is valid only if its update authority is the marketplace key, and the server enforces the price and the supply. The buyer signs and sends the transaction, so the payment and the licence succeed or fail together. New strategies set the marketplace key as the authority of their `Attributes` plugin, so the server can change the price and supply (`/api/market/terms`, price 0 stops sales) for whoever holds the original at the moment: the licence business moves with the NFT. Revealing private rules accepts a signature from the holder of the original or of a licence.
- **Resale.** Any holder of an original or a licence can put it on sale (`/api/market/list`): the holder makes the marketplace key the asset's `TransferDelegate` and the price is written to its `resale_sol` attribute, in one transaction the holder signs. Nothing moves into escrow. A purchase (`/api/market/buy`) is one transaction: System Program transfers of the price to the seller, 5% to the author and 2% to the marketplace, then a Core `transfer` signed by the marketplace key as delegate. Core resets the delegate on transfer, so a sold NFT leaves the market; the holder can cancel a sale by revoking the delegate.
- **One-of-one listings (legacy).** A listed strategy has two Core plugins set at mint: `TransferDelegate` with the marketplace key as authority, and `Attributes` with `price_sol`. A sale is one transaction built by the server (`/api/market/buy`): a System Program transfer of the price from the buyer to the current holder, then a Core `transfer` of the NFT signed by the marketplace key as delegate. The server signs only its part; the buyer signs and sends it, so the payment and the transfer succeed or fail together. Core resets the delegate on transfer, so a sold strategy is no longer listed. The holder can remove a listing by revoking the delegate.
- **Fees** (mint fee, listing fee, Pro Pass) are SOL transfers to the marketplace key inside the mint transaction. A Pro Pass is checked on-chain: the wallet must hold a `StratPass:` asset whose mint transaction paid the pass price. The Pro session is tied to the wallet that signed it and applies only while that wallet is connected.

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
| `MARKET_SECRET` | optional; seed of the marketplace key (Transfer Delegate and fee address). Falls back to `STRATEGY_SECRET`, then to `COINGECKO_API_KEY`. Keep it stable: listed strategies point to this key |
| `NEXT_PUBLIC_SOLANA_RPC` | optional, defaults to `https://api.devnet.solana.com` |

To mint, switch your wallet to **devnet** and get free devnet SOL at https://faucet.solana.com.

Engine smoke test on live data: `npx tsx scripts/smoke-backtest.mts`.

`.env.local` is git-ignored, and a pre-commit hook (`npm run check:secrets`) blocks commits that contain a key.

## Roadmap

- **StratMint Terminal**: run a strategy you hold a licence for with real funds. The terminal reads the licence NFT from your wallet, follows the same rules as the paper run and trades through Jupiter swaps from your own wallet.
- **Data agent paying with x402**: an agent that buys CoinGecko API calls per request with USDC on Solana (x402), so data costs are paid per backtest instead of by a subscription, and mint fees fund it directly.
- **API for buyers**: signals of a purchased strategy over an authenticated API, for use on the buyer's own site or bot.
- **Mainnet and other marketplaces**: launch on mainnet with the Core `Royalties` plugin on originals and licences, so they trade on OpenSea, Magic Eden and Tensor with the author's royalty enforced on-chain.

## Simulation rules

Spot, long only, $1,000 of paper capital. Market decisions are taken on a candle's close and filled at the next candle's open (no look-ahead). Grid orders are limit orders filled at their level. Every fill pays the strategy's fee + slippage.

Data by [CoinGecko API](https://www.coingecko.com/en/api/).
