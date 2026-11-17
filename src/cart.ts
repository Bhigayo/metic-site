import type { Product } from "./catalogue";

export type CartLine = { slug: string; size: string; qty: number };

export const money = (n: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(n);

export function addLine(lines: CartLine[], slug: string, size: string, qty = 1): CartLine[] {
  const hit = lines.find((l) => l.slug === slug && l.size === size);
  if (hit) return lines.map((l) => (l === hit ? { ...l, qty: Math.min(10, l.qty + qty) } : l));
  return [...lines, { slug, size, qty: Math.min(10, qty) }];
}

export function setLineQty(lines: CartLine[], slug: string, size: string, qty: number): CartLine[] {
  if (qty <= 0) return lines.filter((l) => !(l.slug === slug && l.size === size));
  return lines.map((l) => (l.slug === slug && l.size === size ? { ...l, qty: Math.min(10, qty) } : l));
}

/** Drops lines whose product, size or stock no longer exists, so an old basket can't break the page. */
export function resolveCart(lines: CartLine[], catalogue: Product[]) {
  const rows = lines.flatMap((l) => {
    const p = catalogue.find((x) => x.slug === l.slug);
    if (!p || !p.sizes.includes(l.size) || p.soldOut?.includes(l.size)) return [];
    return [{ ...l, product: p, lineTotal: p.price * l.qty }];
  });
  return {
    rows,
    count: rows.reduce((n, r) => n + r.qty, 0),
    subtotal: rows.reduce((n, r) => n + r.lineTotal, 0),
  };
}
