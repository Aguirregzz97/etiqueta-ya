import {
  ProductRoute,
  productMetadata,
  type SearchParams,
} from "@/components/catalog/product-route";

export const metadata = productMetadata("impresoras");

export const dynamic = "force-dynamic";

export default function ImpresorasPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <ProductRoute slug="impresoras" searchParams={searchParams} />;
}
