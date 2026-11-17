// Cash helpers: the quick-amount buttons and how to make up the change.

/** Exact amount, then the next round amounts a customer is likely to hand over. */
export function quickAmounts(due: number): number[] {
  if (due <= 0) return [];
  const up = (step: number) => Math.ceil(due / step) * step;
  const out = [due, up(500), up(1000), up(2000), up(5000)];
  if (due > 5000) out.push(up(1000) + 1000, up(10000));
  return [...new Set(out)].sort((a, b) => a - b).slice(0, 4);
}

const DENOMS: [number, string][] = [
  [5000, "£50 note"],
  [2000, "£20 note"],
  [1000, "£10 note"],
  [500, "£5 note"],
  [200, "£2 coin"],
  [100, "£1 coin"],
  [50, "50p"],
  [20, "20p"],
  [10, "10p"],
  [5, "5p"],
  [2, "2p"],
  [1, "1p"],
];

/** Fewest notes and coins for the change, largest first. */
export function changeBreakdown(pence: number): string[] {
  const out: string[] = [];
  let left = Math.max(0, Math.round(pence));
  for (const [value, label] of DENOMS) {
    while (left >= value) {
      out.push(label);
      left -= value;
    }
  }
  return out;
}

/** Turns what was typed on the keypad into pence. "20" → 2000, "20.5" → 2050, "1999" typed as pence-style is not assumed. */
export function parseAmount(typed: string): number | null {
  const t = typed.trim();
  if (!/^\d{1,5}(\.\d{0,2})?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100);
}
