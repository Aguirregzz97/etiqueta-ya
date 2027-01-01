// Cart item shape shared by the browser (guest cart in localStorage), the
// server (cart_item rows) and, later, orders and saved designs. An item
// stores what the customer chose, never a price: prices are computed from
// `config` whenever the cart is shown.
import type { z } from "zod";
import type { MaterialId, ShapeId } from "@/lib/configurator/types";
import type { PriceParts } from "@/lib/pricing/parts";
import type { PricingSettings } from "@/lib/settings/public";

export const ITEM_KINDS = ["catalog", "digital-label", "laser-label"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const MAX_LINES = 50;
/** Longest allowed cart-line thumbnail data URL, to keep the guest cart small. */
export const MAX_THUMBNAIL_CHARS = 20_000;
export const MAX_QUANTITY = 999;

export interface CartItem<C = unknown> {
  id: string;
  kind: ItemKind;
  config: C;
  quantity: number;
  /** ISO timestamp. */
  addedAt: string;
}

export interface NewCartItem<C = unknown> {
  kind: ItemKind;
  config: C;
  quantity: number;
}

export interface PriceContext {
  mxnPerUsd: number;
  settings: PricingSettings;
}

/** What to draw beside a cart line. */
export type LineImage =
  | { kind: "thumbnail"; src: string }
  | {
      kind: "label-shape";
      shape: ShapeId;
      widthIn: number;
      heightIn: number;
      badge: string;
    }
  | {
      kind: "label-art";
      designFileId: string;
      shape: ShapeId;
      material: MaterialId;
      widthIn: number;
      heightIn: number;
      badge: string;
    }
  | { kind: "catalog"; slug: string; variantId: string };

export interface LineDescription {
  image: LineImage;
  title: string;
  details: string[];
  /** Where the customer can see or change the product. */
  href?: string;
  /** The configurator can reopen this line ("Editar"). */
  editable?: boolean;
  /**
   * The product or format was removed from the shop: no price, no quantity
   * changes, it can only be removed. Kept (not dropped) so the customer sees
   * what happened.
   */
  unavailable?: boolean;
  /** Why it's unavailable, when the generic "ya no está disponible" is wrong. */
  unavailableReason?: string;
}

/** One product type. Method syntax keeps modules assignable to KindModule<unknown>. */
export interface KindModule<C> {
  schema: z.ZodType<C>;
  /** Stricter schema for items being added now; defaults to `schema`. */
  newSchema?: z.ZodType<C>;
  /**
   * How the line reads in the cart and orders. `settings` (pack sizes,
   * minimums) defaults to DEFAULT_SETTINGS where only the picture or link is
   * needed.
   */
  describe(config: C, settings?: PricingSettings): LineDescription;
  /**
   * Unit price in MXN, split into products, job charge and IVA (`total` is
   * the price with IVA); null for "Precio por confirmar".
   */
  price(config: C, ctx: PriceContext): PriceParts | null;
  /**
   * Most units one line can have (default MAX_QUANTITY). Custom label jobs
   * are 1: more labels means editing the label count, so the per-job charge
   * in their price is paid once per line.
   */
  maxQuantity?: number;
  /** Whether adding `b` should raise the quantity of the existing line `a`. */
  sameLine(a: C, b: C): boolean;
}
