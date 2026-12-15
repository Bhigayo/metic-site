// Metic membership: join with a name and email, get a numbered member card you can save and share.
// For now the member is kept on this device. With the backend, numbers come from the database in join order.

import { liveSeries } from "./series";

/** edition "deuce": the loud Deuce card, for people who join from (or visit) the Deuce page. */
export type Member = { name: string; email: string; number: number; joined: string; series: string; edition?: "deuce" };

const KEY = "metic:member";
const DEUCE_KEY = "metic:deuce";

/** Visiting #/deuce unlocks the Deuce edition card on this device, and upgrades an existing member's card. */
export function unlockDeuce() {
  try {
    localStorage.setItem(DEUCE_KEY, "1");
  } catch {
    // fine
  }
  const m = loadMember();
  if (m && m.edition !== "deuce") saveMember({ ...m, edition: "deuce" });
}

export function deuceUnlocked() {
  try {
    return localStorage.getItem(DEUCE_KEY) === "1";
  } catch {
    return false;
  }
}

export function cleanName(raw: string) {
  return raw.replace(/\s+/g, " ").trim().slice(0, 22);
}

export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

/** A stable number per email (0101–9999) until real sequential numbers arrive with the backend. */
export function memberNumber(email: string) {
  let h = 2166136261;
  for (const c of email.trim().toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return 101 + ((h >>> 0) % 9899);
}

export const formatNumber = (n: number) => `No. ${String(n).padStart(4, "0")}`;

export function formatJoined(iso: string) {
  const d = new Date(iso);
  return [d.getDate(), d.getMonth() + 1, d.getFullYear() % 100].map((n) => String(n).padStart(2, "0")).join(".");
}

export function makeMember(name: string, email: string, now = new Date()): Member {
  const m: Member = { name: cleanName(name), email: email.trim().toLowerCase(), number: memberNumber(email), joined: now.toISOString(), series: liveSeries.number };
  if (deuceUnlocked()) m.edition = "deuce";
  return m;
}

export function loadMember(): Member | null {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return m && typeof m.name === "string" && typeof m.number === "number" ? m : null;
  } catch {
    return null;
  }
}

export function saveMember(m: Member) {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    // fine: the card still shows this visit
  }
}

export function forgetMember() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // fine
  }
}

/* ---------- The shareable image: 1080 × 1920, sized for an Instagram story ---------- */

const STAR = "M10 0 C10.8 6.5 13.5 9.2 20 10 C13.5 10.8 10.8 13.5 10 20 C9.2 13.5 6.5 10.8 0 10 C6.5 9.2 9.2 6.5 10 0Z";

function star(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, colour: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.fillStyle = colour;
  ctx.fill(new Path2D(STAR));
  ctx.restore();
}

function wordmark(ctx: CanvasRenderingContext2D, x: number, y: number, px: number, colour: string) {
  ctx.font = `italic 900 ${px}px "Archivo Variable"`;
  ctx.fillStyle = colour;
  ctx.textBaseline = "alphabetic";
  ctx.fillText("metic", x, y);
  const w = ctx.measureText("metic").width;
  star(ctx, x + w + px * 0.06, y - px * 0.62, px * 0.4, colour);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function drawStory(m: Member, colour: string, seriesName: string): Promise<HTMLCanvasElement> {
  await Promise.all([
    document.fonts.load('400 120px "Instrument Serif"'),
    document.fonts.load('400 italic 120px "Instrument Serif"'),
    document.fonts.load('500 30px "DM Sans"'),
    document.fonts.load('italic 900 76px "Archivo Variable"'),
    document.fonts.load('400 120px "Shrikhand"'),
  ]);
  if (m.edition === "deuce") return drawDeuceStory(m);
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1920;
  const ctx = c.getContext("2d")!;
  const cream = "#f6eee2";
  const ink = "#241614";

  // Background: the series colour with soft film grain
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, 1080, 1920);
  const img = ctx.getImageData(0, 0, 1080, 1920);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 18;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);

  // Top line
  ctx.fillStyle = cream;
  ctx.font = '500 30px "DM Sans"';
  ctx.textAlign = "center";
  ctx.fillText("JOINED THE CLUB", 540, 250);

  // The card, slightly turned
  ctx.save();
  ctx.translate(540, 940);
  ctx.rotate((-3 * Math.PI) / 180);
  const W = 860;
  const H = 540;
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 30;
  roundRect(ctx, -W / 2, -H / 2, W, H, 28);
  ctx.fillStyle = cream;
  ctx.fill();
  ctx.shadowColor = "transparent";

  const L = -W / 2 + 56;
  const R = W / 2 - 56;
  ctx.textAlign = "left";
  wordmark(ctx, L, -H / 2 + 110, 76, ink);
  ctx.textAlign = "right";
  ctx.font = '500 26px "DM Sans"';
  ctx.fillStyle = ink;
  ctx.fillText("MEMBER", R, -H / 2 + 92);

  // Court lines: a service box across the middle
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.strokeRect(L, -40, R - L, 90);
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.lineTo(0, 50);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = ink;
  let size = 84;
  ctx.font = `italic 400 ${size}px "Instrument Serif"`;
  while (ctx.measureText(m.name).width > R - L && size > 40) {
    size -= 4;
    ctx.font = `italic 400 ${size}px "Instrument Serif"`;
  }
  ctx.fillText(m.name, L, 150);

  ctx.font = '500 26px "DM Sans"';
  ctx.fillStyle = "#4d4a44";
  ctx.fillText(`WORLD SERIES ${m.series} · ${seriesName.toUpperCase()}`, L, H / 2 - 56);
  ctx.textAlign = "right";
  ctx.fillStyle = ink;
  ctx.font = '500 44px "DM Sans"';
  ctx.fillText(formatNumber(m.number).toUpperCase(), R, H / 2 - 52);
  ctx.restore();

  // Footer
  ctx.textAlign = "center";
  ctx.fillStyle = cream;
  ctx.font = 'italic 400 64px "Instrument Serif"';
  ctx.fillText("Quiet souls. Loud visions.", 540, 1560);
  ctx.font = '500 28px "DM Sans"';
  ctx.fillText(`MEMBER SINCE ${formatJoined(m.joined)}  ·  METICAPPAREL.COM`, 540, 1640);
  return c;
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });
}

/** The Deuce edition: cobalt, bubble type, Deuce peeking from the card. */
async function drawDeuceStory(m: Member): Promise<HTMLCanvasElement> {
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1920;
  const ctx = c.getContext("2d")!;
  const cobalt = "#1f3bb0";
  const navy = "#0e1f6e";
  const sun = "#f7c948";
  const cream = "#f6eee2";
  ctx.fillStyle = cobalt;
  ctx.fillRect(0, 0, 1080, 1920);

  ctx.textAlign = "center";
  ctx.font = '400 150px "Shrikhand"';
  ctx.fillStyle = navy;
  ctx.fillText("Deuce", 548, 368);
  ctx.fillStyle = cream;
  ctx.fillText("Deuce", 540, 360);
  ctx.fillStyle = sun;
  ctx.font = '500 32px "DM Sans"';
  ctx.fillText("OFF COURT CLUB  ·  DEUCE EDITION", 540, 440);

  const face = await loadImage("img/deuce-face.jpg");
  ctx.save();
  ctx.translate(540, 980);
  ctx.rotate((3 * Math.PI) / 180);
  const W = 860;
  const H = 540;
  ctx.fillStyle = navy;
  roundRect(ctx, -W / 2 + 22, -H / 2 + 22, W, H, 32);
  ctx.fill();
  roundRect(ctx, -W / 2, -H / 2, W, H, 32);
  ctx.fillStyle = cream;
  ctx.fill();
  const L = -W / 2 + 56;
  const R = W / 2 - 56;
  if (face) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(R - 110, -H / 2 + 150, 120, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(face, R - 230, -H / 2 + 30, 240, 252);
    ctx.restore();
    ctx.strokeStyle = cobalt;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(R - 110, -H / 2 + 150, 120, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.textAlign = "left";
  wordmark(ctx, L, -H / 2 + 104, 64, cobalt);
  ctx.fillStyle = "#14205e";
  let size = 96;
  ctx.font = `400 ${size}px "Shrikhand"`;
  while (ctx.measureText(m.name).width > R - L - 260 && size > 44) {
    size -= 4;
    ctx.font = `400 ${size}px "Shrikhand"`;
  }
  ctx.fillText(m.name, L, 110);
  ctx.font = '500 26px "DM Sans"';
  ctx.fillStyle = "#5468b8";
  ctx.fillText(`MEMBER SINCE ${formatJoined(m.joined)}`, L, H / 2 - 56);
  ctx.textAlign = "right";
  ctx.fillStyle = cobalt;
  ctx.font = '500 46px "DM Sans"';
  ctx.fillText(formatNumber(m.number).toUpperCase(), R, H / 2 - 52);
  ctx.restore();

  ctx.textAlign = "center";
  ctx.fillStyle = sun;
  ctx.font = '400 72px "Shrikhand"';
  ctx.fillText("Always courtside.", 540, 1580);
  ctx.fillStyle = cream;
  ctx.font = '500 28px "DM Sans"';
  ctx.fillText("METICAPPAREL.COM/#/DEUCE", 540, 1660);
  return c;
}

/** Save or share the story image. On phones this opens the share sheet (Instagram, Photos); elsewhere it downloads. */
export async function shareStory(m: Member, colour: string, seriesName: string) {
  const canvas = await drawStory(m, colour, seriesName);
  const blob: Blob = await new Promise((res) => canvas.toBlob((b) => res(b!), "image/png"));
  const file = new File([blob], `metic-member-${String(m.number).padStart(4, "0")}.png`, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: "My Metic member card" });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "downloaded";
}
