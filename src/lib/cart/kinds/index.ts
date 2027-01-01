import { z } from "zod";
import type { PriceParts } from "@/lib/pricing/parts";
import type { PricingSettings } from "@/lib/settings/public";
import {
  ITEM_KINDS,
  MAX_LINES,
  MAX_QUANTITY,
  type CartItem,
  type ItemKind,
  type KindModule,
  type LineDescription,
  type NewCartItem,
  type PriceContext,
} from "../types";
import { catalogKind } from "./catalog";
import { digitalLabelKind } from "./digital-label";
import { laserLabelKind } from "./laser-label";

/** Every item kind. Adding a product type = adding a module here. */
export const KINDS: Record<ItemKind, KindModule<unknown>> = {
  catalog: catalogKind as KindModule<unknown>,
  "digital-label": digitalLabelKind as KindModule<unknown>,
  "laser-label": laserLabelKind as KindModule<unknown>,
};

/** Where "Editar" reopens a line, for kinds the designer can edit. */
export const KIND_EDIT_PATH: Partial<Record<ItemKind, string>> = {
  "digital-label": "/etiquetas-para-productos",
  "laser-label": "/etiquetas-en-hoja",
};

const quantity = z.number().int().min(1).max(MAX_QUANTITY);

const itemSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(ITEM_KINDS),
  config: z.unknown(),
  quantity,
  addedAt: z.string().min(1).max(40),
});

const newItemSchema = z.object({
  kind: z.enum(ITEM_KINDS),
  config: z.unknown(),
  quantity,
});

function parseConfig(
  kind: ItemKind,
  config: unknown,
  isNew = false,
): { ok: true; config: unknown } | { ok: false } {
  const kindModule = KINDS[kind];
  const schema = (isNew && kindModule.newSchema) || kindModule.schema;
  const result = schema.safeParse(config);
  return result.success ? { ok: true, config: result.data } : { ok: false };
}

/** Most units one line of this kind can have (1 for custom label jobs). */
export function maxQuantityOf(kind: ItemKind): number {
  return KINDS[kind].maxQuantity ?? MAX_QUANTITY;
}

/** A stored or submitted item, validated; null when anything is off. */
export function parseItem(raw: unknown): CartItem | null {
  const parsed = itemSchema.safeParse(raw);
  if (!parsed.success) return null;
  const config = parseConfig(parsed.data.kind, parsed.data.config);
  // Stored lines keep their quantity as saved, even above today's cap (a
  // custom job saved as 3 before the cap): paid-line matching compares it.
  return config.ok ? { ...parsed.data, config: config.config } : null;
}

/** Valid items from an untrusted list (at most MAX_LINES). */
export function parseItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(parseItem)
    .filter((item): item is CartItem => item !== null)
    .slice(0, MAX_LINES);
}

export function parseNewItem(raw: unknown): NewCartItem | null {
  const parsed = newItemSchema.safeParse(raw);
  if (!parsed.success) return null;
  const config = parseConfig(parsed.data.kind, parsed.data.config, true);
  // New lines above the kind's cap (a custom job is one per line) are
  // refused, not cut down: the customer would get less than they asked for.
  if (!config.ok || parsed.data.quantity > maxQuantityOf(parsed.data.kind)) {
    return null;
  }
  return { ...parsed.data, config: config.config };
}

type ItemLike = Pick<CartItem, "kind" | "config">;

export function describeItem(
  item: ItemLike,
  settings?: PricingSettings,
): LineDescription {
  return KINDS[item.kind].describe(item.config, settings);
}

/** Unit price in MXN with IVA, or null for "Precio por confirmar". */
export function priceItem(item: ItemLike, ctx: PriceContext): number | null {
  return KINDS[item.kind].price(item.config, ctx)?.total ?? null;
}

/** The unit price split into products, job charge and IVA. */
export function pricePartsOf(
  item: ItemLike,
  ctx: PriceContext,
): PriceParts | null {
  return KINDS[item.kind].price(item.config, ctx);
}

export function isSameLine(a: ItemLike, b: ItemLike): boolean {
  return a.kind === b.kind && KINDS[a.kind].sameLine(a.config, b.config);
}
