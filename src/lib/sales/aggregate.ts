// The sales dashboard's numbers from paid orders and their lines. Pure.
import {
  PRODUCTS,
  findVariant,
  type ProductSlug,
} from "@/lib/catalog/products";
import { MATERIALS } from "@/lib/configurator/options";
import { IVA_RATE } from "@/lib/configurator/pricing-config";
import { staffLabel } from "@/lib/label-kinds";
import { findLaserFormat, formatInches } from "@/lib/laser/formats";
import type { Customer } from "./insights";
import { MONTHS, localDate, type Range } from "./periods";

export interface SaleLine {
  kind: string;
  title: string;
  config: unknown;
  quantity: number;
  /** IVA included. */
  unitCentavos: number;
  /** The job charge paid (0 = waived); null = catalog or not recorded. */
  fixedCentavos: number | null;
  /** The line's frozen print settings (laser: its minimum sheets). */
  printSpec?: unknown;
}

export interface SaleOrder {
  id: string;
  paidAt: Date;
  /** IVA and shipping included. */
  totalCentavos: number;
  fulfillment: "pickup" | "shipping";
  stage: string;
  lines: SaleLine[];
  /** Who placed it (insights.ts); absent: counted as its own customer. */
  customer?: Customer;
}

export interface RefundRow {
  orderId: string;
  at: Date;
  totalCentavos: number;
}

/**
 * Refunds in a range, one per order: an order refunded, taken back and
 * refunded again has several refund events; its latest one counts.
 */
export function refundsIn(rows: RefundRow[], range: Range): RefundRow[] {
  const latest = new Map<string, RefundRow>();
  for (const r of rows) {
    const seen = latest.get(r.orderId);
    if (!seen || r.at > seen.at) latest.set(r.orderId, r);
  }
  return [...latest.values()].filter(
    (r) => r.at >= range.start && r.at < range.end,
  );
}

export interface Summary {
  salesCentavos: number;
  salesBeforeIvaCentavos: number;
  orders: number;
  averageCentavos: number | null;
  refunds: number;
  refundsCentavos: number;
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const lineCentavos = (l: SaleLine) => l.unitCentavos * l.quantity;
const isCustom = (kind: string) =>
  kind === "digital-label" || kind === "laser-label";

export function summarize(orders: SaleOrder[], refunds: RefundRow[]): Summary {
  const salesCentavos = sum(orders.map((o) => o.totalCentavos));
  return {
    salesCentavos,
    salesBeforeIvaCentavos: Math.round(salesCentavos / (1 + IVA_RATE)),
    orders: orders.length,
    averageCentavos: orders.length
      ? Math.round(salesCentavos / orders.length)
      : null,
    refunds: refunds.length,
    refundsCentavos: sum(refunds.map((r) => r.totalCentavos)),
  };
}

export interface Bucket {
  key: string;
  label: string;
  salesCentavos: number;
  orders: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Sales per Monterrey day (or month) across the whole range, empty ones
 * included, oldest first.
 */
export function buckets(
  orders: SaleOrder[],
  range: Range,
  bucket: "day" | "month",
): Bucket[] {
  const keyOf = (at: Date) => {
    const d = localDate(at);
    return bucket === "day"
      ? `${d.y}-${pad(d.m)}-${pad(d.d)}`
      : `${d.y}-${pad(d.m)}`;
  };
  const out = new Map<string, Bucket>();
  const first = localDate(range.start);
  const last = localDate(new Date(range.end.getTime() - 1));
  // Walk calendar days/months in UTC dates (no time zone involved).
  const cursor = new Date(
    Date.UTC(first.y, first.m - 1, bucket === "day" ? first.d : 1),
  );
  const stop = Date.UTC(last.y, last.m - 1, bucket === "day" ? last.d : 1);
  while (cursor.getTime() <= stop) {
    const y = cursor.getUTCFullYear();
    const m = cursor.getUTCMonth() + 1;
    const d = cursor.getUTCDate();
    const key =
      bucket === "day" ? `${y}-${pad(m)}-${pad(d)}` : `${y}-${pad(m)}`;
    out.set(key, {
      key,
      label: bucket === "day" ? `${d} ${MONTHS[m - 1]}` : MONTHS[m - 1],
      salesCentavos: 0,
      orders: 0,
    });
    if (bucket === "day") cursor.setUTCDate(cursor.getUTCDate() + 1);
    else cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  for (const o of orders) {
    const b = out.get(keyOf(o.paidAt));
    if (!b) continue;
    b.salesCentavos += o.totalCentavos;
    b.orders += 1;
  }
  return [...out.values()];
}

type KindId = "digital" | "laser" | "tienda";

const kindOf = (kind: string): KindId =>
  kind === "digital-label"
    ? "digital"
    : kind === "laser-label"
      ? "laser"
      : "tienda";

const KIND_LABEL: Record<KindId, string> = {
  digital: staffLabel("digital"),
  laser: staffLabel("laser"),
  tienda: "Tienda",
};

/** Sales (line amounts, IVA included) per kind of product, largest first. */
export function byKind(orders: SaleOrder[]) {
  const rows = (["digital", "laser", "tienda"] as const).map((kind) => {
    const lines = orders.flatMap((o) =>
      o.lines.filter((l) => kindOf(l.kind) === kind).map((l) => ({ o, l })),
    );
    return {
      kind,
      label: KIND_LABEL[kind],
      salesCentavos: sum(lines.map(({ l }) => lineCentavos(l))),
      orders: new Set(lines.map(({ o }) => o.id)).size,
    };
  });
  return rows.sort((a, b) => b.salesCentavos - a.salesCentavos);
}

const LAMINATE_SHORT: Record<string, string> = {
  none: "sin laminar",
  gloss: "brillante",
  matte: "mate",
};

/** What a line is, in a few words, and what its units are. */
function describe(l: SaleLine): {
  name: string;
  units: number;
  unitWord: string;
} {
  const c = (l.config ?? {}) as Record<string, unknown>;
  const labels = typeof c.labels === "number" ? c.labels * l.quantity : 0;
  if (l.kind === "digital-label") {
    const material =
      MATERIALS.find((m) => m.id === c.material)?.label ?? l.title;
    const laminate = LAMINATE_SHORT[String(c.laminate)] ?? "";
    const size =
      typeof c.widthIn === "number" && typeof c.heightIn === "number"
        ? `${formatInches(c.widthIn)} × ${formatInches(c.heightIn)} in`
        : "";
    return {
      name: [material, laminate, size].filter(Boolean).join(" · "),
      units: labels,
      unitWord: "etiquetas",
    };
  }
  if (l.kind === "laser-label") {
    const format = findLaserFormat(String(c.formatId));
    const print = c.print === "bw" ? "B/N" : "a color";
    return {
      name: format ? `${format.perSheet} por hoja · ${print}` : l.title,
      units: labels,
      unitWord: "etiquetas",
    };
  }
  const product = PRODUCTS.find((p) => p.slug === (c.slug as ProductSlug));
  if (!product) return { name: l.title, units: l.quantity, unitWord: "piezas" };
  const variant = findVariant(product, c.variantId as string | undefined);
  return {
    name: `${product.name} · ${variant.label}`,
    units: l.quantity,
    unitWord: product.slug === "hojas-laser" ? "paquetes" : "piezas",
  };
}

/** The best-selling products by sales, with how many orders and units. */
export function topProducts(orders: SaleOrder[], n = 5) {
  const rows = new Map<
    string,
    {
      name: string;
      kindLabel: string;
      orderIds: Set<string>;
      units: number;
      unitWord: string;
      salesCentavos: number;
    }
  >();
  for (const o of orders) {
    for (const l of o.lines) {
      const d = describe(l);
      const kindLabel = KIND_LABEL[kindOf(l.kind)];
      const key = `${kindLabel}|${d.name}`;
      const row = rows.get(key) ?? {
        name: d.name,
        kindLabel,
        orderIds: new Set<string>(),
        units: 0,
        unitWord: d.unitWord,
        salesCentavos: 0,
      };
      row.orderIds.add(o.id);
      row.units += d.units;
      row.salesCentavos += lineCentavos(l);
      rows.set(key, row);
    }
  }
  return [...rows.values()]
    .sort((a, b) => b.salesCentavos - a.salesCentavos)
    .slice(0, n)
    .map(({ orderIds, ...row }) => ({ ...row, orders: orderIds.size }));
}

/** Delivery split and how often custom lines paid the job charge. */
export function operations(orders: SaleOrder[]) {
  let charged = 0;
  let chargedCentavos = 0;
  let waived = 0;
  let unknown = 0;
  for (const l of orders.flatMap((o) => o.lines)) {
    if (!isCustom(l.kind)) continue;
    // By quantity: a line paid several times (before the one-per-line cap)
    // paid the charge once per unit.
    if (l.fixedCentavos === null) unknown += l.quantity;
    else if (l.fixedCentavos === 0) waived += l.quantity;
    else {
      charged += l.quantity;
      chargedCentavos += l.fixedCentavos * l.quantity;
    }
  }
  return {
    shipping: orders.filter((o) => o.fulfillment === "shipping").length,
    pickup: orders.filter((o) => o.fulfillment === "pickup").length,
    charged,
    chargedCentavos,
    waived,
    unknown,
  };
}

/** Change vs the previous period; no percentage when it was 0. */
export function change(
  current: number,
  previous: number,
): { pct: number | null; dir: "up" | "down" | "same" } {
  const dir = current > previous ? "up" : current < previous ? "down" : "same";
  if (previous === 0) return { pct: null, dir };
  return { pct: Math.round(((current - previous) / previous) * 100), dir };
}
