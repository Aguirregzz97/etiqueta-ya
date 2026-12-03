import {
  ProductRoute,
  productMetadata,
  type SearchParams,
} from "@/components/catalog/product-route";

export const metadata = productMetadata("software");

export const dynamic = "force-dynamic";

export default function SoftwarePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <ProductRoute slug="software" searchParams={searchParams} />;
}
