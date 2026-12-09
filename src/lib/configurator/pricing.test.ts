import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { LAMINATES, MATERIALS } from "./options";
import { cutCostUsd, quoteOrder, sheetCost, sheetPriceUsd } from "./pricing";
import type { LabelConfig } from "./types";

const rates = DEFAULT_SETTINGS.digital;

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
    const price = sheetPriceUsd("satin-gloss", "gloss", perimeter, 8, rates);
    expect(price).toBeCloseTo(0.88501730167676407 / 0.58, 12);
    expect(price).toBeCloseTo(1.5259, 4);
  });
});

describe("sheetCost", () => {
  // Real quote "PAOLA ASHA": 16.7 × 7.9 cm, Papel Brillante + Laminado Mate,
  // 7 per sheet, rectangle cut. Workbook H2 = 0.90574045642003886.
  const w = 16.7 / 2.54;
  const h = 7.9 / 2.54;
  const cost = sheetCost("satin-gloss", "matte", 2 * (w + h), 7, rates);

  it("matches the workbook cost and sale price for a real quote", () => {
    expect(cost.materialUsd).toBe(0.79349056000191021);
    expect(cost.costUsd).toBeCloseTo(0.90574045642003886, 12);
    // B22 shows ROUNDUP(…, 4) = 1.5617; the site keeps the exact value.
    expect(cost.priceUsd).toBeCloseTo(0.90574045642003886 / 0.58, 12);
  });

  it("adds up at every step", () => {
    const { cut } = cost;
    expect(cut.wasteUsd).toBeCloseTo((cut.laborUsd + cut.bladeUsd) * 0.1, 15);
    expect(cut.totalUsd).toBeCloseTo(cutCostUsd(2 * (w + h), 7), 15);
    expect(cost.materialUsd + cut.totalUsd).toBeCloseTo(cost.costUsd, 15);
    expect(cost.costUsd + cost.marginUsd + cost.commissionUsd).toBeCloseTo(
      cost.priceUsd,
      15,
    );
    expect(cost.priceUsd).toBe(
      sheetPriceUsd("satin-gloss", "matte", 2 * (w + h), 7, rates),
    );
  });
});

describe("quoteOrder", () => {
  it("prices the default order", () => {
    expect(quoteOrder(defaults, 19.75, DEFAULT_SETTINGS.digital)).toMatchObject(
      {
        fits: true,
        perSheet: 21,
        sheets: 48,
        labelsDelivered: 1008,
        // The workbook's sheets (1,294.77) plus the 150 MXN job charge.
        subtotal: 1444.77,
        iva: 231.16,
        total: 1675.93,
        unitPrice: 1.66,
      },
    );
  });

  it("charges the minimum sheets from the settings for small orders", () => {
    expect(
      quoteOrder({ ...defaults, labels: 100 }, 19.75, DEFAULT_SETTINGS.digital),
    ).toMatchObject({
      sheets: 10,
      labelsDelivered: 210,
      minimumSheets: 10,
    });
    expect(
      quoteOrder({ ...defaults, labels: 100 }, 19.75, {
        ...DEFAULT_SETTINGS.digital,
        minSheets: 40,
      }),
    ).toMatchObject({ sheets: 40, labelsDelivered: 840 });
  });

  it("adds the per-job charge in pesos, without utilidad or comisión", () => {
    const digital = DEFAULT_SETTINGS.digital;
    const noJob = quoteOrder(defaults, 20, { ...digital, fixedMxn: 0 });
    const job = quoteOrder(defaults, 20, digital);
    expect(job.fixedMxn).toBe(150);
    expect(job.subtotal - noJob.subtotal).toBeCloseTo(150, 2);
    const richer = quoteOrder(defaults, 20, { ...digital, utilidad: 0.4 });
    const richerNoJob = quoteOrder(defaults, 20, {
      ...digital,
      utilidad: 0.4,
      fixedMxn: 0,
    });
    expect(richer.subtotal - richerNoJob.subtotal).toBeCloseTo(150, 2);
  });

  it("applies the FX buffer to the rate", () => {
    const a = quoteOrder(defaults, 20, DEFAULT_SETTINGS.digital);
    const b = quoteOrder(defaults, 20 * 1.02, DEFAULT_SETTINGS.digital);
    expect(b.subtotal).toBeGreaterThan(a.subtotal);
    expect(a.subtotal).toBeCloseTo(a.sheetPriceUsd * 48 * 20 * 1.02 + 150, 1);
  });

  it("orders materials and laminates by cost", () => {
    // Waiver off: near $1,500 a pricier option can lose the job charge.
    const total = (o: Partial<Pick<LabelConfig, "material" | "laminate">>) =>
      quoteOrder({ ...defaults, ...o }, 19.75, {
        ...DEFAULT_SETTINGS.digital,
        waiveFixedFromMxn: 0,
      }).total;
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
      DEFAULT_SETTINGS.digital,
    );
    const circle = quoteOrder(
      { ...defaults, shape: "circle", widthIn: 2, heightIn: 2 },
      19.75,
      DEFAULT_SETTINGS.digital,
    );
    expect(circle.sheetPriceUsd).toBeLessThan(square.sheetPriceUsd);
  });

  it("returns an unpriced quote when the label does not fit", () => {
    expect(
      quoteOrder(
        { ...defaults, widthIn: 10.5, heightIn: 16 },
        19.75,
        DEFAULT_SETTINGS.digital,
      ),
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
                DEFAULT_SETTINGS.digital,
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

it("defaults to today's settings and follows a new utilidad", () => {
  const config = {
    material: "bopp-white",
    laminate: "matte",
    shape: "rectangle",
    widthIn: 3,
    heightIn: 2,
    labels: 1000,
  } as const;
  const today = quoteOrder(config, 20, DEFAULT_SETTINGS.digital);
  expect(quoteOrder(config, 20, DEFAULT_SETTINGS.digital)).toEqual(today);
  const more = quoteOrder(config, 20, {
    ...DEFAULT_SETTINGS.digital,
    utilidad: 0.5,
  });
  // price ∝ 1 / (1 − utilidad − comisión): 0.58 / 0.42
  expect(more.sheetPriceUsd / today.sheetPriceUsd).toBeCloseTo(0.58 / 0.42, 9);
});

describe("job charge waiver", () => {
  const config = {
    material: "bopp-white",
    laminate: "matte",
    shape: "rounded",
    widthIn: 3,
    heightIn: 2,
    labels: 500,
  } as const;
  const digital = DEFAULT_SETTINGS.digital;
  const products = () => {
    const q = quoteOrder(config, 20, { ...digital, waiveFixedFromMxn: 0 });
    return Math.round((q.subtotal - q.fixedMxn) * 100) / 100;
  };

  it("keeps the charge below the threshold", () => {
    const q = quoteOrder(config, 20, {
      ...digital,
      waiveFixedFromMxn: products() + 0.01,
    });
    expect(q.fixedMxn).toBe(digital.fixedMxn);
    expect(q.fixedWaived).toBe(false);
  });

  it("drops it when the labels reach the threshold", () => {
    const amount = products();
    const q = quoteOrder(config, 20, { ...digital, waiveFixedFromMxn: amount });
    expect(q.fixedMxn).toBe(0);
    expect(q.fixedWaived).toBe(true);
    expect(q.subtotal).toBe(amount);
    expect(q.waiveFromMxn).toBe(amount);
  });

  it("never drops it when the threshold is 0", () => {
    const q = quoteOrder(config, 20, { ...digital, waiveFixedFromMxn: 0 });
    expect(q.fixedWaived).toBe(false);
    expect(q.waiveFromMxn).toBeNull();
  });
});
