import {
  ProductRoute,
  productMetadata,
  type SearchParams,
} from "@/components/catalog/product-route";

export const metadata = productMetadata("rollos-termicos");

export const dynamic = "force-dynamic";

export default function RollosTermicosPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <ProductRoute slug="rollos-termicos" searchParams={searchParams} />;
}
