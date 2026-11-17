import { describe, expect, it } from "vitest";
import { changeBreakdown, parseAmount, quickAmounts } from "./cash";

describe("cash", () => {
  it("suggests the notes a customer is likely to hand over", () => {
    expect(quickAmounts(3000)).toEqual([3000, 4000, 5000]);
    expect(quickAmounts(6000)).toEqual([6000, 7000, 10000]);
    expect(quickAmounts(2550)).toEqual([2550, 3000, 4000, 5000]);
  });
  it("makes up change with the fewest notes and coins", () => {
    expect(changeBreakdown(2000)).toEqual(["£20 note"]);
    expect(changeBreakdown(450)).toEqual(["£2 coin", "£2 coin", "50p"]);
  });
  it("reads typed amounts", () => {
    expect(parseAmount("40")).toBe(4000);
    expect(parseAmount("40.5")).toBe(4050);
    expect(parseAmount("x")).toBeNull();
  });
});
