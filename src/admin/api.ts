// What the admin can do. Uses your Supabase project when connected, otherwise sample data so you can try it.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { products as catalogue } from "../catalogue";

export type OrderStatus = "paid" | "packed" | "shipped" | "collected" | "cancelled" | "refunded";
export type Order = {
  id: string;
  number: number;
  created_at: string;
  email: string | null;
  customer_name: string | null;
  phone: string | null;
  ship_to: { name?: string; address?: Record<string, string | null> } | null;
  shipping_method: string | null;
  subtotal_pence: number;
  shipping_pence: number;
  discount_pence: number;
  total_pence: number;
  status: OrderStatus;
  tracking: string | null;
  needs_attention: boolean;
  /** "popup" for sales on the pop-up till */
  channel: "online" | "popup";
  payment: "card" | "cash" | null;
  order_items: { name: string; size: string; qty: number; unit_pence: number }[];
};
export type InventoryItem = { slug: string; name: string; price_pence: number; active: boolean; stock: { size: string; quantity: number }[] };
export type MemberRow = { number: number; name: string; email: string; series: string; joined_at: string };
export type Settings = { locked: boolean; locked_headline: string; locked_text: string; drop_at: string | null };

export interface AdminApi {
  demo: boolean;
  currentUser(): Promise<string | null>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  orders(): Promise<Order[]>;
  updateOrder(id: string, change: { status?: OrderStatus; tracking?: string | null }): Promise<void>;
  inventory(): Promise<InventoryItem[]>;
  setStock(slug: string, size: string, quantity: number): Promise<void>;
  setProduct(slug: string, change: { price_pence?: number; active?: boolean }): Promise<void>;
  members(): Promise<MemberRow[]>;
  settings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<void>;
  setPassword(password: string): Promise<void>;
}

const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL"];
export const sortSizes = <T extends { size: string }>(rows: T[]) =>
  [...rows].sort((a, b) => (SIZE_ORDER.indexOf(a.size) + 99) % 99 - (SIZE_ORDER.indexOf(b.size) + 99) % 99 || a.size.localeCompare(b.size));

function check<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

function supabaseApi(url: string, key: string): AdminApi {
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
      if (error) throw new Error("That email and password don't match.");
      const admin = await sb.rpc("is_admin");
      if (!admin.data) {
        await sb.auth.signOut();
        throw new Error("This account isn't an admin.");
      }
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async orders() {
      return check(
        await sb
          .from("orders")
          .select("id,number,created_at,email,customer_name,phone,ship_to,shipping_method,subtotal_pence,shipping_pence,discount_pence,total_pence,status,tracking,needs_attention,channel,payment,order_items(name,size,qty,unit_pence)")
          .order("created_at", { ascending: false })
          .limit(300),
      ) as Order[];
    },
    async updateOrder(id, change) {
      check(await sb.from("orders").update(change).eq("id", id));
    },
    async inventory() {
      const rows = check(await sb.from("products").select("slug,name,price_pence,active,stock(size,quantity)").order("name")) as InventoryItem[];
      return rows.map((r) => ({ ...r, stock: sortSizes(r.stock) }));
    },
    async setStock(slug, size, quantity) {
      check(await sb.from("stock").update({ quantity }).eq("slug", slug).eq("size", size));
    },
    async setProduct(slug, change) {
      check(await sb.from("products").update(change).eq("slug", slug));
    },
    async members() {
      return check(await sb.from("members").select("number,name,email,series,joined_at").order("number", { ascending: false })) as MemberRow[];
    },
    async settings() {
      return check(await sb.from("settings").select("locked,locked_headline,locked_text,drop_at").eq("id", 1).single()) as Settings;
    },
    async saveSettings(s) {
      check(await sb.from("settings").update(s).eq("id", 1));
    },
    async setPassword(password) {
      const r = await sb.rpc("set_shop_password", { p_password: password });
      if (r.error) throw new Error(r.error.message.includes("TOO_SHORT") ? "Use at least 4 characters." : "Couldn't set the password.");
    },
  };
}

/* ---------- Sample data for trying the admin before Supabase is connected ---------- */
function demoApi(): AdminApi {
  const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
  const addr = (line1: string, city: string, postal_code: string) => ({ line1, line2: null, city, postal_code, country: "GB" });
  const orders: Order[] = [
    {
      id: "d4", number: 1004, created_at: ago(0.2), email: null, customer_name: "In person", phone: null,
      ship_to: null, shipping_method: "Pop-up",
      subtotal_pence: 3000, shipping_pence: 0, discount_pence: 0, total_pence: 3000, status: "collected", tracking: null, needs_attention: false, channel: "popup", payment: "cash",
      order_items: [{ name: "METIC Oversized Tee", size: "M", qty: 1, unit_pence: 3000 }],
    },
    {
      id: "d3", number: 1003, created_at: ago(0.4), email: "tolu@example.com", customer_name: "Tolu Adeyemi", phone: "+44 7700 900003",
      ship_to: { name: "Tolu Adeyemi", address: addr("14 Broad Street", "Birmingham", "B1 2HF") }, shipping_method: "Royal Mail Tracked 48",
      subtotal_pence: 6000, shipping_pence: 395, discount_pence: 0, total_pence: 6395, status: "paid", tracking: null, needs_attention: false, channel: "online", payment: null,
      order_items: [{ name: "The Ace - Metic Baby Tee", size: "S", qty: 1, unit_pence: 3000 }, { name: "Metic Tank Top - Rally", size: "S", qty: 1, unit_pence: 3000 }],
    },
    {
      id: "d2", number: 1002, created_at: ago(5), email: "kemi@example.com", customer_name: "Kemi Bello", phone: "+44 7700 900002",
      ship_to: { name: "Kemi Bello", address: addr("3 Castle Hill", "Reading", "RG1 7RP") }, shipping_method: "Royal Mail Tracked 24",
      subtotal_pence: 3000, shipping_pence: 550, discount_pence: 0, total_pence: 3550, status: "packed", tracking: null, needs_attention: true, channel: "online", payment: null,
      order_items: [{ name: "The Drop Shot - Metic Baby Tee", size: "M", qty: 1, unit_pence: 3000 }],
    },
    {
      id: "d1", number: 1001, created_at: ago(30), email: "sam@example.com", customer_name: "Sam Okafor", phone: null,
      ship_to: { name: "Sam Okafor", address: addr("88 Holloway Road", "London", "N7 8JG") }, shipping_method: "Royal Mail Tracked 48",
      subtotal_pence: 3000, shipping_pence: 395, discount_pence: 300, total_pence: 3095, status: "shipped", tracking: "TT123456789GB", needs_attention: false, channel: "online", payment: null,
      order_items: [{ name: "METIC Oversized Tee", size: "L", qty: 1, unit_pence: 3000 }],
    },
  ];
  const inventory: InventoryItem[] = catalogue.map((p, i) => ({
    slug: p.slug, name: p.name, price_pence: Math.round(p.price * 100), active: true,
    stock: p.sizes.map((size, j) => ({ size, quantity: (i * 3 + j * 2) % 7 })),
  }));
  const members: MemberRow[] = [
    { number: 3, name: "Kemi", email: "kemi@example.com", series: "02", joined_at: ago(4) },
    { number: 2, name: "Tolu", email: "tolu@example.com", series: "02", joined_at: ago(20) },
    { number: 1, name: "Abdulmalik", email: "founder@example.com", series: "02", joined_at: ago(48) },
  ];
  let settings: Settings = { locked: false, locked_headline: "The next chapter is loading.", locked_text: "The shop is closed while the next series comes together. Leave your email and you'll hear first.", drop_at: null };
  let user: string | null = null;
  const wait = () => new Promise((r) => setTimeout(r, 150));
  return {
    demo: true,
    async currentUser() {
      return user;
    },
    async signIn(email) {
      await wait();
      user = email || "you@metic";
    },
    async signOut() {
      user = null;
    },
    async orders() {
      await wait();
      return structuredClone(orders);
    },
    async updateOrder(id, change) {
      await wait();
      Object.assign(orders.find((o) => o.id === id)!, change);
    },
    async inventory() {
      await wait();
      return structuredClone(inventory);
    },
    async setStock(slug, size, quantity) {
      inventory.find((p) => p.slug === slug)!.stock.find((s) => s.size === size)!.quantity = quantity;
    },
    async setProduct(slug, change) {
      Object.assign(inventory.find((p) => p.slug === slug)!, change);
    },
    async members() {
      await wait();
      return structuredClone(members);
    },
    async settings() {
      return { ...settings };
    },
    async saveSettings(s) {
      await wait();
      settings = { ...s };
    },
    async setPassword(p) {
      if (p.length < 4) throw new Error("Use at least 4 characters.");
    },
  };
}

export function adminApi(): AdminApi {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && key ? supabaseApi(url.replace(/\/+$/, ""), key) : demoApi();
}

/* ---------- Helpers used by the screens (tested) ---------- */
export const pounds = (pence: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100);

export function addressLines(o: Pick<Order, "ship_to" | "customer_name">): string[] {
  const a = o.ship_to?.address ?? {};
  return [o.ship_to?.name ?? o.customer_name ?? "", a.line1, a.line2, a.city, a.state, a.postal_code, a.country && a.country !== "GB" ? a.country : null].filter(
    (x): x is string => Boolean(x && String(x).trim()),
  );
}

export function shippedEmail(o: Pick<Order, "number" | "customer_name" | "tracking" | "order_items" | "email">) {
  const first = (o.customer_name ?? "").split(" ")[0] || "there";
  const items = o.order_items.map((i) => `${i.qty} × ${i.name} (${i.size})`).join("\n");
  const subject = `Your Metic order #${o.number} is on its way`;
  const body = [
    `Hi ${first},`,
    "",
    `Your order #${o.number} has shipped.`,
    "",
    items,
    "",
    o.tracking ? `Tracking number: ${o.tracking}\nTrack it at royalmail.com/track-your-item` : "",
    "",
    "Thank you for being part of the club.",
    "",
    "Metic",
    "Quiet Souls. Loud Visions.",
  ]
    .filter((l, i, all) => !(l === "" && all[i - 1] === ""))
    .join("\n");
  return `mailto:${encodeURIComponent(o.email ?? "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function membersCsv(rows: MemberRow[]) {
  const esc = (v: string | number) => {
    const s = String(v);
    // Quote everything; neutralise spreadsheet formulas
    return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
  };
  return ["number,name,email,series,joined", ...rows.map((r) => [r.number, r.name, r.email, r.series, r.joined_at.slice(0, 10)].map(esc).join(","))].join("\n");
}
