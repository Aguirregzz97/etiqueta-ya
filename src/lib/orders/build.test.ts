import type { ShippingChoice } from "@/lib/shipping/choices";
import { describe, expect, it } from "vitest";
import {
  PRODUCTS,
  variantPriceMxn,
  type Variant,
} from "@/lib/catalog/products";
import type { CartItem } from "@/lib/cart/types";
import {
  MAX_CHECKOUT_CENTAVOS,
  buildOrderLines,
  checkoutLimit,
  orderTotalCentavos,
  stripeShippingOptions,
  stripeLineItems,
  toCentavos,
} from "./build";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";

const ctx = { mxnPerUsd: 18, settings: DEFAULT_SETTINGS };
const designId = "0b6b2c1e-4f3a-4c2e-9d1a-2f5e6a7b8c9d";

// A catalog variant with a null price ("Precio por confirmar").
const unpriced = (v: Variant) =>
  variantPriceMxn(v, 20, DEFAULT_SETTINGS.tienda) === null;
const unpricedProduct = PRODUCTS.find((p) => p.variants.some(unpriced))!;
const unpricedVariant = unpricedProduct.variants.find(unpriced)!;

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

  it("freezes the sheet layout a laser line was priced with", () => {
    const laser: CartItem = {
      id: "z1",
      kind: "laser-label",
      config: {
        formatId: "80",
        print: "bw",
        fit: "contain",
        labels: 800,
        design: fileRef,
      },
      quantity: 1,
      addedAt: "2026-12-01T00:00:00.000Z",
    };
    const { lines, problems } = buildOrderLines(
      [laser, catalog("c1")],
      ctx,
      new Set([designId]),
    );
    expect(problems).toEqual([]);
    expect(lines[0].printSpec).toEqual({
      layout: ctx.settings.laser.formats["80"],
      minSheets: ctx.settings.laser.minSheets,
    });
  });

  it("freezes the planilla a digital line was priced with", () => {
    const { lines } = buildOrderLines(
      [label("l1", fileRef, 1)],
      ctx,
      new Set([designId]),
    );
    expect(lines[0].printSpec).toEqual({
      sheetMarginXIn: ctx.settings.digital.sheetMarginXIn,
      sheetMarginYIn: ctx.settings.digital.sheetMarginYIn,
      labelGapMm: ctx.settings.digital.labelGapMm,
      minSheets: ctx.settings.digital.minSheets,
      markClearanceMm: ctx.settings.digital.markClearanceMm,
      layoutVersion: 2,
    });
  });

  it("records the job charge each custom line paid", () => {
    const sheets = PRODUCTS.find((p) => p.slug === "hojas-laser")!;
    const blank: CartItem = {
      id: "b",
      kind: "catalog",
      config: {
        slug: "hojas-laser",
        variantId: sheets.variants[0].id,
        packSheets: 100,
      },
      quantity: 1,
      addedAt: "2026-12-01T00:00:00.000Z",
    };
    // Waiver off: the sample label pays the charge.
    const charged = buildOrderLines(
      [label("d", fileRef), blank],
      {
        ...ctx,
        settings: {
          ...DEFAULT_SETTINGS,
          digital: { ...DEFAULT_SETTINGS.digital, waiveFixedFromMxn: 0 },
        },
      },
      new Set([designId]),
    ).lines;
    expect(charged[0].fixedCentavos).toBe(
      Math.round(DEFAULT_SETTINGS.digital.fixedMxn * 100),
    );
    expect(charged[1].fixedCentavos).toBeNull();
    // A threshold every line passes: waived, recorded as 0.
    const waived = buildOrderLines(
      [label("d", fileRef)],
      {
        ...ctx,
        settings: {
          ...DEFAULT_SETTINGS,
          digital: { ...DEFAULT_SETTINGS.digital, waiveFixedFromMxn: 0.01 },
        },
      },
      new Set([designId]),
    ).lines;
    expect(waived[0].fixedCentavos).toBe(0);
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

describe("checkoutLimit", () => {
  const max = MAX_CHECKOUT_CENTAVOS / 100;
  it("is ok up to the maximum and skips unpriced lines", () => {
    expect(
      checkoutLimit([
        { unitPrice: max, quantity: 1 },
        { unitPrice: null, quantity: 999 },
      ]),
    ).toBe("ok");
  });
  it("totals per-unit centavos times quantity, like checkout", () => {
    // 3 × 333,333.333 rounds per unit to 333,333.33 each: 999,999.99, ok.
    expect(checkoutLimit([{ unitPrice: 333_333.333, quantity: 3 }])).toBe("ok");
    expect(
      checkoutLimit([
        { unitPrice: 600_000, quantity: 1 },
        { unitPrice: 400_000, quantity: 1 },
      ]),
    ).toBe("order");
  });
  it("says when a single line is already too large", () => {
    expect(
      checkoutLimit([
        { unitPrice: 10, quantity: 1 },
        { unitPrice: 2_000, quantity: 999 },
      ]),
    ).toBe("line");
  });
});

describe("stripeShippingOptions", () => {
  const choice = (over: Partial<ShippingChoice>): ShippingChoice => ({
    speed: "standard",
    mxn: 206,
    days: 5,
    carrier: "estafeta",
    carrierName: "Estafeta",
    service: "ground",
    serviceName: "Estafeta Terrestre",
    quoteMxn: 176,
    ...over,
  });

  it("names each speed and charges it IVA included, with the estimate", () => {
    const [standard, express] = stripeShippingOptions([
      choice({}),
      choice({ speed: "express", mxn: 222, days: 1 }),
    ]).map((o) => o.shipping_rate_data!);
    expect(standard).toMatchObject({
      type: "fixed_amount",
      display_name: "Envío estándar",
      fixed_amount: { amount: 20600, currency: "mxn" },
      tax_behavior: "inclusive",
      delivery_estimate: {
        minimum: { unit: "day", value: 5 },
        maximum: { unit: "day", value: 5 },
      },
    });
    expect(express.display_name).toBe("Envío express");
  });

  it("offers free shipping when nothing ships", () => {
    const [none] = stripeShippingOptions([
      choice({ carrier: null, mxn: 0, days: null }),
    ]).map((o) => o.shipping_rate_data!);
    expect(none.fixed_amount?.amount).toBe(0);
    expect(none.delivery_estimate).toBeUndefined();
  });
});

describe("checkoutLimit with shipping", () => {
  it("counts the shipping toward the maximum", () => {
    const lines = [{ unitPrice: 999_999.0, quantity: 1 }];
    expect(checkoutLimit(lines)).toBe("ok");
    expect(checkoutLimit(lines, 15000)).toBe("order");
  });
});
