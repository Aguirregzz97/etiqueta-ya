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
  variantPriceMxn,
  type ProductSlug,
} from "@/lib/catalog/products";
import type { LaserSettings, TiendaSettings } from "@/lib/settings/schema";

export function ProductPage({
  slug,
  variantId,
  mxnPerUsd,
  tienda,
  laserLayouts,
}: {
  slug: ProductSlug;
  variantId?: string;
  mxnPerUsd: number;
  tienda: TiendaSettings;
  laserLayouts: LaserSettings["formats"];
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
  const { add, status } = useCart();
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<AddFeedbackState>({ kind: "idle" });

  const addToCart = async () => {
    setAdding(true);
    const result = await add({
      kind: "catalog",
      config: { slug: product.slug, variantId: variant.id },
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
            className="rise-in text-4xl font-semibold tracking-tight text-balance"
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

        <div className="space-y-4 rounded-xl border p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p
              className="text-3xl font-semibold tracking-tight tabular-nums"
              data-testid="product-price"
            >
              {formatPrice(price)}
            </p>
            <p className="text-muted-foreground text-sm">
              {variant.sellingUnit}
              {price !== null ? " · IVA incluido" : ""}
            </p>
          </div>
          {variant.priceUsd !== undefined ? (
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

        <section className="space-y-3">
          <p className="text-pretty">{product.description}</p>
          <h2 className="text-muted-foreground pt-2 text-xs font-semibold tracking-wide uppercase">
            Características
          </h2>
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

        {product.externalLink ? (
          <a
            href={product.externalLink.href}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline" })}
          >
            {product.externalLink.label}
            <ArrowUpRightIcon aria-hidden />
          </a>
        ) : null}
      </div>
    </main>
  );
}
