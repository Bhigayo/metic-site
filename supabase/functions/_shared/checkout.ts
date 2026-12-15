// Plain logic shared by the server functions. No Deno or Stripe imports, so it can be tested anywhere.

export type BasketLine = { slug: string; size: string; qty: number };
export type HeldLine = BasketLine & { name: string; unit_pence: number };

/** Shipping options shown on Stripe's checkout page. PLACEHOLDER prices: set your real ones. */
export const SHIPPING = [
  { name: "Royal Mail Tracked 48", pence: 395, min_days: 2, max_days: 4 },
  { name: "Royal Mail Tracked 24", pence: 550, min_days: 1, max_days: 2 },
];
/** Orders at or over this subtotal get the first option free. 0 turns it off. */
export const FREE_SHIPPING_OVER_PENCE = 0;
/** Countries you ship to (two-letter codes). */
export const SHIP_TO = ["GB"];

/** Shown on Stripe's checkout page. Change the wording here. */
export const DISPATCH_NOTE = "Packed by hand and dispatched in 1–2 working days.";
export const SUBMIT_NOTE = "Quiet Souls. Loud Visions. Thank you for supporting Metic.";

/**
 * Photo and chapter for each product on the checkout page. Keep in step with src/catalogue.ts
 * (a test fails if a product is missing here). Photos are served from the live site's /img folder.
 */
export const CHECKOUT_INFO: Record<string, { image: string; series: string }> = {
  "metic-oversized-tee": { image: "img/oversized-tee.jpg", series: "02" },
  "metic-tank-top-rally": { image: "img/rally-tank.jpg", series: "01" },
  "the-ace-metic-baby-tee": { image: "img/the-ace.jpg", series: "01" },
  "the-drop-shot-metic-baby-tee": { image: "img/drop-shot.jpg", series: "01" },
};

/** "METIC Oversized Tee" → "Oversized Tee", "The Ace - Metic Baby Tee" → "The Ace · Baby Tee". */
export function checkoutName(name: string) {
  return name
    .replace(/^metic\s+/i, "")
    .replace(/\s*-\s*metic\s+/i, " · ")
    .replace(/\s*-\s*/, " · ")
    .trim();
}

/** Checks what the browser sent. Never trusts it for prices: those come from the database. */
export function parseBasket(body: unknown): BasketLine[] | null {
  if (!body || typeof body !== "object") return null;
  const items = (body as { items?: unknown }).items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 20) return null;
  const out: BasketLine[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== "object") return null;
    const { slug, size, qty } = raw as Record<string, unknown>;
    if (typeof slug !== "string" || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;
    if (typeof size !== "string" || !/^[A-Za-z0-9]{1,6}$/.test(size)) return null;
    if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > 10) return null;
    const same = out.find((l) => l.slug === slug && l.size === size);
    if (same) same.qty = Math.min(10, same.qty + qty);
    else out.push({ slug, size, qty });
  }
  return out;
}

/** Turns a database error like "SOLD_OUT:the-ace:M" into something to show the customer. */
export function friendlyError(message: string): { code: string; message: string; slug?: string; size?: string } {
  const sold = message.match(/SOLD_OUT:([a-z0-9-]+):([A-Za-z0-9]+)/);
  if (sold) return { code: "sold_out", slug: sold[1], size: sold[2], message: "Sorry, one of your pieces just sold out in that size. Your bag has been updated." };
  if (message.includes("LOCKED")) return { code: "locked", message: "The shop is closed right now. Enter the password to shop." };
  if (message.includes("BAD_BASKET")) return { code: "bad_basket", message: "Something's off with your bag. Refresh the page and try again." };
  return { code: "error", message: "Checkout couldn't start. Please try again in a moment." };
}

function checkoutProduct(l: HeldLine, site: string) {
  const info = CHECKOUT_INFO[l.slug];
  return {
    name: checkoutName(l.name),
    description: info ? `Size ${l.size} · World Series ${info.series}` : `Size ${l.size}`,
    // Stripe needs full https addresses; photos only show once the site is live on that address.
    ...(info && site.startsWith("https://") ? { images: [`${site}/${info.image}`] } : {}),
  };
}

/** The options for stripe.checkout.sessions.create. */
export function sessionParams(lines: HeldLine[], ref: string, siteUrl: string, nowSeconds: number) {
  const site = siteUrl.replace(/\/+$/, "");
  const subtotal = lines.reduce((n, l) => n + l.unit_pence * l.qty, 0);
  const shipping = SHIPPING.map((s, i) => ({
    shipping_rate_data: {
      type: "fixed_amount" as const,
      display_name: s.name,
      fixed_amount: { amount: i === 0 && FREE_SHIPPING_OVER_PENCE > 0 && subtotal >= FREE_SHIPPING_OVER_PENCE ? 0 : s.pence, currency: "gbp" },
      delivery_estimate: {
        minimum: { unit: "business_day" as const, value: s.min_days },
        maximum: { unit: "business_day" as const, value: s.max_days },
      },
    },
  }));
  return {
    mode: "payment" as const,
    client_reference_id: ref,
    metadata: { ref },
    payment_intent_data: { metadata: { ref } },
    line_items: lines.map((l) => ({
      quantity: l.qty,
      price_data: {
        currency: "gbp",
        unit_amount: l.unit_pence,
        product_data: checkoutProduct(l, site),
      },
    })),
    shipping_address_collection: { allowed_countries: SHIP_TO },
    shipping_options: shipping,
    phone_number_collection: { enabled: true },
    allow_promotion_codes: true,
    custom_text: {
      shipping_address: { message: DISPATCH_NOTE },
      submit: { message: SUBMIT_NOTE },
    },
    // The stock is held for this long. Stripe's minimum is 30 minutes.
    expires_at: nowSeconds + 30 * 60,
    success_url: `${site}/?session_id={CHECKOUT_SESSION_ID}#/thanks`,
    cancel_url: `${site}/#/shop`,
  };
}

/** Pulls what we store from a completed Stripe checkout session (handles old and new API shapes). */
export function orderFromSession(s: Record<string, any>) {
  const ship = s.collected_information?.shipping_details ?? s.shipping_details ?? null;
  return {
    ref: (s.client_reference_id ?? s.metadata?.ref) as string | null,
    session: s.id as string,
    email: (s.customer_details?.email ?? null) as string | null,
    name: (ship?.name ?? s.customer_details?.name ?? null) as string | null,
    phone: (s.customer_details?.phone ?? null) as string | null,
    shipTo: ship,
    shippingMethod: (s.shipping_cost?.shipping_rate && typeof s.shipping_cost.shipping_rate === "object" ? s.shipping_cost.shipping_rate.display_name : null) as string | null,
    shippingPence: (s.shipping_cost?.amount_total ?? s.total_details?.amount_shipping ?? 0) as number,
    discountPence: (s.total_details?.amount_discount ?? 0) as number,
    totalPence: (s.amount_total ?? 0) as number,
    paid: s.payment_status === "paid" || s.payment_status === "no_payment_required",
  };
}

export function corsHeaders(origin: string | null, siteUrl: string) {
  const allowed = [siteUrl.replace(/\/+$/, ""), "http://localhost:5173", "http://localhost:4173"];
  const www = siteUrl.replace(/\/+$/, "").replace("://", "://www.");
  allowed.push(www);
  return {
    "Access-Control-Allow-Origin": origin && allowed.includes(origin) ? origin : allowed[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}
