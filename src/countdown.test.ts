import { describe, expect, it } from "vitest";
import { dropIcs, formatDrop, fromLocalInput, isFuture, timeLeft, toLocalInput } from "./countdown";

describe("countdown", () => {
  const now = Date.parse("2026-11-15T12:00:00Z");

  it("splits the time left into days, hours, minutes and seconds", () => {
    expect(timeLeft("2026-11-17T15:04:05Z", now)).toEqual({ days: 2, hours: 3, minutes: 4, seconds: 5, done: false });
  });

  it("stops at zero", () => {
    expect(timeLeft("2026-11-15T11:00:00Z", now)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0, done: true });
    expect(isFuture("2026-11-15T11:00:00Z", now)).toBe(false);
    expect(isFuture(null, now)).toBe(false);
  });

  it("says the drop time in UK time, summer or winter", () => {
    expect(formatDrop("2026-11-20T19:00:00Z")).toBe("Friday 20 November, 7pm");
    expect(formatDrop("2027-06-04T17:30:00Z")).toBe("Friday 4 June, 6:30pm");
  });

  it("makes a calendar invite with a reminder", () => {
    const ics = dropIcs("2026-11-20T19:00:00Z", "Metic, Series 03", "https://meticapparel.com");
    expect(ics).toContain("DTSTART:20261120T190000Z");
    expect(ics).toContain("DTEND:20261120T200000Z");
    expect(ics).toContain("SUMMARY:Metic\\, Series 03");
    expect(ics).toContain("TRIGGER:-PT15M");
  });

  it("round-trips the admin's date picker", () => {
    const iso = "2026-11-20T19:00:00.000Z";
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
    expect(fromLocalInput("")).toBeNull();
  });
});
