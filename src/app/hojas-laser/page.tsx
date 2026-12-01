import {
  ProductRoute,
  productMetadata,
  type SearchParams,
} from "@/components/catalog/product-route";

export const metadata = productMetadata("hojas-laser");

export default function HojasLaserPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <ProductRoute slug="hojas-laser" searchParams={searchParams} />;
}
