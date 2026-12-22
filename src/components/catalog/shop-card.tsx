import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { ProductArtwork } from "@/components/catalog/product-artwork";
import { PhotoFrame, PhotoPendingBadge } from "@/components/site/photo-frame";
import { PHOTOS, isPhoto } from "@/lib/photos";
import {
  findVariant,
  formatPrice,
  fromPrice,
  type Product,
} from "@/lib/catalog/products";
import type { LaserSettings, TiendaSettings } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";

/** A Tienda product: picture, name, one line, price, link to its page. */
export function ShopCard({
  product,
  compact = false,
  mxnPerUsd,
  tienda,
  laserLayouts,
}: {
  product: Product;
  compact?: boolean;
  mxnPerUsd: number;
  tienda: TiendaSettings;
  laserLayouts: LaserSettings["formats"];
}) {
  const from = fromPrice(product, mxnPerUsd, tienda);
  // The sheet product shows a mid-size format; others their first variant.
  const variant = findVariant(
    product,
    product.art === "sheet" ? "30" : undefined,
  );
  const slot = PHOTOS.producto[product.slug];
  return (
    <Link
      href={`/${product.slug}`}
      className="lift group bg-card flex h-full flex-col gap-4 rounded-2xl border p-5"
    >
      <div
        className={cn(
          "bg-muted/50 relative flex items-center justify-center rounded-xl p-4",
          compact ? "h-28" : "h-40",
        )}
      >
        {/* The product's photo once it exists; the drawing until then. */}
        {isPhoto(slot) ? (
          <PhotoFrame
            slot={slot}
            sizes="(min-width: 1024px) 240px, 50vw"
            className="absolute inset-0 rounded-xl"
          />
        ) : (
          <>
            <PhotoPendingBadge slot={slot} />
            <ProductArtwork
              product={product}
              variant={variant}
              laserLayouts={laserLayouts}
              className={compact ? "max-h-20 max-w-32" : "max-h-32 max-w-44"}
            />
          </>
        )}
      </div>
      <div className="flex-1 space-y-1">
        <h3 className="font-semibold">{product.name}</h3>
        {compact ? null : (
          <p className="text-muted-foreground text-sm text-pretty">
            {product.tagline}
          </p>
        )}
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          {from !== null
            ? `Desde ${formatPrice(from)}`
            : product.soldElsewhere
              ? `Se compra en ${product.soldElsewhere.site}`
              : "Precio por confirmar"}
        </span>
        <ArrowRightIcon className="lift-arrow text-brand-ink size-4" />
      </div>
    </Link>
  );
}
