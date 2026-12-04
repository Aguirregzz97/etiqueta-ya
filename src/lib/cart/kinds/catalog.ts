import { z } from "zod";
import {
  PRODUCTS,
  PRODUCT_SLUGS,
  type Product,
  variantPriceMxn,
  type Variant,
} from "@/lib/catalog/products";
import type { KindModule } from "../types";

export interface CatalogConfig {
  /** A ProductSlug when added; stored lines may name a removed product. */
  slug: string;
  variantId: string;
}

function find(
  config: CatalogConfig,
): { product: Product; variant: Variant } | null {
  const product = PRODUCTS.find((p) => p.slug === config.slug);
  const variant = product?.variants.find((v) => v.id === config.variantId);
  return product && variant ? { product, variant } : null;
}

/** Ready-made products from the catalog (sheets, rolls, ribbons, printers, software). */
export const catalogKind: KindModule<CatalogConfig> = {
  // Stored lines keep removed products and variants, shown as unavailable.
  schema: z.object({ slug: z.string().min(1), variantId: z.string().min(1) }),
  newSchema: z
    .object({ slug: z.enum(PRODUCT_SLUGS), variantId: z.string() })
    .refine((config) => find(config) !== null, "Producto desconocido"),
  describe(config) {
    const found = find(config);
    const image = {
      kind: "catalog",
      slug: config.slug,
      variantId: config.variantId,
    } as const;
    if (!found) {
      return {
        title: "Producto no disponible",
        details: [],
        image,
        unavailable: true,
      };
    }
    const { product, variant } = found;
    return {
      title: product.name,
      image,
      details: [variant.label, variant.sellingUnit],
      href: `/${product.slug}?${product.variantParam}=${variant.id}`,
    };
  },
  price(config, ctx) {
    const found = find(config);
    return found
      ? variantPriceMxn(found.variant, ctx.mxnPerUsd, ctx.settings.tienda)
      : null;
  },
  sameLine(a, b) {
    return a.slug === b.slug && a.variantId === b.variantId;
  },
};
