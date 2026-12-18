// Where "Pedir de nuevo" takes a customer for one product of a past order:
// a custom label reopens in the configurator with the same options and
// design; a catalog product opens its page on the same variant. Pure.
import { KINDS } from "@/lib/cart/kinds";
import { soldElsewhere } from "@/lib/catalog/products";
import { ITEM_KINDS, type ItemKind } from "@/lib/cart/types";

/** How many orders "Mis pedidos" lists (the most recent ones). */
export const MY_ORDERS_LIMIT = 50;

/** "Mis pedidos" per page. */
export const MY_ORDERS_PER_PAGE = 10;

/** "?pagina=3" → 3; anything else → 1. */
export function parsePage(value: unknown): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 100_000) : 1;
}

export interface ReorderableLine {
  kind: string;
  config: unknown;
  position: number;
}

/** The configurator URL that reopens an order's line. */
export function configuratorReorderHref(orderId: string, position: number) {
  const params = new URLSearchParams({
    pedido: orderId,
    linea: String(position),
  });
  return `/etiquetas-para-productos?${params}`;
}

/** Null when the product can't be ordered again (e.g. no longer offered). */
export function reorderHref(
  orderId: string,
  line: ReorderableLine,
): string | null {
  if (!(ITEM_KINDS as readonly string[]).includes(line.kind)) return null;
  const kind = line.kind as ItemKind;
  const kindModule = KINDS[kind];
  if (kind === "laser-label") {
    const schema = kindModule.newSchema ?? kindModule.schema;
    if (!schema.safeParse(line.config).success) return null;
    const params = new URLSearchParams({
      pedido: orderId,
      linea: String(line.position),
    });
    return `/etiquetas-en-hoja?${params}`;
  }
  if (kind === "digital-label") {
    // Only current-format designs (an uploaded file) can reopen in the
    // configurator; the same check getReorderLine and the cart make.
    const schema = kindModule.newSchema ?? kindModule.schema;
    return schema.safeParse(line.config).success
      ? configuratorReorderHref(orderId, line.position)
      : null;
  }
  const parsed = kindModule.schema.safeParse(line.config);
  if (!parsed.success) return null;
  // Bought on its own site now (DinLabel): nothing to order again here.
  const slug = (parsed.data as { slug?: unknown }).slug;
  if (typeof slug === "string" && soldElsewhere(slug)) return null;
  return kindModule.describe(parsed.data).href ?? null;
}

/**
 * The page numbers to show: the first, the last, and the current one with
 * its neighbors; "gap" where numbers are skipped. 1 … 4 5 6 … 12.
 */
export function pageItems(page: number, pages: number): (number | "gap")[] {
  const show = new Set([1, pages, page - 1, page, page + 1]);
  // A gap of one page shows that page: "…" would take the same room.
  for (const n of [2, pages - 1])
    if (show.has(n - 1) && show.has(n + 1)) show.add(n);
  const out: (number | "gap")[] = [];
  for (let n = 1; n <= pages; n++) {
    if (show.has(n)) out.push(n);
    else if (out.at(-1) !== "gap") out.push("gap");
  }
  return out;
}
