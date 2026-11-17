import { describe, expect, it } from "vitest";
import type { Product } from "./catalogue";
import { applyLive } from "./shop-api";

const make = (): Product[] => [
  { slug: "a", name: "A", price: 30, images: [], sizes: ["S", "M"], description: "", details: [], fit: "", series: "01" },
  { slug: "b", name: "B", price: 30, images: [], sizes: ["S", "M"], description: "", details: [], fit: "", series: "01" },
];

describe("live prices and stock", () => {
  it("uses database prices and marks empty sizes sold out", () => {
    const c = make();
    applyLive(c, {
      products: [
        { slug: "a", price_pence: 3200 },
        { slug: "b", price_pence: 3000 },
      ],
      stock: [
        { slug: "a", size: "S", quantity: 0 },
        { slug: "a", size: "M", quantity: 3 },
        { slug: "b", size: "S", quantity: 1 },
      ],
    });
    expect(c[0].price).toBe(32);
    expect(c[0].soldOut).toEqual(["S"]);
    expect(c[1].soldOut).toEqual(["M"]); // no stock row = none in stock
  });

  it("treats a product missing from the database as sold out", () => {
    const c = make();
    applyLive(c, { products: [{ slug: "a", price_pence: 3000 }], stock: [] });
    expect(c[1].soldOut).toEqual(["S", "M"]);
  });
});
