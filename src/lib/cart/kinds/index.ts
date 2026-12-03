import { z } from "zod";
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
  "digital-label": "/etiquetas-digitales",
  "laser-label": "/etiquetas-laser",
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

/** A stored or submitted item, validated; null when anything is off. */
export function parseItem(raw: unknown): CartItem | null {
  const parsed = itemSchema.safeParse(raw);
  if (!parsed.success) return null;
  const config = parseConfig(parsed.data.kind, parsed.data.config);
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
  return config.ok ? { ...parsed.data, config: config.config } : null;
}

type ItemLike = Pick<CartItem, "kind" | "config">;

export function describeItem(item: ItemLike): LineDescription {
  return KINDS[item.kind].describe(item.config);
}

export function priceItem(item: ItemLike, ctx: PriceContext): number | null {
  return KINDS[item.kind].price(item.config, ctx);
}

export function isSameLine(a: ItemLike, b: ItemLike): boolean {
  return a.kind === b.kind && KINDS[a.kind].sameLine(a.config, b.config);
}
