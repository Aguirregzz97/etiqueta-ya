import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import {
  mtyToday,
  mxPhone,
  nextBusinessDay,
  originMissing,
  pickupOverdue,
  pickupText,
  splitStreet,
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
