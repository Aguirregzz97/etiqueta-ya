import { describe, expect, it } from "vitest";
import { LAMINATES, MATERIALS } from "./options";
import { cutCostUsd, quoteOrder, sheetPriceUsd } from "./pricing";
import type { LabelConfig } from "./types";

const defaults = {
  material: "satin-gloss",
  laminate: "none",
  shape: "rounded",
  widthIn: 3,
  heightIn: 2,
  labels: 1000,
} as const;

describe("workbook formulas", () => {
  // Workbook example: 4.25 × 3.687 in, 2 mm gap → 8 per sheet, rectangle cut.
  const perimeter = 2 * (4.25 + 3.687);

  it("matches the cut cost (Costos Corte D12)", () => {
    expect(cutCostUsd(perimeter, 8)).toBeCloseTo(0.11276024759485381, 12);
  });

  it("matches the sheet sale price (Cotizador Planillas B22)", () => {
    const price = sheetPriceUsd("satin-gloss", "gloss", perimeter, 8);
    expect(price).toBeCloseTo(0.88501730167676407 / 0.58, 12);
    expect(price).toBeCloseTo(1.5259, 4);
  });
});

describe("quoteOrder", () => {
  it("prices the default order", () => {
    expect(quoteOrder(defaults, 19.75)).toMatchObject({
      fits: true,
      perSheet: 21,
      sheets: 48,
      labelsDelivered: 1008,
      belowMinimum: false,
      subtotal: 1294.77,
      iva: 207.16,
      total: 1501.93,
      unitPrice: 1.49,
    });
  });

  it("charges the 40-sheet minimum for small orders", () => {
    expect(quoteOrder({ ...defaults, labels: 100 }, 19.75)).toMatchObject({
      sheets: 40,
      labelsDelivered: 840,
      belowMinimum: true,
    });
  });

  it("applies the FX buffer to the rate", () => {
    const a = quoteOrder(defaults, 20);
    const b = quoteOrder(defaults, 20 * 1.02);
    expect(b.subtotal).toBeGreaterThan(a.subtotal);
    expect(a.subtotal).toBeCloseTo(a.sheetPriceUsd * 48 * 20 * 1.02, 1);
  });

  it("orders materials and laminates by cost", () => {
    const total = (o: Partial<Pick<LabelConfig, "material" | "laminate">>) =>
      quoteOrder({ ...defaults, ...o }, 19.75).total;
    expect(total({ material: "bopp-white" })).toBeGreaterThan(total({}));
    expect(total({ laminate: "gloss" })).toBeGreaterThan(total({}));
    expect(total({ laminate: "matte" })).toBeGreaterThan(
      total({ laminate: "gloss" }),
    );
  });

  it("charges less cut for a circle than for its bounding square", () => {
    const square = quoteOrder(
      { ...defaults, shape: "rectangle", widthIn: 2, heightIn: 2 },
      19.75,
    );
    const circle = quoteOrder(
      { ...defaults, shape: "circle", widthIn: 2, heightIn: 2 },
      19.75,
    );
    expect(circle.sheetPriceUsd).toBeLessThan(square.sheetPriceUsd);
  });

  it("returns an unpriced quote when the label does not fit", () => {
    expect(
      quoteOrder({ ...defaults, widthIn: 10.5, heightIn: 16 }, 19.75),
    ).toMatchObject({ fits: false, total: 0, sheets: 0 });
  });

  it("breakdown lines always add up to the total", () => {
    const sizes = [
      [1, 1],
      [2.5, 1.75],
      [3.3, 2.2],
      [4, 6],
      [11.9, 0.7],
    ] as const;
    for (const material of MATERIALS) {
      for (const laminate of LAMINATES) {
        for (const labels of [1, 500, 1000, 12345]) {
          for (const rate of [17.5, 19.7268]) {
            for (const [widthIn, heightIn] of sizes) {
              const q = quoteOrder(
                {
                  ...defaults,
                  material: material.id,
                  laminate: laminate.id,
                  widthIn,
                  heightIn,
                  labels,
                },
                rate,
              );
              const cents =
                Math.round(q.subtotal * 100) + Math.round(q.iva * 100);
              expect(
                cents,
                JSON.stringify({ material, laminate, labels, rate, widthIn }),
              ).toBe(Math.round(q.total * 100));
            }
          }
        }
      }
    }
  });
});
