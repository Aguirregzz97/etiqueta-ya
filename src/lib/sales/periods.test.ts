import { describe, expect, it } from "vitest";
import { parsePeriod, periodRanges } from "./periods";

// Tuesday 8 Dec 2026, 7 pm in Monterrey (UTC−6) = 01:00 UTC on the 9th.
const now = new Date("2026-12-09T01:00:00Z");
const iso = (d: Date) => d.toISOString();

describe("parsePeriod", () => {
  it("defaults to this month", () => {
    expect(parsePeriod(undefined)).toBe("mes");
    expect(parsePeriod("nope")).toBe("mes");
    expect(parsePeriod("7d")).toBe("7d");
  });
});

describe("periodRanges", () => {
  it("today vs yesterday's same hours, from Monterrey midnight", () => {
    const r = periodRanges("hoy", now);
    expect(iso(r.current.start)).toBe("2026-12-08T06:00:00.000Z");
    expect(iso(r.current.end)).toBe(iso(now));
    expect(iso(r.previous.start)).toBe("2026-12-07T06:00:00.000Z");
    expect(iso(r.previous.end)).toBe("2026-12-08T01:00:00.000Z");
    expect(r.bucket).toBe("day");
    expect(r.label).toBe("8 dic 2026");
  });

  it("the last 7 days (today included) vs the 7 before", () => {
    const r = periodRanges("7d", now);
    expect(iso(r.current.start)).toBe("2026-12-02T06:00:00.000Z");
    expect(iso(r.previous.start)).toBe("2026-11-25T06:00:00.000Z");
    expect(iso(r.previous.end)).toBe("2026-12-02T01:00:00.000Z");
    expect(r.label).toBe("2 – 8 dic 2026");
  });

  it("this month vs the same days of last month", () => {
    const r = periodRanges("mes", now);
    expect(iso(r.current.start)).toBe("2026-12-01T06:00:00.000Z");
    expect(iso(r.previous.start)).toBe("2026-11-01T06:00:00.000Z");
    expect(iso(r.previous.end)).toBe("2026-11-09T01:00:00.000Z");
    expect(r.label).toBe("1 – 8 dic 2026");
    expect(r.previousLabel).toBe("1 – 8 nov 2026");
  });

  it("caps the comparison at last month's length", () => {
    // 31 Mar 2027, noon in Monterrey.
    const r = periodRanges("mes", new Date("2027-03-31T18:00:00Z"));
    expect(iso(r.previous.start)).toBe("2027-02-01T06:00:00.000Z");
    // Feb has 28 days: the whole month.
    expect(iso(r.previous.end)).toBe("2027-03-01T06:00:00.000Z");
  });

  it("last month vs the month before, whole months", () => {
    const r = periodRanges("mes-pasado", now);
    expect(iso(r.current.start)).toBe("2026-11-01T06:00:00.000Z");
    expect(iso(r.current.end)).toBe("2026-12-01T06:00:00.000Z");
    expect(iso(r.previous.start)).toBe("2026-10-01T06:00:00.000Z");
    expect(iso(r.previous.end)).toBe("2026-11-01T06:00:00.000Z");
    expect(r.label).toBe("1 – 30 nov 2026");
  });

  it("this year by month vs the same span last year", () => {
    const r = periodRanges("anio", now);
    expect(iso(r.current.start)).toBe("2026-01-01T06:00:00.000Z");
    expect(iso(r.previous.start)).toBe("2025-01-01T06:00:00.000Z");
    expect(iso(r.previous.end)).toBe("2025-12-09T01:00:00.000Z");
    expect(r.bucket).toBe("month");
  });

  it("on New Year's day the year is just today", () => {
    const r = periodRanges("anio", new Date("2027-01-01T15:00:00Z"));
    expect(iso(r.current.start)).toBe("2027-01-01T06:00:00.000Z");
    expect(iso(r.previous.start)).toBe("2026-01-01T06:00:00.000Z");
  });
});
