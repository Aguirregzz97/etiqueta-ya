import type { Metadata } from "next";
import Link from "next/link";
import type { SearchParams } from "@/components/catalog/product-route";
import { ProductTile } from "@/components/catalog/product-tile";
import { PageIntro } from "@/components/site/page-intro";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { getSettings } from "@/lib/settings/server";
import { SHOP_GROUPS, allShopSlugs } from "@/lib/catalog/groups";
import { getProduct } from "@/lib/catalog/products";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Tienda · EtiquetaYa",
  description:
    "Hojas de etiquetas, impresoras térmicas, rollos, ribbons y el software DinLabel para imprimir etiquetas en tu negocio.",
};

export const dynamic = "force-dynamic";

const chip =
  "focus-visible:ring-ring/50 inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3";

export default async function TiendaPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [fx, { settings }, params] = await Promise.all([
    getUsdMxnRate(),
    getSettings(),
    searchParams,
  ]);
  const active = SHOP_GROUPS.find((g) => g.id === params.categoria) ?? null;
  const filters = [
    {
      id: null,
      title: "Todo",
      count: allShopSlugs().length,
    },
    ...SHOP_GROUPS.map((g) => ({
      id: g.id,
      title: g.title,
      count: g.slugs.length,
    })),
  ];
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-12 lg:px-8 lg:py-16">
      <PageIntro
        title="Tienda"
        text="Impresoras, rollos, hojas y software para imprimir tus propias etiquetas en tu negocio."
      />
      <nav aria-label="Categorías" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          {filters.map((f) => {
            const current = (active?.id ?? null) === f.id;
            return (
              <li key={f.title}>
                <Link
                  href={f.id ? `/tienda?categoria=${f.id}` : "/tienda"}
                  aria-current={current ? "page" : undefined}
                  scroll={false}
                  className={cn(
                    chip,
                    current
                      ? "bg-foreground text-background border-foreground"
                      : "bg-card hover:bg-muted",
                  )}
                >
                  {f.title}
                  <span
                    className={cn(
                      "text-xs tabular-nums",
                      current ? "opacity-70" : "text-muted-foreground",
                    )}
                  >
                    <span className="sr-only">, </span>
                    {f.count}
                    <span className="sr-only">
                      {f.count === 1 ? " producto" : " productos"}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {active ? (
        <p className="text-muted-foreground -mt-2 text-pretty">{active.text}</p>
      ) : null}
      <h2 className="sr-only">{active ? active.title : "Productos"}</h2>
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-5">
        {(active ? active.slugs : allShopSlugs()).map((slug) => (
          <li key={slug}>
            <ProductTile
              product={getProduct(slug)}
              mxnPerUsd={fx.mxnPerUsd}
              tienda={settings.tienda}
              laserLayouts={settings.laser.formats}
            />
          </li>
        ))}
      </ul>
    </main>
  );
}
