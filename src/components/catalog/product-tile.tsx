import Link from "next/link";
import { ProductArtwork } from "@/components/catalog/product-artwork";
import { PhotoFrame, PhotoPendingBadge } from "@/components/site/photo-frame";
import { PHOTOS, isPhoto } from "@/lib/photos";
import { buttonVariants } from "@/components/ui/button";
import {
  findVariant,
  formatPrice,
  fromPrice,
  type Product,
} from "@/lib/catalog/products";
import type { LaserSettings, TiendaSettings } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";

/** "5 formatos", "4 tamaños"; null for a single variant. */
function optionCount(product: Product): string | null {
  const n = product.variants.length;
  return n > 1 ? `${n} ${product.variantTitle.toLowerCase()}s` : null;
}

/** A Tienda product in the store grid: big picture, price, link to choose. */
export function ProductTile({
  product,
  mxnPerUsd,
  tienda,
  laserLayouts,
}: {
  product: Product;
  mxnPerUsd: number;
  tienda: TiendaSettings;
  laserLayouts: LaserSettings["formats"];
}) {
  const from = fromPrice(product, mxnPerUsd, tienda);
  const options = optionCount(product);
  // The sheet product shows a mid-size format; others their first variant.
  const variant = findVariant(
    product,
    product.art === "sheet" ? "30" : undefined,
  );
  const slot = PHOTOS.producto[product.slug];
  return (
    <Link
      href={`/${product.slug}`}
      className="group bg-card focus-visible:ring-ring/50 flex h-full flex-col overflow-hidden rounded-2xl border transition-shadow outline-none hover:shadow-md focus-visible:ring-3"
    >
      {/* Same box for every product, whatever the drawing's proportions. */}
      <div className="bg-muted/60 relative aspect-[4/3] sm:aspect-square">
        {/* The product's photo once it exists; the drawing until then. */}
        {isPhoto(slot) ? (
          <PhotoFrame
            slot={slot}
            sizes="(min-width: 1024px) 240px, (min-width: 768px) 33vw, 50vw"
            className="absolute inset-0"
          />
        ) : (
          <>
            <PhotoPendingBadge slot={slot} />
            <div className="absolute inset-6 flex items-center justify-center sm:inset-8">
              <ProductArtwork
                product={product}
                variant={variant}
                laserLayouts={laserLayouts}
                className="max-h-full max-w-full transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none"
              />
            </div>
          </>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="space-y-1">
          <h3 className="leading-snug font-semibold text-balance">
            {product.name}
          </h3>
          <p className="text-muted-foreground line-clamp-2 text-sm text-pretty">
            {product.tagline}
          </p>
        </div>
        <div className="mt-auto space-y-3">
          {from !== null ? (
            <p className="leading-none">
              <span className="text-muted-foreground text-xs">
                {options ? "Desde " : ""}
              </span>
              <span className="text-xl font-bold tabular-nums sm:text-2xl">
                {formatPrice(from)}
              </span>
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">
              {product.soldElsewhere
                ? `Se compra en ${product.soldElsewhere.site}`
                : "Precio por confirmar"}
            </p>
          )}
          {options ? (
            <p className="text-muted-foreground text-xs">{options}</p>
          ) : null}
          <span
            className={cn(
              buttonVariants({
                variant: from !== null ? "default" : "outline",
              }),
              "w-full",
            )}
          >
            {options ? "Ver opciones" : "Ver producto"}
          </span>
        </div>
      </div>
    </Link>
  );
}
