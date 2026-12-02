import { z } from "zod";
import {
  PRODUCTS,
  PRODUCT_SLUGS,
  type Product,
  type ProductSlug,
  type Variant,
} from "@/lib/catalog/products";
import type { KindModule } from "../types";

export interface CatalogConfig {
  slug: ProductSlug;
  variantId: string;
}

function find(
  config: CatalogConfig,
): { product: Product; variant: Variant } | null {
  const product = PRODUCTS.find((p) => p.slug === config.slug);
  const variant = product?.variants.find((v) => v.id === config.variantId);
  return product && variant ? { product, variant } : null;
}

/** Ready-made products from the catalog (sheets, rolls, printers, software). */
export const catalogKind: KindModule<CatalogConfig> = {
  schema: z
    .object({ slug: z.enum(PRODUCT_SLUGS), variantId: z.string() })
    .refine((config) => find(config) !== null, "Producto desconocido"),
  describe(config) {
    const found = find(config);
    if (!found) return { title: "Producto no disponible", details: [] };
    const { product, variant } = found;
    return {
      title: product.name,
      details: [variant.label, variant.sellingUnit],
      href: `/${product.slug}?${product.variantParam}=${variant.id}`,
    };
  },
  price(config) {
    return find(config)?.variant.priceMxn ?? null;
  },
  sameLine(a, b) {
    return a.slug === b.slug && a.variantId === b.variantId;
  },
};
