import { describe, expect, it } from "vitest";
import {
  buckets,
  byKind,
  change,
  operations,
  refundsIn,
  summarize,
  topProducts,
  type SaleOrder,
} from "./aggregate";
import { midnight } from "./periods";

const at = (y: number, m: number, d: number, hour = 12) =>
  new Date(midnight({ y, m, d }).getTime() + hour * 3600_000);

const digital = (fixedCentavos: number | null, labels = 500) => ({
  kind: "digital-label",
  title: "Etiquetas para productos",
  config: {
    material: "bopp-white",
    laminate: "matte",
    shape: "rounded",
    widthIn: 3,
    heightIn: 2,
    unit: "in",
    labels,
  },
  quantity: 1,
  unitCentavos: 100000,
  fixedCentavos,
});
const laser = {
  kind: "laser-label",
  title: "Etiquetas en hoja carta",
  config: { formatId: "30", print: "color", fit: "contain", labels: 300 },
  quantity: 1,
  unitCentavos: 50000,
  fixedCentavos: 15000,
};
const sheets = {
  kind: "catalog",
  title: "Hojas de etiquetas para tu impresora",
  config: { slug: "hojas-laser", variantId: "30", packSheets: 100 },
  quantity: 2,
  unitCentavos: 20000,
  fixedCentavos: null,
};

const orders: SaleOrder[] = [
  {
    id: "a",
    paidAt: at(2026, 12, 1),
    totalCentavos: 115000,
    fulfillment: "shipping",
    stage: "new",
    lines: [digital(15000), { ...sheets, quantity: 0 }].slice(0, 1),
  },
  {
    id: "b",
    paidAt: at(2026, 12, 3),
    totalCentavos: 90000,
    fulfillment: "pickup",
    stage: "ready",
    lines: [laser, sheets],
  },
  {
    id: "c",
    paidAt: at(2026, 12, 3, 22),
    totalCentavos: 200000,
    fulfillment: "pickup",
    stage: "delivered",
    lines: [digital(0, 5000), digital(null)],
  },
];

describe("summarize", () => {
  it("totals sales, before IVA, orders, average and refunds", () => {
    expect(
      summarize(orders, [
        { orderId: "x", at: at(2026, 12, 2), totalCentavos: 61700 },
      ]),
    ).toEqual({
      salesCentavos: 405000,
      salesBeforeIvaCentavos: Math.round(405000 / 1.16),
      orders: 3,
      averageCentavos: 135000,
      refunds: 1,
      refundsCentavos: 61700,
    });
    expect(summarize([], []).averageCentavos).toBeNull();
  });
});

describe("buckets", () => {
  it("has every day of the range, empty ones included, in Monterrey days", () => {
    const series = buckets(
      orders,
      { start: midnight({ y: 2026, m: 12, d: 1 }), end: at(2026, 12, 4, 10) },
      "day",
    );
    expect(series.map((b) => [b.label, b.salesCentavos, b.orders])).toEqual([
      ["1 dic", 115000, 1],
      ["2 dic", 0, 0],
      // 10 pm in Monterrey is the next day in UTC: still the 3rd.
      ["3 dic", 290000, 2],
      ["4 dic", 0, 0],
    ]);
  });
  it("groups by month for the year", () => {
    const series = buckets(
      orders,
      { start: midnight({ y: 2026, m: 11, d: 1 }), end: at(2026, 12, 5) },
      "month",
    );
    expect(series.map((b) => [b.label, b.orders])).toEqual([
      ["nov", 0],
      ["dic", 3],
    ]);
  });
});

describe("byKind", () => {
  it("splits sales by kind of product, largest first", () => {
    expect(
      byKind(orders).map((k) => [k.label, k.salesCentavos, k.orders]),
    ).toEqual([
      ["Para productos (digital)", 300000, 2],
      ["En hoja carta (láser)", 50000, 1],
      ["Tienda", 40000, 1],
    ]);
  });
});

describe("topProducts", () => {
  it("names products by what they are and counts their units", () => {
    const top = topProducts(orders);
    expect(top[0]).toMatchObject({
      name: "BOPP blanco · mate · 3 × 2 in",
      orders: 2,
      units: 6000,
      unitWord: "etiquetas",
      salesCentavos: 300000,
    });
    expect(top.map((t) => t.name)).toContain("30 por hoja · a color");
    expect(top.find((t) => t.kindLabel === "Tienda")).toMatchObject({
      units: 2,
      unitWord: "paquetes",
    });
  });
});

describe("operations", () => {
  it("counts delivery and the job charge collected, waived or unknown", () => {
    expect(operations(orders)).toEqual({
      shipping: 1,
      pickup: 2,
      charged: 2,
      chargedCentavos: 30000,
      waived: 1,
      unknown: 1,
    });
  });
});

it("counts an older line paid several times by its quantity", () => {
  const old: SaleOrder = {
    ...orders[1],
    lines: [{ ...laser, quantity: 3, fixedCentavos: 30000 }],
  };
  expect(operations([old])).toMatchObject({
    charged: 3,
    chargedCentavos: 90000,
  });
});

describe("refundsIn", () => {
  it("counts each order once, by its latest refund, if that falls in the range", () => {
    const range = {
      start: midnight({ y: 2026, m: 12, d: 1 }),
      end: midnight({ y: 2026, m: 12, d: 9 }),
    };
    const rows = [
      // Refunded, taken back, refunded again: one refund.
      { orderId: "a", at: at(2026, 12, 2), totalCentavos: 500000 },
      { orderId: "a", at: at(2026, 12, 3), totalCentavos: 500000 },
      // Latest refund last month: not this period.
      { orderId: "b", at: at(2026, 11, 20), totalCentavos: 1000 },
      { orderId: "c", at: at(2026, 12, 5), totalCentavos: 2000 },
    ];
    expect(
      refundsIn(rows, range).map((r) => [r.orderId, r.totalCentavos]),
    ).toEqual([
      ["a", 500000],
      ["c", 2000],
    ]);
  });
});

describe("change", () => {
  it("compares with the previous period", () => {
    expect(change(118, 100)).toEqual({ pct: 18, dir: "up" });
    expect(change(90, 100)).toEqual({ pct: -10, dir: "down" });
    expect(change(100, 100)).toEqual({ pct: 0, dir: "same" });
    expect(change(5, 0)).toEqual({ pct: null, dir: "up" });
    expect(change(0, 0)).toEqual({ pct: null, dir: "same" });
  });
});
