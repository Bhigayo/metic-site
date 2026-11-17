// POST { items: [{ slug, size, qty }] } → { url } of a Stripe checkout page.
// Holds the stock first, so two people can't buy the last one at the same time.

import Stripe from "npm:stripe@17";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, friendlyError, parseBasket, sessionParams, type HeldLine } from "../_shared/checkout.ts";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!);
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const SITE_URL = Deno.env.get("SITE_URL") ?? "https://meticapparel.com";

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get("origin"), SITE_URL);
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { code: "method", message: "Use POST." });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return reply(400, friendlyError("BAD_BASKET"));
  }
  const items = parseBasket(body);
  if (!items) return reply(400, friendlyError("BAD_BASKET"));

  const ref = crypto.randomUUID();
  const access = typeof (body as { access?: unknown }).access === "string" ? ((body as { access: string }).access).slice(0, 100) : null;
  const held = await db.rpc("reserve_stock", { p_ref: ref, p_items: items, p_access: access });
  if (held.error) {
    const e = friendlyError(held.error.message);
    return reply(e.code === "error" ? 500 : 409, e);
  }

  try {
    const params = sessionParams(held.data as HeldLine[], ref, SITE_URL, Math.floor(Date.now() / 1000)) as Stripe.Checkout.SessionCreateParams;
    const session = await stripe.checkout.sessions.create(params);
    await db.rpc("attach_session", { p_ref: ref, p_session: session.id });
    return reply(200, { url: session.url });
  } catch (err) {
    console.error("stripe session failed", err);
    await db.rpc("release_reservation", { p_ref: ref });
    return reply(502, friendlyError(""));
  }
});
