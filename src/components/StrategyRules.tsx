// The "what does this strategy do" block: market, entry, exit, risk and the parameters.
import { describeStrategy } from "@/lib/strategy/describe";
import { templateById } from "@/lib/strategy/templates";
import type { Strategy } from "@/lib/strategy/types";

export function StrategyRules({
  s,
  market,
  hidden = false,
  footer,
}: {
  s: Strategy;
  market: string;
  hidden?: boolean;
  footer?: React.ReactNode;
}) {
  const t = templateById(s.template)!;
  const rows = [{ label: "Market", text: `${market} · ${s.tf} candles` }, ...describeStrategy(s, hidden)];
  return (
    <div className="panel overflow-hidden p-0">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5">
        <div className="text-sm font-medium text-zinc-200">Strategy · {t.title}</div>
        <div className="text-xs text-zinc-500">{hidden ? "Rules sealed, commitment on-chain" : "Rules stored on-chain in the NFT"}</div>
      </div>
      <dl className="divide-y divide-zinc-800/70">
        {rows.map((r) => (
          <div key={r.label} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[110px_1fr]">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 sm:pt-0.5">{r.label}</dt>
            <dd className="text-sm text-zinc-300">{r.text}</dd>
          </div>
        ))}
        {!hidden && (
          <div className="grid gap-1 px-4 py-2.5 sm:grid-cols-[110px_1fr]">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 sm:pt-0.5">Parameters</dt>
            <dd className="flex flex-wrap gap-1.5">
              {t.params.map((p) => (
                <span key={p.key} className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-xs text-zinc-400">
                  {p.label} <b className="font-mono font-medium text-zinc-200">{s.params[p.key]}</b>
                </span>
              ))}
            </dd>
          </div>
        )}
      </dl>
      {footer && <div className="border-t border-zinc-800 px-4 py-3">{footer}</div>}
    </div>
  );
}
