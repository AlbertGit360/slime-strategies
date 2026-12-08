// Plain-language description of a strategy's rules, mirroring what engine.ts does.
// For a private strategy the numbers are masked; the logic itself stays readable.
import { START_CAPITAL } from "./engine";
import { conditionText } from "./custom";
import { PERIOD_LABEL, type Strategy } from "./types";

export interface RuleRow {
  label: string;
  text: string;
}

export function describeStrategy(s: Strategy, hidden = false): RuleRow[] {
  const v = (key: string, unit = "") => (hidden ? "•••" : `${s.params[key]}${unit}`);
  const p = s.params;
  const rows: RuleRow[] = [];
  switch (s.template) {
    case "breakout":
      rows.push(
        {
          label: "Entry",
          text: `Buy with 100% of capital when a candle closes above the highest high of the previous ${v("lookback")} candles.`,
        },
        {
          label: "Exit",
          text:
            `Trailing stop: sell when the close is ${v("trailPct", "%")} below the highest price since entry` +
            (hidden
              ? ", or at an optional take-profit level."
              : p.tpPct > 0
                ? `, or take profit at +${p.tpPct}% from entry.`
                : ". No fixed take profit."),
        },
      );
      break;
    case "dip":
      rows.push(
        {
          label: "Entry",
          text: `Trend filter: close above its ${v("emaLen")}-candle EMA. Buy with 100% of capital when RSI(${v("rsiLen")}) drops below ${v("rsiBuy")} inside that uptrend.`,
        },
        {
          label: "Exit",
          text: `Sell when RSI rises above ${v("rsiSell")}, or on a stop loss ${v("stopPct", "%")} below the entry price.`,
        },
      );
      break;
    case "grid":
      rows.push(
        {
          label: "Entry",
          text: `Place ${v("levels")} limit buy orders below the starting price, each ${v("stepPct", "%")} below the previous one; each level uses an equal share of capital.`,
        },
        {
          label: "Exit",
          text: `Each filled level is sold ${v("stepPct", "%")} above its buy price. If price rises one step above the grid with no position open, the grid moves up.`,
        },
        {
          label: "Risk",
          text: hidden
            ? "Optional stop: close everything and halt if price falls a set distance below the lowest level."
            : p.stopPct > 0
              ? `If a candle closes ${p.stopPct}% below the lowest level, sell everything and stop.`
              : "No stop loss.",
        },
      );
      break;
    case "dca":
      rows.push(
        {
          label: "Entry",
          text: `Buy ${v("slicePct", "%")} of the starting $${START_CAPITAL.toLocaleString("en-US")} every ${v("everyBars")} candles while cash remains.`,
        },
        {
          label: "Exit",
          text:
            `Sell the whole position once its value after fees is ${v("tpPct", "%")} above its cost basis` +
            (hidden
              ? ", or at an optional stop loss."
              : p.stopPct > 0
                ? `, or cut it when it is ${p.stopPct}% below cost (stop loss).`
                : ". No stop loss: a losing position is held until it recovers."),
        },
      );
      break;
    case "custom": {
      const c = s.custom!;
      const join = (all: boolean) => (all ? " AND " : " OR ");
      rows.push({
        label: "Entry",
        text: hidden
          ? `Buy with 100% of capital when ${c.entry.length} sealed condition${c.entry.length > 1 ? "s" : ""} (${c.entryAll ? "all" : "any"}) hold.`
          : `Buy with 100% of capital when ${c.entry.map(conditionText).join(join(c.entryAll))}.`,
      });
      const exits = [
        ...(hidden
          ? c.exit.length
            ? [`${c.exit.length} sealed exit condition${c.exit.length > 1 ? "s" : ""}`]
            : []
          : c.exit.length
            ? [c.exit.map(conditionText).join(join(c.exitAll))]
            : []),
        ...(hidden ? ["optional stop loss, take profit and trailing stop"] : []),
        ...(!hidden && p.stopPct > 0 ? [`stop loss ${p.stopPct}% below entry`] : []),
        ...(!hidden && p.tpPct > 0 ? [`take profit at +${p.tpPct}%`] : []),
        ...(!hidden && p.trailPct > 0 ? [`trailing stop ${p.trailPct}%`] : []),
      ];
      rows.push({
        label: "Exit",
        text: exits.length ? `Sell on the first of: ${exits.join("; ")}.` : "No exit rule: the position is held to the end.",
      });
      break;
    }
  }
  rows.push({
    label: "Execution",
    text: `Spot, long only, $${START_CAPITAL.toLocaleString("en-US")} paper capital. ${s.days ? `Tested on ${PERIOD_LABEL[s.days] === "Max" ? "all available history" : `the last ${PERIOD_LABEL[s.days]}`}. ` : ""}Signals on candle close, filled at the next candle's open. ${hidden ? "Fee + slippage per side is sealed" : `${s.feePct}% fee + slippage per side`}.`,
  });
  return rows;
}
