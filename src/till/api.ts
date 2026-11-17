// What the pop-up till can do. Uses your Supabase project when connected (same sign-in as the admin),
// otherwise a practice shop saved in this browser so you can try it.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { products as catalogue } from "../catalogue";
import { sortSizes } from "../admin/api";

export type TillItem = { slug: string; name: string; price_pence: number; image: string | null; series: string; sizes: { size: string; quantity: number }[] };
export type Payment = "card" | "cash";
export type SaleLine = { slug: string; size: string; qty: number };
export type Sale = {
  number: number;
  created_at: string;
  payment: Payment;
  total_pence: number;
  status: "collected" | "refunded";
  order_items: { name: string; size: string; qty: number; unit_pence: number; slug?: string }[];
};

export interface TillApi {
  demo: boolean;
  currentUser(): Promise<string | null>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  items(): Promise<TillItem[]>;
  /** `ref` is made once per sale, so sending the same sale again never charges stock twice. */
  sell(ref: string, lines: SaleLine[], payment: Payment): Promise<{ number: number; total_pence: number }>;
  today(): Promise<Sale[]>;
  refund(number: number): Promise<void>;
}

export class TillError extends Error {}

/** Photos and series come from catalogue.ts; names, prices and stock from the database. */
function withCatalogue(rows: { slug: string; name: string; price_pence: number; stock: { size: string; quantity: number }[] }[]): TillItem[] {
  return rows
    .map((r) => {
      const c = catalogue.find((p) => p.slug === r.slug);
      return { slug: r.slug, name: r.name, price_pence: r.price_pence, image: c?.images[0] ?? null, series: c?.series ?? "", sizes: sortSizes(r.stock) };
    })
    .sort((a, b) => b.series.localeCompare(a.series) || a.name.localeCompare(b.name));
}

export function friendly(message: string, items: TillItem[] = []): string {
  const sold = /SOLD_OUT:([^:]+):(\S+)/.exec(message);
  if (sold) {
    const name = items.find((i) => i.slug === sold[1])?.name ?? sold[1];
    return `${name} in ${sold[2]} has just sold out (maybe online). Take it out of the basket and try again.`;
  }
  if (/NOT_ADMIN|JWT|401|403/.test(message)) return "You've been signed out. Sign in again, then take the payment again.";
  if (/ALREADY_REFUNDED/.test(message)) return "That sale has already been refunded.";
  if (/Failed to fetch|NetworkError|network|Load failed/i.test(message))
    return "No connection, so the sale wasn't recorded. Check your signal (a phone hotspot works) and press it again. It won't be counted twice.";
  return message;
}

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

function supabaseTill(url: string, key: string): TillApi {
  // Same saved sign-in as the admin, so signing in to one signs in to both
  const sb: SupabaseClient = createClient(url, key, { auth: { persistSession: true, storageKey: "metic-admin" } });
  return {
    demo: false,
    async currentUser() {
      const { data } = await sb.auth.getSession();
      if (!data.session) return null;
      const admin = await sb.rpc("is_admin");
      return admin.data ? data.session.user.email ?? "admin" : null;
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new TillError("That email and password don't match.");
      const admin = await sb.rpc("is_admin");
      if (!admin.data) {
        await sb.auth.signOut();
        throw new TillError("This account isn't an admin.");
      }
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async items() {
      const r = await sb.from("products").select("slug,name,price_pence,stock(size,quantity)");
      if (r.error) throw new TillError(friendly(r.error.message));
      return withCatalogue(r.data as Parameters<typeof withCatalogue>[0]);
    },
    async sell(ref, lines, payment) {
      const r = await sb.rpc("popup_sale", { p_ref: ref, p_items: lines, p_payment: payment });
      if (r.error) throw new TillError(r.error.message);
      return r.data as { number: number; total_pence: number };
    },
    async today() {
      const r = await sb
        .from("orders")
        .select("number,created_at,payment,total_pence,status,order_items(name,size,qty,unit_pence)")
        .eq("channel", "popup")
        .gte("created_at", startOfToday())
        .order("created_at", { ascending: false });
      if (r.error) throw new TillError(friendly(r.error.message));
      return r.data as Sale[];
    },
    async refund(number) {
      const r = await sb.rpc("popup_refund", { p_number: number });
      if (r.error) throw new TillError(friendly(r.error.message));
    },
  };
}

/* ---------- Practice shop, saved in this browser ---------- */
type DemoState = { stock: Record<string, number>; sales: (Sale & { ref: string })[]; next: number };
const DEMO_KEY = "metic:till-demo";

function demoTill(): TillApi {
  const fresh = (): DemoState => ({
    stock: Object.fromEntries(catalogue.flatMap((p) => p.sizes.map((s) => [`${p.slug}|${s}`, p.soldOut?.includes(s) ? 0 : 5]))),
    sales: [],
    next: 5001,
  });
  const load = (): DemoState => {
    try {
      return JSON.parse(localStorage.getItem(DEMO_KEY) ?? "") as DemoState;
    } catch {
      return fresh();
    }
  };
  const save = (s: DemoState) => {
    try {
      localStorage.setItem(DEMO_KEY, JSON.stringify(s));
    } catch {
      // practice data just won't survive a reload
    }
  };
  let user: string | null = "practice";
  const wait = () => new Promise((r) => setTimeout(r, 120));
  return {
    demo: true,
    async currentUser() {
      return user;
    },
    async signIn(email) {
      user = email || "practice";
    },
    async signOut() {
      user = null;
    },
    async items() {
      await wait();
      const s = load();
      return withCatalogue(
        catalogue.map((p) => ({ slug: p.slug, name: p.name, price_pence: Math.round(p.price * 100), stock: p.sizes.map((size) => ({ size, quantity: s.stock[`${p.slug}|${size}`] ?? 0 })) })),
      );
    },
    async sell(ref, lines, payment) {
      await wait();
      const s = load();
      const done = s.sales.find((x) => x.ref === ref);
      if (done) return { number: done.number, total_pence: done.total_pence };
      for (const l of lines) if ((s.stock[`${l.slug}|${l.size}`] ?? 0) < l.qty) throw new TillError(`SOLD_OUT:${l.slug}:${l.size}`);
      const items = lines.map((l) => {
        const p = catalogue.find((c) => c.slug === l.slug)!;
        s.stock[`${l.slug}|${l.size}`] -= l.qty;
        return { slug: l.slug, name: p.name, size: l.size, qty: l.qty, unit_pence: Math.round(p.price * 100) };
      });
      const sale = {
        ref,
        number: s.next++,
        created_at: new Date().toISOString(),
        payment,
        total_pence: items.reduce((n, i) => n + i.qty * i.unit_pence, 0),
        status: "collected" as const,
        order_items: items,
      };
      s.sales.unshift(sale);
      save(s);
      return { number: sale.number, total_pence: sale.total_pence };
    },
    async today() {
      await wait();
      const start = startOfToday();
      return load().sales.filter((x) => x.created_at >= start);
    },
    async refund(number) {
      const s = load();
      const sale = s.sales.find((x) => x.number === number);
      if (!sale) throw new TillError("Sale not found.");
      if (sale.status === "refunded") throw new TillError(friendly("ALREADY_REFUNDED"));
      sale.status = "refunded";
      for (const i of sale.order_items) {
        const slug = i.slug;
        if (slug) s.stock[`${slug}|${i.size}`] = (s.stock[`${slug}|${i.size}`] ?? 0) + i.qty;
      }
      save(s);
    },
  };
}

export const resetPractice = () => {
  try {
    localStorage.removeItem(DEMO_KEY);
  } catch {
    // fine
  }
};

export function tillApi(): TillApi {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && key ? supabaseTill(url.replace(/\/+$/, ""), key) : demoTill();
}

/** What's left to sell of one size, after what's already in the basket. */
export const available = (item: TillItem, size: string, basket: SaleLine[]) =>
  (item.sizes.find((s) => s.size === size)?.quantity ?? 0) - basket.filter((l) => l.slug === item.slug && l.size === size).reduce((n, l) => n + l.qty, 0);

/** Today's takings, split by how people paid. Refunded sales don't count. */
export function takings(sales: Sale[]) {
  const kept = sales.filter((s) => s.status === "collected");
  const sum = (p: Payment) => kept.filter((s) => s.payment === p).reduce((n, s) => n + s.total_pence, 0);
  return { count: kept.length, pieces: kept.reduce((n, s) => n + s.order_items.reduce((m, i) => m + i.qty, 0), 0), card: sum("card"), cash: sum("cash"), total: sum("card") + sum("cash") };
}
