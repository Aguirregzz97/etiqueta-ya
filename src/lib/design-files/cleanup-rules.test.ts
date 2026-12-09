import { describe, expect, it } from "vitest";
import {
  cleanupCutoffs,
  isCronAuthorized,
  orphanPathnames,
} from "./cleanup-rules";

describe("cleanupCutoffs", () => {
  it("keeps unused designs 30 days and the rest a day", () => {
    const now = new Date("2026-12-31T09:00:00Z");
    expect(cleanupCutoffs(now)).toEqual({
      unused: new Date("2026-12-01T09:00:00Z"),
      unfinished: new Date("2026-12-30T09:00:00Z"),
      orphan: new Date("2026-12-30T09:00:00Z"),
    });
  });
});

describe("orphanPathnames", () => {
  const cutoff = new Date("2026-12-01T00:00:00Z");
  const old = new Date("2026-11-01T00:00:00Z");
  const recent = new Date("2026-12-05T00:00:00Z");

  it("deletes only old files nothing knows about", () => {
    expect(
      orphanPathnames(
        [
          { pathname: "designs/a.pdf", uploadedAt: old },
          { pathname: "designs/b.pdf", uploadedAt: old },
          { pathname: "designs/c.pdf", uploadedAt: recent },
        ],
        new Set(["designs/b.pdf"]),
        cutoff,
      ),
    ).toEqual(["designs/a.pdf"]);
  });
});

describe("isCronAuthorized", () => {
  it("needs the exact bearer secret", () => {
    expect(isCronAuthorized("Bearer s3cret", "s3cret")).toBe(true);
    expect(isCronAuthorized("Bearer s3cres", "s3cret")).toBe(false);
    expect(isCronAuthorized("Bearer s3cret!", "s3cret")).toBe(false);
    expect(isCronAuthorized("s3cret", "s3cret")).toBe(false);
    expect(isCronAuthorized(null, "s3cret")).toBe(false);
  });

  it("lets nobody in without a configured secret", () => {
    expect(isCronAuthorized("Bearer ", undefined)).toBe(false);
    expect(isCronAuthorized("Bearer ", "")).toBe(false);
  });
});
