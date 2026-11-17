import { useEffect, useState } from "react";
import { money, resolveCart } from "./cart";
import { products } from "./catalogue";
import { applyLive, CheckoutError, live, loadLive, orderStatus, startCheckout, type OrderSummary } from "./shop-api";
import { useCart } from "./store";

/** Re-reads stock from the database and tells the app to redraw. */
export async function refreshStock() {
  const data = await loadLive().catch(() => null);
  if (data) {
    applyLive(products, data);
    dispatchEvent(new Event("metic:stock"));
  }
}

export function CheckoutButton({ onNotice }: { onNotice: (message: string | null) => void }) {
  const { lines } = useCart();
  const [busy, setBusy] = useState(false);
  const { rows, subtotal } = resolveCart(lines, products);

  async function go() {
    onNotice(null);
    if (!live) {
      // Demo mode: no payments connected yet, so show what the customer would see afterwards
      try {
        sessionStorage.setItem("metic:demo-order", JSON.stringify({ rows: rows.map((r) => ({ name: r.product.name, size: r.size, qty: r.qty, unit: r.product.price })), subtotal }));
      } catch {
        // fine
      }
      location.href = `${location.pathname}?demo=1#/thanks`;
      return;
    }
    setBusy(true);
    try {
      location.href = await startCheckout(rows.map((r) => ({ slug: r.slug, size: r.size, qty: r.qty })));
    } catch (e) {
      const err = e instanceof CheckoutError ? e : new CheckoutError("Checkout couldn't start. Please try again.", "error");
      onNotice(err.message);
      if (err.code === "sold_out") await refreshStock();
      setBusy(false);
    }
  }

  return (
    <>
      <button className="btn wide" onClick={go} disabled={busy || rows.length === 0}>
        {busy ? "Taking you to payment…" : live ? `Checkout · ${money(subtotal)}` : "Checkout (demo)"}
      </button>
      <p className="pay-note">{live ? "Card, Apple Pay or Google Pay on Stripe's secure page." : "Demo mode: payments aren't connected yet."}</p>
    </>
  );
}

type DemoOrder = { rows: { name: string; size: string; qty: number; unit: number }[]; subtotal: number };

export function ThanksPage() {
  const { clear } = useCart();
  const params = new URLSearchParams(location.search);
  const session = params.get("session_id");
  const demo = params.get("demo") === "1";
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [state, setState] = useState<"waiting" | "found" | "slow" | "none">(session || demo ? "waiting" : "none");

  useEffect(() => {
    document.title = "Thank you · Metic";
    if (session || demo) clear();
    if (demo) {
      try {
        const d = JSON.parse(sessionStorage.getItem("metic:demo-order") ?? "null") as DemoOrder | null;
        if (d) {
          setOrder({
            number: 1001,
            status: "paid",
            first_name: "",
            total_pence: Math.round(d.subtotal * 100) + 395,
            shipping_pence: 395,
            city: null,
            items: d.rows.map((r) => ({ name: r.name, size: r.size, qty: r.qty, unit_pence: Math.round(r.unit * 100) })),
          });
          setState("found");
        } else setState("none");
      } catch {
        setState("none");
      }
      return;
    }
    if (!session || !live) return;
    // Stripe tells our server a moment after the customer lands here, so check a few times
    let tries = 0;
    let stop = false;
    const look = async () => {
      tries++;
      const o = await orderStatus(session).catch(() => null);
      if (stop) return;
      if (o) {
        setOrder(o);
        setState("found");
      } else if (tries < 12) setTimeout(look, 1500);
      else setState("slow");
    };
    look();
    return () => {
      stop = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="block page thanks">
      {state === "none" && (
        <>
          <h1 className="page-title">Nothing to see here.</h1>
          <p className="lede">This page shows your order after you've paid.</p>
          <a href="#/shop" className="btn">
            Shop
          </a>
        </>
      )}
      {state === "waiting" && (
        <>
          <p className="kicker">Payment received</p>
          <h1 className="page-title">Confirming your order…</h1>
          <p className="lede">This takes a few seconds.</p>
        </>
      )}
      {state === "slow" && (
        <>
          <p className="kicker">Payment received</p>
          <h1 className="page-title">Thank you.</h1>
          <p className="lede">Your payment went through. Your order confirmation is on its way by email; it can take a minute to arrive.</p>
          <a href="#/shop" className="btn">
            Back to the shop
          </a>
        </>
      )}
      {state === "found" && order && (
        <>
          <p className="kicker">
            Order #{order.number}
            {demo ? " · Demo" : ""}
          </p>
          <h1 className="page-title">{order.first_name ? `Thank you, ${order.first_name}.` : "Thank you."}</h1>
          <p className="lede">
            {demo
              ? "This is what customers see after paying. No payment was taken."
              : `Your order is confirmed and a receipt is on its way to your email. We'll let you know when it ships${order.city ? ` to ${order.city}` : ""}.`}
          </p>
          <div className="receipt">
            {order.items.map((i, n) => (
              <p key={n}>
                <span>
                  {i.qty} × {i.name} <small>Size {i.size}</small>
                </span>
                <span>{money((i.qty * i.unit_pence) / 100)}</span>
              </p>
            ))}
            <p>
              <span>Shipping</span>
              <span>{order.shipping_pence ? money(order.shipping_pence / 100) : "Free"}</span>
            </p>
            <p className="total">
              <span>Total</span>
              <span>{money(order.total_pence / 100)}</span>
            </p>
          </div>
          <div className="thanks-next">
            <a href="#/join" className="btn">
              Get your member card
            </a>
            <a href="#/shop" className="u-link">
              Keep shopping
            </a>
          </div>
        </>
      )}
    </section>
  );
}
