// Stripe calls this when a checkout is paid or expires. Turns held stock into an order, or gives it back.
// Stripe → Developers → Webhooks: send checkout.session.completed, checkout.session.async_payment_succeeded,
// checkout.session.async_payment_failed and checkout.session.expired to this function's URL.

import Stripe from "npm:stripe@17";
import { createClient } from "npm:@supabase/supabase-js@2";
import { orderFromSession } from "../_shared/checkout.ts";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!);
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cryptoProvider = Stripe.createSubtleCryptoProvider();

Deno.serve(async (req) => {
  const signature = req.headers.get("stripe-signature");
  if (!signature) return new Response("missing signature", { status: 400 });
  const raw = await req.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(raw, signature, Deno.env.get("STRIPE_WEBHOOK_SECRET")!, undefined, cryptoProvider);
  } catch {
    return new Response("bad signature", { status: 400 });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  const ref = session.client_reference_id ?? session.metadata?.ref;
  if (!ref) return new Response("not a metic checkout", { status: 200 });

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    // Fetch it fresh with the shipping rate expanded, so the order records which delivery option was chosen
    const full = await stripe.checkout.sessions.retrieve(session.id, { expand: ["shipping_cost.shipping_rate"] });
    const o = orderFromSession(full as unknown as Record<string, unknown>);
    if (!o.paid) return new Response("waiting for payment", { status: 200 }); // e.g. bank transfer still clearing
    const { error } = await db.rpc("complete_order", {
      p_ref: ref,
      p_session: o.session,
      p_email: o.email,
      p_name: o.name,
      p_phone: o.phone,
      p_ship_to: o.shipTo,
      p_shipping_method: o.shippingMethod,
      p_shipping_pence: o.shippingPence,
      p_discount_pence: o.discountPence,
      p_total_pence: o.totalPence,
    });
    // A failure here makes Stripe retry later, which is what we want
    if (error) {
      console.error("complete_order failed", error);
      return new Response("could not save order", { status: 500 });
    }
  }

  if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
    const { error } = await db.rpc("release_reservation", { p_ref: ref });
    if (error) return new Response("could not release", { status: 500 });
  }

  return new Response("ok", { status: 200 });
});
