import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  canSimulateScans,
  enviaTime,
  isCustomerScan,
  trackingEffect,
  trackingQuiet,
  trackingStatusText,
  trackingSummary,
  trackingTarget,
} from "./tracking";
import { verifyEnviaSignature } from "./tracking-signature";

describe("isCustomerScan", () => {
  it("shows the package moving, not problems or noise", () => {
    for (const s of ["Picked Up", "Shipped", "Out for Delivery", "Delivered"])
      expect(isCustomerScan(s), s).toBe(true);
    for (const s of ["Lost", "Damaged", "Returned", "Created", "Whatever"])
      expect(isCustomerScan(s), s).toBe(false);
  });
});

describe("trackingEffect", () => {
  it("knows Envia's statuses, whatever the case", () => {
    expect(trackingEffect("Picked Up")).toBe("carrier");
    expect(trackingEffect("shipped")).toBe("carrier");
    expect(trackingEffect("Out for Delivery")).toBe("carrier");
    expect(trackingEffect("Delivered")).toBe("delivered");
    expect(trackingEffect("Returned")).toBe("problem");
    expect(trackingEffect("Address error")).toBe("problem");
    expect(trackingEffect("Canceled")).toBe("problem");
    expect(trackingEffect("Created")).toBe("none");
    expect(trackingEffect("Something new")).toBe("none");
  });

  it("says statuses in Spanish, unknown ones as sent", () => {
    expect(trackingStatusText("Picked Up")).toBe("Recolectado");
    expect(trackingStatusText("Something new")).toBe("Something new");
  });
});

describe("trackingTarget", () => {
  it("the carrier having it ships Nuevo and En producción orders", () => {
    expect(trackingTarget("new", "carrier")).toBe("ready");
    expect(trackingTarget("in_production", "carrier")).toBe("ready");
    expect(trackingTarget("ready", "carrier")).toBeNull();
    expect(trackingTarget("delivered", "carrier")).toBeNull();
  });

  it("a delivery delivers, even if a scan was missed", () => {
    expect(trackingTarget("in_production", "delivered")).toBe("delivered");
    expect(trackingTarget("ready", "delivered")).toBe("delivered");
  });

  it("never moves refunded or delivered orders, nor on problems", () => {
    expect(trackingTarget("refunded", "delivered")).toBeNull();
    expect(trackingTarget("delivered", "delivered")).toBeNull();
    expect(trackingTarget("ready", "problem")).toBeNull();
    expect(trackingTarget("new", "none")).toBeNull();
  });
});

describe("trackingQuiet", () => {
  const now = new Date("2026-12-14T18:00:00Z");
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);

  it("warns after 5 days in Enviado without a scan", () => {
    expect(trackingQuiet("ready", daysAgo(6), null, now)).toBe(true);
    expect(trackingQuiet("ready", daysAgo(2), null, now)).toBe(false);
    expect(trackingQuiet("ready", null, daysAgo(6), now)).toBe(true);
    expect(trackingQuiet("delivered", daysAgo(9), null, now)).toBe(false);
  });
});

describe("verifyEnviaSignature", () => {
  const secret = "a".repeat(64);
  const body = '{"type":"tracking.simple"}';
  const now = 1_797_000_000_000;
  const sign = (ts: string, event = "tracking.simple", b = body) =>
    `v1=${createHmac("sha256", secret).update(`${ts}.${event}.${b}`).digest("hex")}`;
  const base = {
    secret,
    timestamp: String(now),
    event: "tracking.simple",
    body,
    now,
  };

  it("accepts Envia's signature", () => {
    expect(
      verifyEnviaSignature({ ...base, signature: sign(String(now)) }),
    ).toBe(true);
  });

  it("reads a timestamp in seconds too", () => {
    const ts = String(Math.floor(now / 1000));
    expect(
      verifyEnviaSignature({ ...base, timestamp: ts, signature: sign(ts) }),
    ).toBe(true);
  });

  it("refuses a changed body, another event, a bad header or an old call", () => {
    const signature = sign(String(now));
    expect(verifyEnviaSignature({ ...base, signature, body: body + " " })).toBe(
      false,
    );
    expect(
      verifyEnviaSignature({ ...base, signature, event: "surcharge" }),
    ).toBe(false);
    expect(verifyEnviaSignature({ ...base, signature: "v1=zz" })).toBe(false);
    expect(verifyEnviaSignature({ ...base, signature: null })).toBe(false);
    const old = String(now - 11 * 60_000);
    expect(
      verifyEnviaSignature({ ...base, timestamp: old, signature: sign(old) }),
    ).toBe(false);
    expect(verifyEnviaSignature({ ...base, secret: "", signature })).toBe(
      false,
    );
  });
});

describe("trackingSummary", () => {
  const now = new Date("2026-12-14T18:00:00Z");
  const base = {
    tracked: true,
    shippedAt: null,
    now,
    ago: () => "hace 2 h",
  };

  it("only for orders Estafeta tracks, and not refunded", () => {
    expect(
      trackingSummary({
        ...base,
        tracked: false,
        stage: "ready",
        lastScan: null,
      }),
    ).toBeNull();
    expect(
      trackingSummary({ ...base, stage: "refunded", lastScan: null }),
    ).toBeNull();
  });

  it("says what the next scan does and the latest one", () => {
    expect(
      trackingSummary({
        ...base,
        stage: "ready",
        lastScan: { status: "Picked Up", location: "Monterrey", at: now },
      }),
    ).toEqual({
      waitingFor: "Entregado",
      lastScan: "Recolectado · Monterrey · hace 2 h",
      warning: null,
    });
    expect(
      trackingSummary({ ...base, stage: "in_production", lastScan: null }),
    ).toMatchObject({ waitingFor: "Enviado", lastScan: null });
  });

  it("warns on problems and on quiet shipments", () => {
    expect(
      trackingSummary({
        ...base,
        stage: "ready",
        lastScan: { status: "Returned", location: null, at: now },
      })?.warning,
    ).toContain("Devuelto");
    expect(
      trackingSummary({
        ...base,
        stage: "ready",
        lastScan: null,
        shippedAt: new Date(now.getTime() - 6 * 86_400_000),
      })?.warning,
    ).toContain("hace 6 días");
  });
});

describe("canSimulateScans", () => {
  it("is off in production only", () => {
    expect(canSimulateScans("production")).toBe(false);
    expect(canSimulateScans("preview")).toBe(true);
    expect(canSimulateScans(undefined)).toBe(true);
  });
});

describe("enviaTime", () => {
  it("keeps zoned ISO times and reads zone-less ones as Mexico City", () => {
    expect(enviaTime("2026-12-14T18:00:00.000Z")?.toISOString()).toBe(
      "2026-12-14T18:00:00.000Z",
    );
    expect(enviaTime("2026-12-14T12:00:00-06:00")?.toISOString()).toBe(
      "2026-12-14T18:00:00.000Z",
    );
    expect(enviaTime("2026-12-14 12:00:00")?.toISOString()).toBe(
      "2026-12-14T18:00:00.000Z",
    );
    expect(enviaTime("2026-12-14 12:00")?.toISOString()).toBe(
      "2026-12-14T18:00:00.000Z",
    );
    expect(enviaTime("nope")).toBeNull();
    expect(enviaTime(null)).toBeNull();
  });
});
