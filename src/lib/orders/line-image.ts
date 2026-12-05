import { KINDS } from "@/lib/cart/kinds";
import { ITEM_KINDS, type ItemKind, type LineImage } from "@/lib/cart/types";

/**
 * The same small picture the cart shows for an order line's frozen config
 * (none if unknown). A design's thumbnail is only fetchable by its owner (and
 * staff), so pass `canSeeDesign: false` to get the label's shape instead.
 */
export function lineImage(
  kind: string,
  config: unknown,
  canSeeDesign: boolean,
): LineImage | null {
  if (config === undefined) return null;
  if (!(ITEM_KINDS as readonly string[]).includes(kind)) return null;
  const parsed = KINDS[kind as ItemKind].schema.safeParse(config);
  if (!parsed.success) return null;
  const image = KINDS[kind as ItemKind].describe(parsed.data).image;
  if (canSeeDesign || image.kind !== "label-art") return image;
  return {
    kind: "label-shape",
    shape: image.shape,
    widthIn: image.widthIn,
    heightIn: image.heightIn,
    badge: image.badge,
  };
}
