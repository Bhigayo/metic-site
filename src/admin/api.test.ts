import { describe, expect, it } from "vitest";
import { addressLines, membersCsv, shippedEmail, sortSizes } from "./api";

describe("admin helpers", () => {
  it("lays out an address for a label", () => {
    expect(
      addressLines({
        customer_name: "Ada L",
        ship_to: { name: "Ada Lovelace", address: { line1: "1 Road", line2: null, city: "Reading", postal_code: "RG1 1AA", country: "GB" } },
      }),
    ).toEqual(["Ada Lovelace", "1 Road", "Reading", "RG1 1AA"]);
  });

  it("writes the shipped email with tracking", () => {
    const link = shippedEmail({ number: 1004, customer_name: "Tolu Adeyemi", tracking: "TT1GB", email: "t@e.co", order_items: [{ name: "The Ace", size: "S", qty: 1, unit_pence: 3000 }] });
    const body = decodeURIComponent(link.split("body=")[1]);
    expect(link.startsWith("mailto:t%40e.co?subject=Your%20Metic%20order%20%231004")).toBe(true);
    expect(body).toContain("Hi Tolu,");
    expect(body).toContain("Tracking number: TT1GB");
    expect(body).not.toMatch(/\n\n\n/);
  });

  it("exports members safely for spreadsheets", () => {
    const csv = membersCsv([{ number: 1, name: '=HYPERLINK("x")', email: "a@b.co", series: "02", joined_at: "2026-11-15T00:00:00Z" }]);
    expect(csv.split("\n")[1]).toBe(`"1","'=HYPERLINK(""x"")","a@b.co","02","2026-11-15"`);
  });

  it("sorts sizes S to XL", () => {
    expect(sortSizes([{ size: "XL" }, { size: "S" }, { size: "M" }, { size: "L" }]).map((s) => s.size)).toEqual(["S", "M", "L", "XL"]);
  });
});
