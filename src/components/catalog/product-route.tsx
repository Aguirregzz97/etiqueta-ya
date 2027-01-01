import type { Metadata } from "next";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { showInternalCosts } from "@/lib/internal-costs";
import { getPublicSettings } from "@/lib/settings/server";
import { getProduct, type ProductSlug } from "@/lib/catalog/products";
import { PhotoFrame } from "@/components/site/photo-frame";
import { PHOTOS } from "@/lib/photos";
import { ProductPage } from "./product-page";

export type SearchParams = Record<string, string | string[] | undefined>;

export function productMetadata(slug: ProductSlug): Metadata {
  const product = getProduct(slug);
  return {
    title: product.name,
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
    getPublicSettings(),
  ]);
  const raw = params[getProduct(slug).variantParam];
  const slot = PHOTOS.producto[slug];
  return (
    <ProductPage
      slug={slug}
      photo={
        slot ? (
          <PhotoFrame
            slot={slot}
            sizes="(min-width: 1024px) 560px, 100vw"
            className="aspect-[3/2] rounded-2xl"
          />
        ) : null
      }
      mxnPerUsd={fx.mxnPerUsd}
      tienda={settings.tienda}
      laserLayouts={settings.laser.formats}
      costsFx={showInternalCosts() ? fx : null}
      variantId={typeof raw === "string" ? raw : undefined}
    />
  );
}
