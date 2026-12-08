import { getProduct } from "@/lib/catalog/products";
import { OG_SIZE } from "@/lib/og/card";
import { productOgImage } from "@/lib/og/product";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = getProduct("hojas-laser").name;

export default function Image() {
  return productOgImage("hojas-laser");
}
