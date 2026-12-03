import {
  ProductRoute,
  productMetadata,
  type SearchParams,
} from "@/components/catalog/product-route";

export const metadata = productMetadata("ribbons");

export const dynamic = "force-dynamic";

export default function RibbonsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <ProductRoute slug="ribbons" searchParams={searchParams} />;
}
