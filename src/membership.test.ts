import { describe, expect, it } from "vitest";
import { cleanName, formatJoined, formatNumber, makeMember, memberNumber, validEmail } from "./membership";

describe("membership", () => {
  it("gives the same number to the same email, whatever the case or spaces", () => {
    expect(memberNumber("Ade@Example.com ")).toBe(memberNumber("ade@example.com"));
    expect(memberNumber("a@b.co")).not.toBe(memberNumber("c@d.co"));
  });

  it("keeps numbers in range", () => {
    for (const e of ["a@b.co", "x@y.com", "longer.name+tag@gmail.com", "z@z.zz"]) {
      const n = memberNumber(e);
      expect(n).toBeGreaterThanOrEqual(101);
      expect(n).toBeLessThanOrEqual(9999);
    }
  });

  it("formats the number, name and date for the card", () => {
    expect(formatNumber(47)).toBe("No. 0047");
    expect(cleanName("   Abdulmalik    Olusesi   ")).toBe("Abdulmalik Olusesi");
    expect(cleanName("A".repeat(40))).toHaveLength(22);
    expect(formatJoined("2026-11-14T12:00:00Z")).toBe("14.11.26");
  });

  it("checks emails and builds a member", () => {
    expect(validEmail("a@b.co")).toBe(true);
    expect(validEmail("nope")).toBe(false);
    const m = makeMember("  Tolu ", " Tolu@Mail.com", new Date("2026-11-14T12:00:00Z"));
    expect(m).toMatchObject({ name: "Tolu", email: "tolu@mail.com", series: "02" });
  });
});
