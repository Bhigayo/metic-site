// Countdown maths and the "add to calendar" file. No React here, so it's easy to test.

export type Left = { days: number; hours: number; minutes: number; seconds: number; done: boolean };

export function timeLeft(targetIso: string, now = Date.now()): Left {
  const ms = Math.max(0, Date.parse(targetIso) - now);
  const s = Math.floor(ms / 1000);
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60, done: ms <= 0 };
}

export const isFuture = (iso: string | null | undefined, now = Date.now()) => Boolean(iso && Date.parse(iso) > now);

/** "Friday 20 November, 7pm" in UK time. */
export function formatDrop(iso: string) {
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });
  const time = d
    .toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Europe/London" })
    .replace(":00", "")
    .replace(/\s/g, "")
    .toLowerCase();
  return `${day}, ${time}`;
}

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** A calendar invite for the drop, with a reminder 15 minutes before. */
export function dropIcs(iso: string, title: string, url: string) {
  const start = new Date(iso);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const clean = (t: string) => t.replace(/[,;\\]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Metic//Drop//EN",
    "BEGIN:VEVENT",
    `UID:metic-drop-${icsDate(start)}@meticapparel.com`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${clean(title)}`,
    `DESCRIPTION:${clean(`The doors open. ${url}`)}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${clean(title)} in 15 minutes`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

/** For the admin's date picker: an ISO time ↔ the "2026-11-20T19:00" a datetime-local input uses, in the browser's time zone. */
export function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);
