import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { globalItems, lineKind, orderItems } from "./items";
import {
  mtyMonth,
  monthClosed,
  monthRange,
  monthText,
  previousMonth,
  satMonth,
} from "./period";

const keys = DEFAULT_SETTINGS.facturacion;

describe("orderItems", () => {
  const order = {
    lines: [
      {
        kind: "laser-label",
        config: {},
        title: "Etiquetas en hoja carta",
        details: ["30 por hoja", "Color"],
        quantity: 1,
        unitCentavos: 116_000,
      },
      {
        kind: "catalog",
        config: { slug: "impresoras", variantId: "x" },
        title: "Impresora",
        details: [],
        quantity: 2,
        unitCentavos: 300_000,
      },
    ],
    shippingCentavos: 15_000,
    totalCentavos: 116_000 + 600_000 + 15_000,
  };

  it("is each line with its keys and IVA included, plus shipping", () => {
    const items = orderItems(order, keys)!;
    expect(items.map((i) => [i.quantity, i.product.price])).toEqual([
      [1, 1160],
      [2, 3000],
      [1, 150],
    ]);
    expect(items[0].product.description).toBe(
      "Etiquetas en hoja carta · 30 por hoja · Color",
    );
    expect(items[1].product.product_key).toBe("43212100");
    expect(items[2].product.product_key).toBe("78102203");
    expect(items[0].product.taxes).toEqual([{ type: "IVA", rate: 0.16 }]);
  });

  it("refuses an order whose lines don't add up to what was charged", () => {
    expect(orderItems({ ...order, totalCentavos: 1 }, keys)).toBeNull();
  });

  it("knows each line's keys", () => {
    expect(lineKind("digital-label", {})).toBe("digital-label");
    expect(lineKind("catalog", { slug: "software" })).toBe("software");
    expect(lineKind("catalog", { slug: "gone" })).toBe("hojas-laser");
  });

  it("makes each order one ticket of the global", () => {
    expect(globalItems([{ label: "EY-1042", totalCentavos: 50_000 }])).toEqual([
      {
        quantity: 1,
        product: {
          description: "Venta EY-1042",
          product_key: "01010101",
          unit_key: "ACT",
          price: 500,
          tax_included: true,
          taxes: [{ type: "IVA", rate: 0.16 }],
          sku: "EY-1042",
        },
      },
    ]);
  });
});

describe("period", () => {
  it("counts months in Monterrey", () => {
    // 1 Dec 03:00 UTC is still 30 Nov in Monterrey.
    expect(mtyMonth(new Date("2026-12-01T03:00:00Z"))).toBe("2026-11");
    expect(previousMonth("2026-01")).toBe("2025-12");
    expect(monthClosed("2026-11", new Date("2026-12-01T07:00:00Z"))).toBe(true);
    expect(monthClosed("2026-12", new Date("2026-12-15T07:00:00Z"))).toBe(
      false,
    );
    expect(monthRange("2026-12")).toEqual({
      from: new Date("2026-12-01T06:00:00Z"),
      to: new Date("2027-01-01T06:00:00Z"),
    });
    expect(monthText("2026-11")).toBe("noviembre de 2026");
    expect(satMonth("2026-03")).toBe("03");
  });
});
