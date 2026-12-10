import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getStrategy, listLicenses, listRuns } from "@/lib/solana/registry";
import { explorerAddress } from "@/lib/solana/config";
import { simulate } from "@/lib/simulate";
import { templateById } from "@/lib/strategy/templates";
import { PriceChart } from "@/components/PriceChart";
import { fmtPrice, fmtUsd } from "@/components/Stats";
import { StatCard } from "@/components/StatCard";
import { StrategyRules } from "@/components/StrategyRules";
import { RevealButton } from "@/components/RevealButton";
import { TradeList } from "@/components/TradeList";
import { RunButton } from "@/components/RunButton";
import { YouBadge } from "@/components/YouBadge";
import { BuyButton } from "@/components/BuyButton";
import { SellControl } from "@/components/SellControl";
import { LicenseTerms } from "@/components/LicenseTerms";
import { fmtLicence, fmtSol, RESALE_FEE_PCT, ROYALTY_PCT } from "@/lib/market/config";
import { PERIOD_LABEL } from "@/lib/strategy/types";

export default function StrategyPage(props: PageProps<"/s/[address]">) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Reading the strategy NFT from Solana…</p>}>
      <Strategy params={props.params} />
    </Suspense>
  );
}

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

async function Strategy({ params }: { params: PageProps<"/s/[address]">["params"] }) {
  const { address } = await params;
  const asset = await getStrategy(address);
  if (!asset) notFound();
  const s = asset.strategy;
  const t = templateById(s.template)!;
  const [sim, runs, licenses] = await Promise.all([
    simulate(s).catch(() => null),
    listRuns().catch(() => []),
    listLicenses().catch(() => []),
  ]);
  const ofThis = licenses.filter((l) => l.strategyAddress === address);
  const licensees = ofThis.map((l) => l.owner);
  const resale = ofThis.filter((l) => l.sale).sort((a, b) => a.sale!.priceSol - b.sale!.priceSol);
  const sold = licensees.length;
  const myRuns = runs.filter((r) => r.strategyAddress === address);
  const market = sim ? `${sim.pool.name} on ${sim.pool.dex}` : s.pool;

  return (
    // Wider than the site column on large screens, so the trading sidebar sits at the right edge.
    <div className="grid items-start gap-5 xl:relative xl:left-1/2 xl:w-[min(88rem,calc(100vw-3rem))] xl:-translate-x-1/2 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="panel flex items-center gap-4 lg:col-start-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/img/a/${address}.svg`}
          alt={`${t.title} strategy NFT`}
          width={112}
          height={112}
          className="hidden rounded-md border border-zinc-800 sm:block"
        />
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="label">{t.title} strategy</span>
            <span
              className={`rounded border px-1.5 py-px text-[10px] uppercase tracking-wider ${asset.private ? "border-amber-700/60 text-amber-400" : "border-zinc-700 text-zinc-400"}`}
            >
              {asset.private ? "Private" : "Public"}
            </span>
            <YouBadge
              creator={asset.creator}
              owner={asset.owner}
              runOwners={myRuns.map((r) => r.owner)}
              licensees={licensees}
            />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{s.name}</h1>
          <div className="flex flex-wrap gap-x-4 text-sm text-zinc-400">
            <span>{market}</span>
            <span>{s.tf} candles</span>
            <span>{s.days ? `${PERIOD_LABEL[s.days]} backtest` : "last 1000 candles"}</span>
            {sim && <span className="font-mono">{fmtPrice(sim.pool.priceUsd)}</span>}
            {sim && <span>liquidity {fmtUsd(sim.pool.liquidityUsd)}</span>}
          </div>
          <div className="flex flex-wrap gap-x-4 text-xs text-zinc-500">
            <a href={explorerAddress(address)} target="_blank" rel="noopener noreferrer" className="hover:text-zinc-300">
              NFT {short(address)} ↗
            </a>
            <span>creator {short(asset.creator)}</span>
            <span>holder {short(asset.owner)}</span>
          </div>
        </div>
      </div>
      <aside className="space-y-3 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="panel space-y-2">
          <div className="flex items-baseline justify-between">
            <span className="label">Licences</span>
            {asset.listing && <span className="font-mono text-lg">{fmtLicence(asset.listing.priceSol)}</span>}
          </div>
          <div className="text-xs text-zinc-400">
            {asset.listing
              ? `${sold} sold${asset.listing.supply !== null ? ` of ${asset.listing.supply}` : " · unlimited supply"}`
              : sold
                ? `${sold} issued · not on sale now`
                : "Not on sale"}
          </div>
          {asset.listing && (
            <BuyButton
              asset={address}
              priceSol={asset.listing.priceSol}
              seller={asset.owner}
              kind="license"
              licensees={licensees}
              soldOut={asset.listing.supply !== null && sold >= asset.listing.supply}
            />
          )}
          <div className="text-right">
            <LicenseTerms
              asset={address}
              owner={asset.owner}
              priceSol={asset.listing?.priceSol ?? null}
              supply={asset.listing?.supply ?? null}
            />
          </div>
        </div>
        <div className="panel space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="label">Resale</span>
            {resale.length > 0 && (
              <span className="text-xs text-zinc-400">
                licence floor <span className="font-mono text-zinc-200">{fmtSol(resale[0].sale!.priceSol)}</span>
              </span>
            )}
          </div>
          {asset.sale && (
            <BuyButton asset={address} priceSol={asset.sale.priceSol} seller={asset.owner} kind="resale" what="original" />
          )}
          {resale.slice(0, 5).map((l) => (
            <div key={l.address} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate text-zinc-400">
                #{l.name.split("#").pop()} · {short(l.owner)}
              </span>
              <BuyButton
                asset={l.address}
                strategy={address}
                priceSol={l.sale!.priceSol}
                seller={l.owner}
                kind="resale"
                licensees={licensees}
                small
              />
            </div>
          ))}
          {!asset.sale && !resale.length && <p className="text-xs text-zinc-500">Nothing on resale.</p>}
          <div className="space-y-1 text-right">
            <SellControl
              asset={address}
              owner={asset.owner}
              salePriceSol={asset.sale?.priceSol ?? null}
              what="original"
              author={asset.creator}
            />
            {ofThis.map((l) => (
              <SellControl
                key={l.address}
                asset={l.address}
                owner={l.owner}
                salePriceSol={l.sale?.priceSol ?? null}
                what="licence"
                author={asset.creator}
              />
            ))}
          </div>
          <p className="text-[11px] text-zinc-500">
            Holders resell here: {ROYALTY_PCT}% of each resale goes to the author, {RESALE_FEE_PCT}% to the marketplace. The
            holder of the original sets the licence terms and receives licence payments.
          </p>
        </div>
        <RunButton strategy={address} name={s.name} />
        <p className="rounded-md border border-dashed border-zinc-800 px-3 py-2 text-xs text-zinc-500">
          <span className="text-zinc-300">Coming: StratMint Terminal.</span> Licence holders will run this strategy with real
          funds from their own wallet, on the same rules as the paper run.
        </p>
      </aside>

      <div className="min-w-0 space-y-5 lg:col-start-1">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <StrategyRules
            s={s}
            market={market}
            hidden={asset.private}
            footer={
              asset.private ? (
                <div className="space-y-2">
                  <p className="text-xs text-zinc-400">
                    The parameters are sealed. The NFT carries a sha256 commitment to them, fixed at mint, so the backtest
                    and every run are a track record of rules that cannot be changed afterwards. Only the holder of the NFT
                    or of a licence can reveal them.
                  </p>
                  <div className="break-all font-mono text-[11px] text-zinc-500">commitment {asset.commit}</div>
                  <RevealButton address={address} owner={asset.owner} licensees={licensees} />
                </div>
              ) : undefined
            }
          />
          <div className="space-y-2">
            {sim ? (
              <>
                <StatCard r={sim.result} label="Backtest" />
              </>
            ) : (
              <p className="panel text-rose-400">CoinGecko has no candles for this pool right now.</p>
            )}
          </div>
        </div>

        {sim && (
          <>
            <div className="panel">
              <div className="mb-2 flex justify-between text-xs text-zinc-500">
                <span>Price (USD) with entries and exits · equity of $1,000 below</span>
              </div>
              <PriceChart candles={sim.candles} trades={sim.result.trades} equity={sim.result.equity} />
            </div>
            <TradeList trades={sim.result.trades} />
          </>
        )}

        <div className="panel space-y-2">
          <div className="text-sm font-medium text-zinc-200">Paper-trading runs ({myRuns.length})</div>
          {myRuns.length ? (
            <ul className="divide-y divide-zinc-800/70 text-sm">
              {myRuns.map((r) => (
                <li key={r.address} className="flex justify-between py-1.5">
                  <Link href={`/r/${r.address}`} className="font-mono text-zinc-200 hover:underline">
                    {r.address.slice(0, 8)}…
                  </Link>
                  <span className="text-zinc-500">by {short(r.owner)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-zinc-500">No runs yet. Start one to track this strategy live from now on.</p>
          )}
        </div>
      </div>
    </div>
  );
}
