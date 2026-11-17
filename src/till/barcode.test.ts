import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from "@zxing/library";
import { describe, expect, it } from "vitest";
import { products } from "../catalogue";
import { buildIndex, checkDigit, codeFor, ean13Modules, isValidEan13 } from "./barcode";

/** Draws the stripes into a grey-scale picture and asks a real barcode reader to read it. */
function scan(code: string) {
  const modules = ean13Modules(code);
  const scale = 3;
  const quiet = 12;
  const width = (modules.length + quiet * 2) * scale;
  const height = 60;
  const pixels = new Uint8ClampedArray(width * height).fill(255);
  for (let y = 0; y < height; y++)
    for (let i = 0; i < modules.length; i++) if (modules[i] === "1") for (let s = 0; s < scale; s++) pixels[y * width + (quiet + i) * scale + s] = 0;
  const reader = new MultiFormatReader();
  reader.setHints(new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]]]));
  return reader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels, width, height)))).getText();
}

describe("in-store barcodes", () => {
  it("works out the check digit", () => {
    expect(checkDigit("400638133393")).toBe(1); // a well-known real barcode
    expect(isValidEan13("4006381333931")).toBe(true);
    expect(isValidEan13("4006381333932")).toBe(false);
  });

  it("gives every piece and size its own stable in-store number", () => {
    const codes = products.flatMap((p) => p.sizes.map((s) => codeFor(p.slug, s)));
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of codes) {
      expect(c).toMatch(/^20\d{11}$/);
      expect(isValidEan13(c)).toBe(true);
    }
    expect(codeFor("the-ace-metic-baby-tee", "M")).toBe(codeFor("the-ace-metic-baby-tee", "M"));
    const index = buildIndex(products.map((p) => ({ slug: p.slug, sizes: p.sizes.map((size) => ({ size })) })));
    expect(index.get(codeFor("metic-oversized-tee", "XL"))).toEqual({ slug: "metic-oversized-tee", size: "XL" });
  });

  it("draws barcodes a scanner can read", () => {
    expect(scan("4006381333931")).toBe("4006381333931");
    for (const p of products) for (const s of p.sizes) expect(scan(codeFor(p.slug, s))).toBe(codeFor(p.slug, s));
  });
});
