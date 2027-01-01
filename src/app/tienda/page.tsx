import type { Metadata } from "next";
import { PrinterIcon, ReceiptTextIcon } from "lucide-react";
import Link from "next/link";
import type { SearchParams } from "@/components/catalog/product-route";
import { ProductTile } from "@/components/catalog/product-tile";
import { PageIntro } from "@/components/site/page-intro";
import { PhotoFrame } from "@/components/site/photo-frame";
import { PHOTOS } from "@/lib/photos";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { getPublicSettings } from "@/lib/settings/server";
import { SHOP_GROUPS, allShopSlugs } from "@/lib/catalog/groups";
import { getProduct } from "@/lib/catalog/products";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Imprime tus etiquetas tú mismo",
  description:
    "Hojas de etiquetas para tu impresora láser, impresoras de etiquetas, rollos, ribbons y DinLabel.",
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
    getPublicSettings(),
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
      <div className="space-y-3">
        <PageIntro
          title="Imprime tus etiquetas tú mismo"
          text="Hojas, impresoras y rollos para imprimir tus propias etiquetas."
        />
        <p className="text-muted-foreground">
          ¿Prefieres que nosotros las imprimamos?{" "}
          <Link href="/" className="text-brand-ink font-medium hover:underline">
            Crea tu etiqueta →
          </Link>
        </p>
      </div>
      {/* Which printer: each card is also its filter. */}
      <ul className="grid gap-4 md:grid-cols-2">
        {SHOP_GROUPS.map((g) => {
          const Icon = g.id === "laser" ? PrinterIcon : ReceiptTextIcon;
          const current = active?.id === g.id;
          const photo = PHOTOS.tienda[g.id];
          return (
            <li key={g.id}>
              <Link
                href={`/tienda?categoria=${g.id}`}
                scroll={false}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "bg-card hover:border-foreground/20 block h-full space-y-2 overflow-hidden rounded-2xl border p-5 transition-colors",
                  current && "border-brand ring-brand/30 ring-2",
                )}
              >
                {photo ? (
                  <PhotoFrame
                    slot={photo}
                    decorative
                    sizes="(min-width: 1280px) 600px, (min-width: 768px) 50vw, 100vw"
                    className="-mx-5 -mt-5 mb-4 aspect-[21/9] border-x-0 border-t-0"
                  />
                ) : null}
                <Icon className="text-brand-ink size-6" aria-hidden />
                <span className="block text-lg font-semibold">{g.title}</span>
                <span className="text-muted-foreground block text-pretty">
                  {g.text}
                </span>
                <span className="bg-muted/60 block rounded-lg px-3 py-2 text-sm">
                  {g.hint}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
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
