"use client";

import { ArrowUpRightIcon, CheckIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import type { CSSProperties } from "react";
import { useState } from "react";
import {
  AddFeedback,
  type AddFeedbackState,
} from "@/components/cart/add-feedback";
import { useCart } from "@/components/cart/cart-provider";
import { ChoiceGroup } from "@/components/configurator/choice-group";
import { ProductArtwork } from "@/components/catalog/product-artwork";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  findVariant,
  formatPrice,
  getProduct,
  pricedInUsd,
  sellingUnitOf,
  variantPriceMxn,
  variantPriceParts,
  type ProductSlug,
} from "@/lib/catalog/products";
import type { ExchangeRate } from "@/lib/fx/banxico";
import type { LaserSettings, TiendaSettings } from "@/lib/settings/schema";
import { PriceLines } from "@/components/pricing/price-lines";
import { currentLaserPackSheets } from "@/lib/catalog/actions";
import { TiendaCostBreakdown } from "./tienda-cost-breakdown";

export function ProductPage({
  slug,
  variantId,
  mxnPerUsd,
  tienda,
  laserLayouts,
  costsFx = null,
  photo = null,
}: {
  slug: ProductSlug;
  variantId?: string;
  mxnPerUsd: number;
  tienda: TiendaSettings;
  laserLayouts: LaserSettings["formats"];
  /** Set only when the internal cost breakdown shows (ENV=local). */
  costsFx?: ExchangeRate | null;
  /**
   * The product's photo slot, after the details (rendered on the server:
   * its placeholder depends on the environment). Null or empty: nothing.
   */
  photo?: React.ReactNode;
}) {
  const product = getProduct(slug);
  const router = useRouter();
  const pathname = usePathname();
  const [selectedId, setSelectedId] = useState(
    () => findVariant(product, variantId).id,
  );
  // The URL is the source of truth: resync when the server hands us a new
  // variant (same-route navigation, back/forward).
  const [syncedVariantId, setSyncedVariantId] = useState(variantId);
  if (variantId !== syncedVariantId) {
    setSyncedVariantId(variantId);
    setSelectedId(findVariant(product, variantId).id);
  }
  const variant = findVariant(product, selectedId);
  const price = variantPriceMxn(variant, mxnPerUsd, tienda);
  const parts = variantPriceParts(variant, mxnPerUsd, tienda);
  const { add, status } = useCart();
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<AddFeedbackState>({ kind: "idle" });

  const addToCart = async () => {
    setAdding(true);
    // The pack size may have changed since this page loaded: add only the
    // pack the customer sees, or ask them to look at the new one.
    if (variant.laserFormatId) {
      const now = await currentLaserPackSheets().catch(() => null);
      if (now !== null && now !== tienda.hojasLaser.packSheets) {
        setAdding(false);
        setFeedback({
          kind: "error",
          message: `El paquete ahora es de ${now.toLocaleString("es-MX")} hojas. Revisa el precio y vuelve a agregarlo.`,
        });
        router.refresh();
        return;
      }
    }
    const result = await add({
      kind: "catalog",
      config: {
        slug: product.slug,
        variantId: variant.id,
        // Blank sheets: the pack the customer sees (see CatalogConfig).
        ...(variant.laserFormatId
          ? { packSheets: tienda.hojasLaser.packSheets }
          : {}),
      },
      quantity: 1,
    });
    setAdding(false);
    setFeedback(
      result.ok
        ? { kind: "added" }
        : { kind: "error", message: result.message },
    );
  };

  const select = (id: string) => {
    setFeedback({ kind: "idle" });
    setSelectedId(id);
    // Keep any other query params (e.g. utm_*); change only the variant.
    const params = new URLSearchParams(window.location.search);
    params.set(product.variantParam, id);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-4 py-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:px-8 lg:py-16">
      <div className="bg-muted/30 flex min-h-72 items-center justify-center rounded-2xl border p-8 lg:sticky lg:top-[calc(var(--header-h)+2rem)] lg:self-start lg:p-12">
        <ProductArtwork
          product={product}
          variant={variant}
          laserLayouts={laserLayouts}
        />
      </div>

      <div className="space-y-8">
        <header className="space-y-3">
          {product.brandNote ? (
            <Badge variant="secondary" className="rise-in">
              {product.brandNote}
            </Badge>
          ) : null}
          <h1
            className="rise-in text-4xl leading-[1.05] font-bold tracking-tight text-balance"
            style={{ "--i": 1 } as CSSProperties}
          >
            {product.name}
          </h1>
          <p
            className="rise-in text-muted-foreground text-lg text-pretty"
            style={{ "--i": 2 } as CSSProperties}
          >
            {product.tagline}
          </p>
        </header>

        {product.variants.length > 1 ? (
          <ChoiceGroup
            title={product.variantTitle}
            options={product.variants.map((v) => ({
              id: v.id,
              label: v.label,
            }))}
            value={variant.id}
            onChange={select}
          />
        ) : null}

        <ul className="space-y-2 text-sm" data-testid="variant-specs">
          {variant.specs.map((spec) => (
            <li key={spec} className="flex gap-2">
              <CheckIcon
                className="text-brand mt-0.5 size-4 shrink-0"
                aria-hidden
              />
              {spec}
            </li>
          ))}
        </ul>

        {product.soldElsewhere ? (
          <div
            className="space-y-4 rounded-xl border p-5"
            data-testid="sold-elsewhere"
          >
            <p className="text-pretty">
              {product.name} se compra directamente en{" "}
              <span className="font-medium">{product.soldElsewhere.site}</span>,
              donde también puedes descargar la versión de prueba.
            </p>
            <a
              href={product.soldElsewhere.href}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ size: "lg", className: "w-full" })}
            >
              Comprar en {product.soldElsewhere.site}
              <ArrowUpRightIcon aria-hidden />
              <span className="sr-only"> (se abre en otra pestaña)</span>
            </a>
          </div>
        ) : (
          <div className="space-y-4 rounded-xl border p-5">
            {parts ? (
              <PriceLines
                className="border-b pb-3"
                parts={parts}
                itemsLabel="Precio sin IVA"
              />
            ) : null}
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p
                className="text-3xl font-semibold tracking-tight tabular-nums"
                data-testid="product-price"
              >
                {formatPrice(price)}
              </p>
              <p className="text-muted-foreground text-sm">
                {sellingUnitOf(variant, tienda)}
                {price !== null ? " · IVA incluido" : ""}
              </p>
            </div>
            {price !== null && pricedInUsd(variant) ? (
              <p className="text-muted-foreground -mt-2 text-xs">
                Precio según el tipo de cambio del día
              </p>
            ) : null}
            <Button
              size="lg"
              className="w-full"
              disabled={adding || status === "loading"}
              onClick={() => void addToCart()}
            >
              Agregar al carrito
            </Button>
            <AddFeedback state={feedback} />
          </div>
        )}
        {costsFx && !product.soldElsewhere ? (
          <TiendaCostBreakdown variant={variant} fx={costsFx} tienda={tienda} />
        ) : null}

        <section className="space-y-3">
          <p className="text-pretty">{product.description}</p>
          <h2 className="pt-2 text-base font-semibold">Características</h2>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {product.highlights.map((h) => (
              <li key={h} className="flex gap-2">
                <span
                  className="bg-brand mt-2 size-1.5 shrink-0 rounded-full"
                  aria-hidden
                />
                {h}
              </li>
            ))}
          </ul>
        </section>
        {/* After the details, so it never pushes the price down on phones
            or makes the sticky drawing taller than the screen. */}
        {photo}
      </div>
    </main>
  );
}
