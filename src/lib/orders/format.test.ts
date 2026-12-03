import { describe, expect, it } from "vitest";
import { timeAgo, whatsAppLink } from "./format";

describe("whatsAppLink", () => {
  it("uses E.164 numbers as they are", () => {
    expect(whatsAppLink("+52 81 1234 5678")).toBe("https://wa.me/528112345678");
  });
  it("adds Mexico's code to 10-digit numbers", () => {
    expect(whatsAppLink("81-1234-5678")).toBe("https://wa.me/528112345678");
  });
  it("returns null for missing or implausible numbers", () => {
    expect(whatsAppLink(null)).toBeNull();
    expect(whatsAppLink("12345")).toBeNull();
  });
});

describe("timeAgo", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  it("speaks Spanish at a sensible unit", () => {
    expect(timeAgo(new Date("2026-12-03T11:59:30Z"), now)).toBe("ahora");
    expect(timeAgo(new Date("2026-12-03T11:45:00Z"), now)).toBe(
      "hace 15 minutos",
    );
    expect(timeAgo(new Date("2026-12-03T10:00:00Z"), now)).toBe("hace 2 horas");
    expect(timeAgo(new Date("2026-12-01T12:00:00Z"), now)).toBe("hace 2 días");
  });
});
