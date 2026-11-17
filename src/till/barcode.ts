// In-store barcodes for Metic pieces. Every product in every size gets its own EAN-13 number.
// Numbers starting with 2 are set aside for a shop's own use, so these are free, but they only mean
// something to this till. If a shop ever stocks Metic, they'll want official GS1 UK barcodes instead.

/** The 13th digit, worked out from the first 12, so a misread scan is caught. */
export function checkDigit(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

export const isValidEan13 = (code: string) => /^\d{13}$/.test(code) && checkDigit(code.slice(0, 12)) === Number(code[12]);

/** Always the same number for the same piece and size, so printed labels keep working. */
export function codeFor(slug: string, size: string): string {
  let h = 0x811c9dc5;
  for (const ch of `${slug}|${size}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const body = `20${String(h % 10_000_000_000).padStart(10, "0")}`;
  return body + checkDigit(body);
}

/** Barcode number → which piece and size. */
export function buildIndex(items: { slug: string; sizes: { size: string }[] }[]) {
  const index = new Map<string, { slug: string; size: string }>();
  for (const p of items) for (const s of p.sizes) index.set(codeFor(p.slug, s.size), { slug: p.slug, size: s.size });
  return index;
}

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLG", "LGLGGL", "LGLGLG", "LGGLGL"];

/** The 95 black (1) and white (0) stripes of an EAN-13 barcode. */
export function ean13Modules(code: string): string {
  if (!isValidEan13(code)) throw new Error(`Not a valid EAN-13: ${code}`);
  const d = [...code].map(Number);
  const parity = PARITY[d[0]];
  let out = "101";
  for (let i = 1; i <= 6; i++) out += (parity[i - 1] === "L" ? L : G)[d[i]];
  out += "01010";
  for (let i = 7; i <= 12; i++) out += R[d[i]];
  return out + "101";
}

/** Bars as rectangles, in module units: guard bars run longer, like on a real label. */
export function barRects(code: string) {
  const m = ean13Modules(code);
  const guard = (i: number) => i < 3 || (i >= 45 && i < 50) || i >= 92;
  const rects: { x: number; w: number; guard: boolean }[] = [];
  for (let i = 0; i < m.length; i++) {
    if (m[i] !== "1") continue;
    const last = rects.at(-1);
    if (last && last.x + last.w === i && last.guard === guard(i)) last.w++;
    else rects.push({ x: i, w: 1, guard: guard(i) });
  }
  return rects;
}
