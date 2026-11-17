import { describe, expect, it } from "vitest";
import { addLine, resolveCart, setLineQty } from "./cart";
import { products } from "./catalogue";

describe("cart", () => {
  it("merges the same product and size", () => {
    let c = addLine([], "the-ace-metic-baby-tee", "M");
    c = addLine(c, "the-ace-metic-baby-tee", "M", 2);
    c = addLine(c, "the-ace-metic-baby-tee", "S");
    expect(c).toEqual([
      { slug: "the-ace-metic-baby-tee", size: "M", qty: 3 },
      { slug: "the-ace-metic-baby-tee", size: "S", qty: 1 },
    ]);
  });

  it("removes a line at zero and caps quantity", () => {
    const c = addLine([], "metic-oversized-tee", "L", 50);
    expect(c[0].qty).toBe(10);
    expect(setLineQty(c, "metic-oversized-tee", "L", 0)).toEqual([]);
  });

  it("totals and ignores products or sizes that no longer exist", () => {
    const r = resolveCart(
      [
        { slug: "metic-oversized-tee", size: "M", qty: 2 },
        { slug: "gone", size: "M", qty: 1 },
        { slug: "the-ace-metic-baby-tee", size: "XXS", qty: 1 },
      ],
      products,
    );
    expect(r.count).toBe(2);
    expect(r.subtotal).toBe(60);
  });

  it("every product has an image, sizes and a unique slug", () => {
    expect(new Set(products.map((p) => p.slug)).size).toBe(products.length);
    for (const p of products) {
      expect(p.images.length).toBeGreaterThan(0);
      expect(p.sizes.length).toBeGreaterThan(0);
    }
  });
});
