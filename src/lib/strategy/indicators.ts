export function ema(values: number[], len: number): (number | null)[] {
  const out: (number | null)[] = [];
  const k = 2 / (len + 1);
  let prev: number | null = null;
  let sum = 0;
  values.forEach((v, i) => {
    if (i < len - 1) {
      sum += v;
      out.push(null);
    } else if (i === len - 1) {
      sum += v;
      prev = sum / len;
      out.push(prev);
    } else {
      prev = v * k + (prev as number) * (1 - k);
      out.push(prev);
    }
  });
  return out;
}

/** Wilder's RSI. */
export function rsi(values: number[], len: number): (number | null)[] {
  const out: (number | null)[] = [null];
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    const g = Math.max(d, 0);
    const l = Math.max(-d, 0);
    if (i <= len) {
      gain += g;
      loss += l;
      if (i < len) {
        out.push(null);
        continue;
      }
      gain /= len;
      loss /= len;
    } else {
      gain = (gain * (len - 1) + g) / len;
      loss = (loss * (len - 1) + l) / len;
    }
    out.push(loss === 0 ? 100 : 100 - 100 / (1 + gain / loss));
  }
  return out;
}
