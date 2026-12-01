import type { Metadata } from "next";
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
  const raw = params[getProduct(slug).variantParam];
  return (
    <ProductPage
      slug={slug}
      variantId={typeof raw === "string" ? raw : undefined}
    />
  );
}
