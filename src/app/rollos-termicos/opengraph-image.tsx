import { getProduct } from "@/lib/catalog/products";
import { OG_SIZE } from "@/lib/og/card";
import { productOgImage } from "@/lib/og/product";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = getProduct("rollos-termicos").name;

export default function Image() {
  return productOgImage("rollos-termicos");
}
