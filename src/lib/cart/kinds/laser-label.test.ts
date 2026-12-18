import { describe, expect, it } from "vitest";
import { parseItem, parseNewItem, priceItem, describeItem } from "./index";
import { quoteLaserLabels } from "@/lib/laser/pricing";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";

const design = {
  designFileId: "0b6f7c1e-0000-4000-8000-0000000000aa",
  fileName: "logo.pdf",
  format: "pdf",
} as const;
const config = {
  formatId: "50",
  print: "bw",
  fit: "contain",
  labels: 1000,
  design,
};

describe("laser-label kind", () => {
  it("accepts a current format with an uploaded design", () => {
    expect(
      parseNewItem({ kind: "laser-label", config, quantity: 1 }),
    ).not.toBeNull();
    expect(
      parseNewItem({
        kind: "laser-label",
        config: { ...config, formatId: "999" },
        quantity: 1,
      }),
    ).toBeNull();
  });

  it("prices like the laser quote", () => {
    const item = { kind: "laser-label" as const, config };
    expect(priceItem(item, { mxnPerUsd: 20, settings: DEFAULT_SETTINGS })).toBe(
      quoteLaserLabels(
        { formatId: "50", print: "bw", labels: 1000 },
        20,
        DEFAULT_SETTINGS.laser,
      ).total,
    );
  });

  it("describes the line for the cart, emails and the panel", () => {
    const d = describeItem({ kind: "laser-label", config });
    expect(d.title).toBe("Etiquetas en hoja carta");
    expect(d.details).toEqual([
      "Chica · 1½ × 1″ · 50 por hoja",
      "Blanco y negro · Completo, con bordes",
      "1,000 etiquetas (20 hojas)",
      "Archivo: logo.pdf",
    ]);
    expect(d.editable).toBe(true);
  });

  it("says a design fitted without asking is adjusted, not cropped", () => {
    const auto = { ...config, fit: "cover" as const, fitAuto: true as const };
    expect(
      parseNewItem({ kind: "laser-label", config: auto, quantity: 1 }),
    ).not.toBeNull();
    expect(
      describeItem({ kind: "laser-label", config: auto }).details,
    ).toContain("Blanco y negro · Ajustada a la etiqueta");
    // Chosen by the customer: their choice, as before.
    expect(
      describeItem({ kind: "laser-label", config: { ...config, fit: "cover" } })
        .details,
    ).toContain("Blanco y negro · Llenar y recortar");
  });

  it("keeps a retired format in the cart, unpriced and explained", () => {
    const stored = parseItem({
      id: "l1",
      kind: "laser-label",
      config: { ...config, formatId: "999" },
      quantity: 1,
      addedAt: "2026-12-03T00:00:00Z",
    });
    expect(stored).not.toBeNull();
    expect(
      priceItem(stored!, { mxnPerUsd: 20, settings: DEFAULT_SETTINGS }),
    ).toBeNull();
    expect(describeItem(stored!).details).toContain(
      "Este formato ya no está disponible",
    );
    expect(describeItem(stored!).editable).toBe(false);
    expect(describeItem(stored!).unavailable).toBe(true);
  });
});
