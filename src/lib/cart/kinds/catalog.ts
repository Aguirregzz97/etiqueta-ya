import { z } from "zod";
import {
  PRODUCTS,
  PRODUCT_SLUGS,
  type Product,
  sellingUnitOf,
  soldElsewhere,
  variantPriceParts,
  type Variant,
} from "@/lib/catalog/products";
import type { PricingSettings } from "@/lib/settings/public";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import type { KindModule } from "../types";

export interface CatalogConfig {
  /** A ProductSlug when added; stored lines may name a removed product. */
  slug: string;
  variantId: string;
  /**
   * Blank laser sheets: the pack size when added. A line whose size differs
   * from today's setting is unavailable, so a customer never pays for a
   * different pack than they chose. Lines from before it existed were 250.
   */
  packSheets?: number;
}

const LEGACY_PACK_SHEETS = 250;

/** A blank-sheet line added with a pack size other than today's. */
export function stalePack(
  config: CatalogConfig,
  variant: Variant,
  settings: PricingSettings,
): number | null {
  if (!variant.laserFormatId) return null;
  const pack = config.packSheets ?? LEGACY_PACK_SHEETS;
  return pack === settings.tienda.hojasLaser.packSheets ? null : pack;
}

const packSheets = z.number().int().min(1).max(10_000).optional();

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
  schema: z.object({
    slug: z.string().min(1),
    variantId: z.string().min(1),
    packSheets,
  }),
  newSchema: z
    .object({ slug: z.enum(PRODUCT_SLUGS), variantId: z.string(), packSheets })
    .refine((config) => find(config) !== null, "Producto desconocido")
    .refine(
      (config) => !soldElsewhere(config.slug),
      "Este producto se compra en su propio sitio",
    )
    // New blank-sheet lines must say which pack the customer saw, and only
    // they carry one (so other products still share a line).
    .refine(
      (config) =>
        Boolean(find(config)?.variant.laserFormatId) ===
        (config.packSheets !== undefined),
      "Tamaño de paquete inválido",
    ),
  describe(config, settings = DEFAULT_SETTINGS) {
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
    // Added before it moved to its own site: only "Quitar".
    if (product.soldElsewhere) {
      return {
        title: product.name,
        image,
        details: [`Se compra en ${product.soldElsewhere.site}`],
        href: `/${product.slug}`,
        unavailable: true,
        unavailableReason: `Ya no se vende aquí: cómpralo en ${product.soldElsewhere.site}. Quítalo para continuar.`,
      };
    }
    const stale = stalePack(config, variant, settings);
    if (stale !== null) {
      return {
        title: product.name,
        image,
        details: [
          variant.label,
          `Paquete de ${stale.toLocaleString("es-MX")} hojas`,
          "Este paquete ya no está disponible",
        ],
        // The product page still exists: "Pedir de nuevo" and the title
        // link open today's pack.
        href: `/${product.slug}?${product.variantParam}=${variant.id}`,
        unavailable: true,
      };
    }
    return {
      title: product.name,
      image,
      details: [variant.label, sellingUnitOf(variant, settings.tienda)],
      href: `/${product.slug}?${product.variantParam}=${variant.id}`,
    };
  },
  price(config, ctx) {
    const found = find(config);
    if (
      !found ||
      found.product.soldElsewhere ||
      stalePack(config, found.variant, ctx.settings) !== null
    ) {
      return null;
    }
    return variantPriceParts(found.variant, ctx.mxnPerUsd, ctx.settings.tienda);
  },
  sameLine(a, b) {
    return (
      a.slug === b.slug &&
      a.variantId === b.variantId &&
      a.packSheets === b.packSheets
    );
  },
};
