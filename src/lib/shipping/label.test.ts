import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import {
  isMxHoliday,
  pickupDayText,
  pickupDays,
  mtyToday,
  mxPhone,
  nextBusinessDay,
  originMissing,
  pickupOverdue,
  pickupText,
  splitStreet,
  orderTrackingUrl,
  trackingUrl,
} from "./label";

describe("splitStreet", () => {
  it("takes the number off the end", () => {
    expect(splitStreet("Av. Insurgentes Sur 200")).toEqual({
      street: "Av. Insurgentes Sur",
      number: "200",
    });
    expect(splitStreet("Calle 5 de Mayo #45")).toEqual({
      street: "Calle 5 de Mayo",
      number: "45",
    });
    expect(splitStreet("Hidalgo No. 12-B")).toEqual({
      street: "Hidalgo",
      number: "12-B",
    });
    expect(splitStreet("Morelos 310 Int. 4")).toEqual({
      street: "Morelos",
      number: "310 Int. 4",
    });
  });

  it("says S/N when there's no number", () => {
    expect(splitStreet("Privada Los Pinos")).toEqual({
      street: "Privada Los Pinos",
      number: "S/N",
    });
    expect(splitStreet("  ")).toEqual({ street: "", number: "S/N" });
  });
});

describe("mxPhone", () => {
  it("keeps the last 10 digits", () => {
    expect(mxPhone("+52 81 1234 5678")).toBe("8112345678");
    expect(mxPhone("+5218112345678")).toBe("8112345678");
    expect(mxPhone("123")).toBe("");
    expect(mxPhone(null)).toBe("");
  });
});

describe("originMissing", () => {
  it("lists what the sender still lacks", () => {
    expect(originMissing(DEFAULT_SETTINGS.envio)).toEqual([
      "nombre",
      "teléfono",
      "calle",
      "número",
      "colonia",
    ]);
    const ready = {
      ...DEFAULT_SETTINGS.envio,
      origin: {
        ...DEFAULT_SETTINGS.envio.origin,
        name: "Ana",
        phone: "8112345678",
        street: "Constitución",
        number: "100",
        district: "Centro",
      },
    };
    expect(originMissing(ready)).toEqual([]);
  });
});

describe("pickup days", () => {
  it("is the next weekday in Monterrey", () => {
    // Thursday 10 Dec 2026, evening in Monterrey (UTC next day).
    expect(nextBusinessDay(new Date("2026-12-11T03:00:00Z"))).toBe(
      "2026-12-11",
    );
    // Friday → Monday.
    expect(nextBusinessDay(new Date("2026-12-11T18:00:00Z"))).toBe(
      "2026-12-14",
    );
  });

  it("reads as a short Spanish day and window", () => {
    expect(pickupText({ date: "2026-12-14", timeFrom: 9, timeTo: 18 })).toBe(
      "lun 14 de dic, 9:00–18:00",
    );
  });
});

describe("pickup dates", () => {
  it("knows today in Monterrey and when a pickup is overdue", () => {
    // 03:00 UTC on the 11th is still the 10th in Monterrey.
    expect(mtyToday(new Date("2026-12-11T03:00:00Z"))).toBe("2026-12-10");
    expect(pickupOverdue({ date: "2026-12-09" }, "2026-12-10")).toBe(true);
    expect(pickupOverdue({ date: "2026-12-10" }, "2026-12-10")).toBe(false);
    expect(pickupOverdue(null, "2026-12-10")).toBe(false);
  });
});

describe("tracking and pickup window", () => {
  it("uses Envia's production link, and the working sandbox page", () => {
    const prod = "https://envia.com/rastreo?label=X1&cntry_code=mx";
    expect(trackingUrl("X1", prod, false)).toBe(prod);
    expect(
      trackingUrl("X2", "https://test.envia.com/rastreo?label=X2", true),
    ).toBe("https://dev.envia.com/es-MX/tracking?label=X2");
    expect(trackingUrl("A B", null, true)).toBe(
      "https://envia.com/es-MX/tracking?label=A%20B",
    );
    expect(trackingUrl("A", null, false)).toBe(
      "https://dev.envia.com/es-MX/tracking?label=A",
    );
  });

  it("links the customer's guía: its label's stored page, or by number", () => {
    const prod = "https://envia.com/rastreo?label=E1&cntry_code=mx";
    const labels = [{ trackingNumber: "E1", trackUrl: prod }];
    expect(orderTrackingUrl("E1", "DHL", labels, true)).toBe(prod);
    expect(orderTrackingUrl(" E2 ", "Estafeta", labels, true)).toBe(
      "https://envia.com/es-MX/tracking?label=E2",
    );
    expect(orderTrackingUrl(null, "Estafeta", labels, true)).toBeNull();
    expect(orderTrackingUrl("  ", "Estafeta", labels, true)).toBeNull();
  });

  it("doesn't link a guía typed by hand for a carrier Envia doesn't track", () => {
    expect(orderTrackingUrl("D1", "DHL", [], true)).toBeNull();
    expect(orderTrackingUrl("D1", null, [], true)).toBeNull();
  });

  it("offers the next two business days, never weekends", () => {
    // Thursday 10 Dec 2026 (afternoon, Monterrey): Fri 11 and Mon 14.
    expect(pickupDays(new Date("2026-12-10T20:00:00Z"))).toEqual([
      "2026-12-11",
      "2026-12-14",
    ]);
    // Friday: Mon 14 and Tue 15.
    expect(pickupDays(new Date("2026-12-11T18:00:00Z"))).toEqual([
      "2026-12-14",
      "2026-12-15",
    ]);
  });

  it("skips Mexican federal holidays", () => {
    // Thu 24 Dec 2026: Christmas is a Friday → Mon 28 and Tue 29.
    expect(pickupDays(new Date("2026-12-24T18:00:00Z"))).toEqual([
      "2026-12-28",
      "2026-12-29",
    ]);
    // Revolution: 3rd Monday of Nov 2026 is the 16th.
    expect(isMxHoliday("2026-11-16")).toBe(true);
    expect(isMxHoliday("2026-11-20")).toBe(false);
    // Constitution: 1st Monday of Feb 2027 is the 1st; Juárez: Mar 15.
    expect(isMxHoliday("2027-02-01")).toBe(true);
    expect(isMxHoliday("2027-03-15")).toBe(true);
    expect(isMxHoliday("2027-09-16")).toBe(true);
    expect(isMxHoliday("2030-10-01")).toBe(true);
    expect(isMxHoliday("2027-10-01")).toBe(false);
  });

  it("writes a day without the comma some systems add", () => {
    expect(pickupDayText("2026-12-14")).toMatch(/^lun\.? 14 de dic\.?$/);
  });
});
