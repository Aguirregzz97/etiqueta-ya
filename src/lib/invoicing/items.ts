// An order as invoice lines (conceptos): one per order line with its SAT
// keys from Ajustes → Facturación, plus shipping; prices IVA included, as
// charged. And the factura global's lines: one per order (ticket). Pure.
import { PRODUCT_SLUGS, type ProductSlug } from "@/lib/catalog/products";
import type { InvoiceLineKind, InvoicingSettings } from "@/lib/settings/schema";

export const IVA_RATE = 0.16;

/** A Facturapi invoice item (concepto), IVA included in `price`. */
export interface InvoiceItem {
  quantity: number;
  product: {
    description: string;
    product_key: string;
    unit_key: string;
    price: number;
    tax_included: true;
    taxes: { type: "IVA"; rate: number }[];
    sku?: string;
  };
}

export interface InvoiceLine {
  kind: string;
  config: unknown;
  title: string;
  details: string[];
  quantity: number;
  /** IVA included. */
  unitCentavos: number;
}

/** Which keys a line takes: custom labels by kind, products by slug. */
export function lineKind(kind: string, config: unknown): InvoiceLineKind {
  if (kind === "digital-label" || kind === "laser-label") return kind;
  const slug = (config as { slug?: unknown } | null)?.slug;
  if (PRODUCT_SLUGS.includes(slug as ProductSlug)) return slug as ProductSlug;
  // A product from before the catalog's slugs: the closest, labels.
  return "hojas-laser";
}

const MAX_DESCRIPTION = 1000;

const item = (
  description: string,
  quantity: number,
  centavos: number,
  keys: { product: string; unit: string },
  sku?: string,
): InvoiceItem => ({
  quantity,
  product: {
    description: description.slice(0, MAX_DESCRIPTION),
    product_key: keys.product,
    unit_key: keys.unit,
    price: centavos / 100,
    tax_included: true,
    taxes: [{ type: "IVA", rate: IVA_RATE }],
    ...(sku ? { sku } : {}),
  },
});

/**
 * The order's lines and shipping as invoice items, or null when they don't
 * add up to what was charged (never invoice a different amount).
 */
export function orderItems(
  order: {
    lines: InvoiceLine[];
    shippingCentavos: number;
    totalCentavos: number;
  },
  settings: InvoicingSettings,
): InvoiceItem[] | null {
  const items = order.lines.map((l) =>
    item(
      [l.title, ...l.details].filter(Boolean).join(" · "),
      l.quantity,
      l.unitCentavos,
      settings.keys[lineKind(l.kind, l.config)],
    ),
  );
  if (order.shippingCentavos > 0)
    items.push(item("Envío", 1, order.shippingCentavos, settings.keys.envio));
  const sum =
    order.lines.reduce((s, l) => s + l.quantity * l.unitCentavos, 0) +
    order.shippingCentavos;
  return sum === order.totalCentavos && items.length > 0 ? items : null;
}

/**
 * The factura global's lines: each order is one ticket, with the SAT's keys
 * for público en general (01010101 "No existe en el catálogo", ACT
 * "Actividad") and its number as the identifier.
 */
export function globalItems(
  orders: { label: string; totalCentavos: number }[],
): InvoiceItem[] {
  return orders.map((o) =>
    item(
      `Venta ${o.label}`,
      1,
      o.totalCentavos,
      {
        product: "01010101",
        unit: "ACT",
      },
      o.label,
    ),
  );
}
