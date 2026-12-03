import type { BacktestResult } from "@/lib/strategy/types";
import { fmtPrice } from "./Stats";

export function TradeList({ trades }: { trades: BacktestResult["trades"] }) {
  if (!trades.length) return <p className="text-sm opacity-60">No trades in this period.</p>;
  return (
    <div className="card max-h-72 overflow-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs opacity-60">
          <tr>
            <th>Time</th>
            <th>Side</th>
            <th>Price</th>
            <th>USD</th>
            <th>Why</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          {trades
            .slice()
            .reverse()
            .map((x, i) => (
              <tr key={i} className="border-t border-white/5">
                <td>{new Date(x.t * 1000).toLocaleString()}</td>
                <td className={x.side === "buy" ? "text-emerald-400" : "text-amber-400"}>{x.side}</td>
                <td>{fmtPrice(x.price)}</td>
                <td>{x.usd.toFixed(2)}</td>
                <td className="font-sans text-xs opacity-70">{x.reason}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
