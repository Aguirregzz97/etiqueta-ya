import type { MetadataRoute } from "next";
import { PRODUCTS } from "@/lib/catalog/products";
import { LABEL_KINDS } from "@/lib/label-kinds";
import { siteUrl } from "@/lib/site-url";

/** The public pages: home, both label pages, the Tienda and its products. */
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "",
    ...LABEL_KINDS.map((k) => k.href),
    "/tienda",
    ...PRODUCTS.map((p) => `/${p.slug}`),
  ];
  return paths.map((path) => ({
    url: `${siteUrl()}${path}`,
    changeFrequency: "weekly",
  }));
}
