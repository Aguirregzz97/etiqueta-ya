import { getProduct, type ProductSlug } from "@/lib/catalog/products";
import { ogCard } from "./card";

/** A Tienda product's share image: its name, tagline and drawing. */
export function productOgImage(slug: ProductSlug) {
  const product = getProduct(slug);
  return ogCard({
    title: product.name,
    subtitle: product.tagline,
    art: product.art,
  });
}
