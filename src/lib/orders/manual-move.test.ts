import { describe, expect, it } from "vitest";
import { manualNoteText, needsReason } from "./manual-move";

describe("needsReason", () => {
  const shipping = (tracked: boolean) =>
    ({ fulfillment: "shipping", tracked }) as const;

  it("never takes a shipping order to Enviado with one click", () => {
    expect(needsReason("ready", shipping(true))).toBe(true);
    expect(needsReason("ready", shipping(false))).toBe(true);
  });

  it("delivers by hand only what Estafeta tracks", () => {
    expect(needsReason("delivered", shipping(true))).toBe(true);
    expect(needsReason("delivered", shipping(false))).toBe(false);
  });

  it("leaves pickups and production alone", () => {
    const pickup = { fulfillment: "pickup", tracked: false } as const;
    expect(needsReason("ready", pickup)).toBe(false);
    expect(needsReason("delivered", pickup)).toBe(false);
    expect(needsReason("in_production", shipping(true))).toBe(false);
  });
});

describe("manualNoteText", () => {
  it("keeps the reason and the note", () => {
    expect(manualNoteText("other_carrier", "DHL")).toBe(
      "Lo enviamos por otra paquetería: DHL",
    );
    expect(manualNoteText("other", "  Se mojó ")).toBe("Se mojó");
    expect(manualNoteText("no_scan")).toBe(
      "La paquetería no escaneó el paquete",
    );
  });
});
