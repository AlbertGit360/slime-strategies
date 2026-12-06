"use client";

import { CONDITION_KINDS, conditionText, MAX_CONDITIONS } from "@/lib/strategy/custom";
import type { Condition, CustomRules } from "@/lib/strategy/types";

// Number fields of each condition kind: [index in the tuple, label, step].
const FIELDS: Record<Condition[0], [number, string, number][]> = {
  rsi: [
    [1, "Length", 1],
    [3, "Level", 1],
  ],
  ma: [[2, "Length", 1]],
  cross: [
    [2, "Fast", 1],
    [3, "Slow", 1],
  ],
  brk: [[1, "Candles", 1]],
  vol: [
    [1, "Avg of", 1],
    [2, "Multiple", 0.1],
  ],
  chg: [
    [1, "Candles", 1],
    [3, "Change %", 0.5],
  ],
};
// Toggle fields: [index, off label, on label].
const TOGGLES: Record<Condition[0], [number, string, string][]> = {
  rsi: [[2, "below", "above"]],
  ma: [
    [1, "EMA", "SMA"],
    [3, "below", "above"],
  ],
  cross: [
    [1, "EMA", "SMA"],
    [4, "crosses below", "crosses above"],
  ],
  brk: [[2, "low (breakdown)", "high (breakout)"]],
  vol: [],
  chg: [[2, "below", "above"]],
};

function ConditionRow({ c, onChange, onRemove }: { c: Condition; onChange: (c: Condition) => void; onRemove: () => void }) {
  const set = (i: number, v: number) => {
    const n = [...c] as Condition;
    (n as unknown as number[])[i] = v;
    onChange(n);
  };
  return (
    <div className="space-y-1.5 rounded-md border border-zinc-800 p-2">
      <div className="flex items-center gap-2">
        <select
          className="input py-1 text-xs"
          value={c[0]}
          onChange={(e) => onChange(CONDITION_KINDS.find((k) => k.kind === e.target.value)!.make())}
        >
          {CONDITION_KINDS.map((k) => (
            <option key={k.kind} value={k.kind}>
              {k.label}
            </option>
          ))}
        </select>
        <button className="text-xs text-zinc-500 hover:text-rose-400" onClick={onRemove} aria-label="Remove condition">
          ✕
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {TOGGLES[c[0]].map(([i, off, on]) => (
          <button
            key={i}
            type="button"
            onClick={() => set(i, (c[i] as number) ? 0 : 1)}
            className="rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-300 hover:border-zinc-500"
          >
            {(c[i] as number) ? on : off}
          </button>
        ))}
        {FIELDS[c[0]].map(([i, label, step]) => (
          <label key={i} className="flex items-center gap-1 text-xs text-zinc-500">
            {label}
            <input
              type="number"
              step={step}
              className="w-16 rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-xs text-zinc-200"
              value={c[i] as number}
              onChange={(e) => set(i, Number(e.target.value))}
            />
          </label>
        ))}
      </div>
      <div className="text-[11px] text-zinc-500">{conditionText(c)}</div>
    </div>
  );
}

function Group({
  title,
  conds,
  all,
  onChange,
}: {
  title: string;
  conds: Condition[];
  all: boolean;
  onChange: (conds: Condition[], all: boolean) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="label">{title}</span>
        {conds.length > 1 && (
          <button
            type="button"
            className="rounded border border-zinc-700 px-2 py-0.5 text-zinc-300"
            onClick={() => onChange(conds, !all)}
          >
            {all ? "ALL must hold (AND)" : "ANY may hold (OR)"}
          </button>
        )}
      </div>
      {conds.map((c, i) => (
        <ConditionRow
          key={i}
          c={c}
          onChange={(n) =>
            onChange(
              conds.map((x, j) => (j === i ? n : x)),
              all,
            )
          }
          onRemove={() =>
            onChange(
              conds.filter((_, j) => j !== i),
              all,
            )
          }
        />
      ))}
      {conds.length < MAX_CONDITIONS && (
        <button
          type="button"
          className="text-xs text-zinc-400 hover:text-zinc-100"
          onClick={() => onChange([...conds, CONDITION_KINDS[0].make()], all)}
        >
          + Add condition
        </button>
      )}
    </div>
  );
}

export function CustomBuilder({ rules, onChange }: { rules: CustomRules; onChange: (r: CustomRules) => void }) {
  return (
    <div className="space-y-3">
      <Group
        title="Entry: buy when"
        conds={rules.entry}
        all={rules.entryAll}
        onChange={(entry, entryAll) => onChange({ ...rules, entry, entryAll })}
      />
      <Group
        title="Exit: sell when"
        conds={rules.exit}
        all={rules.exitAll}
        onChange={(exit, exitAll) => onChange({ ...rules, exit, exitAll })}
      />
      <p className="text-[11px] text-zinc-500">Stop loss, take profit and trailing stop below also close the position.</p>
    </div>
  );
}
