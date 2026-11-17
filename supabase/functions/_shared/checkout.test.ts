import { describe, expect, it } from "vitest";
import { corsHeaders, friendlyError, orderFromSession, parseBasket, sessionParams } from "./checkout";

describe("checkout logic", () => {
  it("accepts a normal basket and merges repeats", () => {
    expect(
      parseBasket({
        items: [
          { slug: "the-ace-metic-baby-tee", size: "M", qty: 1 },
          { slug: "the-ace-metic-baby-tee", size: "M", qty: 2 },
        ],
      }),
    ).toEqual([{ slug: "the-ace-metic-baby-tee", size: "M", qty: 3 }]);
  });

  it("rejects anything odd", () => {
    expect(parseBasket(null)).toBeNull();
    expect(parseBasket({ items: [] })).toBeNull();
    expect(parseBasket({ items: [{ slug: "x", size: "M", qty: 1.5 }] })).toBeNull();
    expect(parseBasket({ items: [{ slug: "x; drop table", size: "M", qty: 1 }] })).toBeNull();
    expect(parseBasket({ items: [{ slug: "x", size: "M", qty: 1, price: 1 }] })).toEqual([{ slug: "x", size: "M", qty: 1 }]);
  });

  it("builds a Stripe session from database prices", () => {
    const p = sessionParams([{ slug: "the-ace-metic-baby-tee", size: "M", qty: 2, name: "The Ace - Metic Baby Tee", unit_pence: 3000 }], "ref-1", "https://meticapparel.com/", 1000);
    expect(p.line_items[0]).toEqual({ quantity: 2, price_data: { currency: "gbp", unit_amount: 3000, product_data: { name: "The Ace - Metic Baby Tee", description: "Size M" } } });
    expect(p.success_url).toBe("https://meticapparel.com/?session_id={CHECKOUT_SESSION_ID}#/thanks");
    expect(p.expires_at).toBe(1000 + 1800);
    expect(p.client_reference_id).toBe("ref-1");
    expect(p.shipping_options[0].shipping_rate_data.fixed_amount.amount).toBe(395);
  });

  it("explains database errors kindly", () => {
    expect(friendlyError('P0001: SOLD_OUT:the-ace-metic-baby-tee:M')).toMatchObject({ code: "sold_out", slug: "the-ace-metic-baby-tee", size: "M" });
    expect(friendlyError("boom").code).toBe("error");
    expect(friendlyError("P0001: LOCKED").code).toBe("locked");
  });

  it("reads a completed session in either API shape", () => {
    const base = { id: "cs_1", client_reference_id: "ref-1", amount_total: 6395, payment_status: "paid", customer_details: { email: "a@b.co", phone: "+44" }, shipping_cost: { amount_total: 395 } };
    const newer = orderFromSession({ ...base, collected_information: { shipping_details: { name: "Ada L", address: { city: "Reading" } } } });
    const older = orderFromSession({ ...base, shipping_details: { name: "Ada L", address: { city: "Reading" } } });
    expect(newer).toMatchObject({ ref: "ref-1", name: "Ada L", shippingPence: 395, totalPence: 6395, paid: true });
    expect(older.shipTo).toEqual(newer.shipTo);
  });

  it("only allows your own site to call checkout", () => {
    expect(corsHeaders("https://evil.example", "https://meticapparel.com")["Access-Control-Allow-Origin"]).toBe("https://meticapparel.com");
    expect(corsHeaders("https://www.meticapparel.com", "https://meticapparel.com")["Access-Control-Allow-Origin"]).toBe("https://www.meticapparel.com");
  });
});
