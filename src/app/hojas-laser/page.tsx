import {
  ProductRoute,
  productMetadata,
  type SearchParams,
} from "@/components/catalog/product-route";

export const metadata = productMetadata("hojas-laser");

export const dynamic = "force-dynamic";

export default function HojasLaserPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <ProductRoute slug="hojas-laser" searchParams={searchParams} />;
}
