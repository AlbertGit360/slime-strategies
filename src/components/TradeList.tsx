import type { BacktestResult } from "@/lib/strategy/types";
import { fmtPrice } from "./Stats";

export function TradeList({ trades }: { trades: BacktestResult["trades"] }) {
  if (!trades.length) return <p className="text-sm text-zinc-500">No trades in this period.</p>;
  return (
    <div className="panel max-h-72 overflow-auto p-0">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-[#0d0f12] text-left text-[11px] uppercase tracking-wider text-zinc-500 [&_th]:px-4 [&_th]:py-2 [&_th]:font-medium">
          <tr>
            <th>Time</th>
            <th>Side</th>
            <th>Price</th>
            <th>USD</th>
            <th>Reason</th>
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums [&_td]:px-4 [&_td]:py-1.5">
          {trades
            .slice()
            .reverse()
            .map((x, i) => (
              <tr key={i} className="border-t border-zinc-800/70">
                <td>{new Date(x.t * 1000).toLocaleString()}</td>
                <td className={x.side === "buy" ? "text-emerald-400" : "text-rose-400"}>{x.side.toUpperCase()}</td>
                <td>{fmtPrice(x.price)}</td>
                <td>${x.usd.toFixed(2)}</td>
                <td className="font-sans text-xs text-zinc-500">{x.reason}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
