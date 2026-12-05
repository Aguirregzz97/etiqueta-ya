import type { Metadata } from "next";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { showInternalCosts } from "@/lib/internal-costs";
import { getSettings } from "@/lib/settings/server";
import { getProduct, type ProductSlug } from "@/lib/catalog/products";
import { ProductPage } from "./product-page";

export type SearchParams = Record<string, string | string[] | undefined>;

export function productMetadata(slug: ProductSlug): Metadata {
  const product = getProduct(slug);
  return {
    title: `${product.name} · EtiquetaYa`,
    description: product.tagline,
  };
}

export async function ProductRoute({
  slug,
  searchParams,
}: {
  slug: ProductSlug;
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const [fx, { settings }] = await Promise.all([
    getUsdMxnRate(),
    getSettings(),
  ]);
  const raw = params[getProduct(slug).variantParam];
  return (
    <ProductPage
      slug={slug}
      mxnPerUsd={fx.mxnPerUsd}
      tienda={settings.tienda}
      laserLayouts={settings.laser.formats}
      costsFx={showInternalCosts() ? fx : null}
      variantId={typeof raw === "string" ? raw : undefined}
    />
  );
}
