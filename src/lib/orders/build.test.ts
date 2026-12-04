import { describe, expect, it } from "vitest";
import { PRODUCTS } from "@/lib/catalog/products";
import type { CartItem } from "@/lib/cart/types";
import {
  buildOrderLines,
  orderTotalCentavos,
  stripeLineItems,
  toCentavos,
} from "./build";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";

const ctx = { mxnPerUsd: 18, settings: DEFAULT_SETTINGS };
const designId = "0b6b2c1e-4f3a-4c2e-9d1a-2f5e6a7b8c9d";

// A catalog variant with a null price ("Precio por confirmar").
const unpricedProduct = PRODUCTS.find((p) =>
  p.variants.some((v) => v.priceMxn === null && v.priceUsd === undefined),
)!;
const unpricedVariant = unpricedProduct.variants.find(
  (v) => v.priceMxn === null && v.priceUsd === undefined,
)!;

const label = (id: string, design: unknown, quantity = 1): CartItem => ({
  id,
  kind: "digital-label",
  quantity,
  addedAt: "2026-12-02T00:00:00.000Z",
  config: {
    material: "bopp-white",
    laminate: "matte",
    shape: "rounded",
    widthIn: 3,
    heightIn: 2,
    marginIn: 0.0625,
    unit: "in",
    labels: 1008,
    design,
  },
});

const catalog = (id: string): CartItem => ({
  id,
  kind: "catalog",
  quantity: 2,
  addedAt: "2026-12-02T00:00:00.000Z",
  config: { slug: unpricedProduct.slug, variantId: unpricedVariant.id },
});

const fileRef = { designFileId: designId, fileName: "logo.pdf", format: "pdf" };

describe("toCentavos", () => {
  it("rounds to the nearest centavo", () => {
    expect(toCentavos(1234.5)).toBe(123450);
    expect(toCentavos(0.105)).toBe(11);
    expect(toCentavos(99.999)).toBe(10000);
  });
});

describe("buildOrderLines", () => {
  it("freezes priced lines and leaves unpriced ones out", () => {
    const { lines, problems } = buildOrderLines(
      [catalog("c1"), label("l1", fileRef, 3)],
      ctx,
      new Set([designId]),
    );
    expect(problems).toEqual([]);
    expect(lines).toHaveLength(1);
    const [line] = lines;
    expect(line.cartLineId).toBe("l1");
    expect(line.position).toBe(0);
    expect(line.kind).toBe("digital-label");
    expect(line.quantity).toBe(3);
    expect(line.designFileId).toBe(designId);
    expect(line.title.length).toBeGreaterThan(0);
    expect(Number.isInteger(line.unitCentavos)).toBe(true);
    expect(line.unitCentavos).toBeGreaterThan(0);
  });

  it("reports a legacy inline design", () => {
    const legacy = {
      pathname: "designs/logo-AbC.pdf",
      fileName: "logo.pdf",
      format: "pdf",
      sizeBytes: 10,
    };
    const { lines, problems } = buildOrderLines(
      [label("l1", legacy)],
      ctx,
      new Set(),
    );
    expect(lines).toEqual([]);
    expect(problems).toEqual([{ lineId: "l1", reason: "legacy-design" }]);
  });

  it("reports a design the payer may not use", () => {
    const { problems } = buildOrderLines(
      [label("l1", fileRef)],
      ctx,
      new Set(),
    );
    expect(problems).toEqual([{ lineId: "l1", reason: "design-unavailable" }]);
  });
});

describe("totals and Stripe line items", () => {
  const draft = {
    cartLineId: "l1",
    position: 0,
    kind: "digital-label",
    config: {},
    title: "Etiquetas personalizadas",
    details: ["Satín brillante", "2 in × 2 in"],
    quantity: 3,
    unitCentavos: 123456,
    designFileId: null,
  };

  it("sums unit × quantity", () => {
    expect(
      orderTotalCentavos([draft, { ...draft, unitCentavos: 100, quantity: 1 }]),
    ).toBe(370468);
  });

  it("builds MXN price_data lines", () => {
    expect(stripeLineItems([draft])).toEqual([
      {
        quantity: 3,
        price_data: {
          currency: "mxn",
          unit_amount: 123456,
          product_data: {
            name: "Etiquetas personalizadas",
            description: "Satín brillante · 2 in × 2 in",
          },
        },
      },
    ]);
  });

  it("omits an empty description (Stripe rejects empty strings)", () => {
    const [item] = stripeLineItems([{ ...draft, details: [] }]);
    expect(item.price_data?.product_data).toEqual({
      name: "Etiquetas personalizadas",
    });
  });
});
