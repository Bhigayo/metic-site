// Talks to your Supabase project when its address and public key are set (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY).
// Without them the site runs in demo mode: catalogue.ts prices, everything in stock, and a pretend checkout.

import type { CartLine } from "./cart";
import type { Product } from "./catalogue";

const URL_ = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, "");
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const live = Boolean(URL_ && KEY);

// Older "anon" keys are JWTs and also go in Authorization. Newer "sb_publishable_" keys only go in apikey.
const headers = (): Record<string, string> => ({
  apikey: KEY!,
  ...(KEY?.startsWith("eyJ") ? { Authorization: `Bearer ${KEY}` } : {}),
  "Content-Type": "application/json",
});

type LiveProduct = { slug: string; price_pence: number };
type LiveStock = { slug: string; size: string; quantity: number };
type LiveSettings = { locked: boolean; locked_headline: string; locked_text: string; drop_at: string | null };
export type LiveData = { products: LiveProduct[]; stock: LiveStock[]; settings?: LiveSettings | null };

/** Prices and stock from the database override what's in catalogue.ts. A product missing from the database shows as sold out. */
export function applyLive(catalogue: Product[], data: LiveData) {
  for (const p of catalogue) {
    const row = data.products.find((x) => x.slug === p.slug);
    if (!row) {
      p.soldOut = [...p.sizes];
      continue;
    }
    p.price = row.price_pence / 100;
    p.soldOut = p.sizes.filter((s) => (data.stock.find((x) => x.slug === p.slug && x.size === s)?.quantity ?? 0) <= 0);
  }
}

export async function loadLive(): Promise<LiveData | null> {
  if (!live) return null;
  const get = async <T>(path: string) => {
    const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: headers() });
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return (await r.json()) as T;
  };
  const [products, stock, settings] = await Promise.all([
    get<LiveProduct[]>("products?select=slug,price_pence"),
    get<LiveStock[]>("stock?select=slug,size,quantity"),
    get<LiveSettings[]>("settings?select=locked,locked_headline,locked_text,drop_at"),
  ]);
  return { products, stock, settings: settings[0] ?? null };
}

export class CheckoutError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
  }
}

/** Sends the bag to the server, which holds the stock and returns Stripe's payment page address. */
export async function startCheckout(lines: CartLine[]): Promise<string> {
  const r = await fetch(`${URL_}/functions/v1/create-checkout`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ items: lines.map((l) => ({ slug: l.slug, size: l.size, qty: l.qty })), access: savedAccess() }),
  }).catch(() => null);
  if (!r) throw new CheckoutError("Couldn't reach checkout. Check your connection and try again.", "network");
  const body = await r.json().catch(() => ({}));
  if (!r.ok || !body.url) throw new CheckoutError(body.message ?? "Checkout couldn't start. Please try again.", body.code ?? "error");
  return body.url as string;
}

export type OrderSummary = {
  number: number;
  status: string;
  first_name: string;
  total_pence: number;
  shipping_pence: number;
  city: string | null;
  items: { name: string; size: string; qty: number; unit_pence: number }[];
};

export async function orderStatus(session: string): Promise<OrderSummary | null> {
  const r = await fetch(`${URL_}/rest/v1/rpc/order_status`, { method: "POST", headers: headers(), body: JSON.stringify({ p_session: session }) });
  if (!r.ok) throw new Error(`order_status: ${r.status}`);
  return (await r.json()) as OrderSummary | null;
}

const rpc = async <T>(name: string, args: Record<string, unknown>) => {
  const r = await fetch(`${URL_}/rest/v1/rpc/${name}`, { method: "POST", headers: headers(), body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return (await r.json()) as T;
};

/** The shop password someone typed on the password page, kept for this visit so checkout can use it. */
export function savedAccess(): string | null {
  try {
    return sessionStorage.getItem("metic:access");
  } catch {
    return null;
  }
}

export async function checkAccess(password: string): Promise<boolean> {
  const ok = await rpc<boolean>("check_access", { p_password: password });
  if (ok) {
    try {
      sessionStorage.setItem("metic:access", password);
    } catch {
      // fine
    }
  }
  return ok;
}

export async function joinClub(name: string, email: string, series: string) {
  return rpc<{ number: number; joined: string; series: string }>("join_club", { p_name: name, p_email: email, p_series: series });
}
