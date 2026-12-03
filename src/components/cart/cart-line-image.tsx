import { ProductArtwork } from "@/components/catalog/product-artwork";
import { PRODUCTS } from "@/lib/catalog/products";
import type { LineImage } from "@/lib/cart/types";
import { shapePath } from "@/lib/configurator/shape-path";
import { cn } from "@/lib/utils";

/** A small decorative picture for a cart line; the title sits right beside it. */
export function CartLineImage({
  image,
  className,
}: {
  image: LineImage;
  className?: string;
}) {
  return (
    <div
      data-testid="cart-line-image"
      aria-hidden="true"
      className={cn(
        "bg-muted/30 flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border p-1.5",
        className,
      )}
    >
      <Picture image={image} />
    </div>
  );
}

function Picture({ image }: { image: LineImage }) {
  if (image.kind === "thumbnail") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a small data: URL; next/image can't optimise it
      <img
        src={image.src}
        alt=""
        className="size-full object-contain"
        draggable={false}
      />
    );
  }
  if (image.kind === "label-shape") {
    const { widthIn: w, heightIn: h } = image;
    const pad = 0.02 * Math.max(w, h);
    return (
      <svg
        viewBox={`${-pad} ${-pad} ${w + 2 * pad} ${h + 2 * pad}`}
        className="size-full"
      >
        <path
          d={shapePath(image.shape, w, h)}
          className="fill-muted stroke-border"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
        <text
          x={w / 2}
          y={h / 2}
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-muted-foreground font-semibold"
          style={{ fontSize: Math.min(w, h) * 0.3 }}
        >
          {image.badge}
        </text>
      </svg>
    );
  }
  const product = PRODUCTS.find((p) => p.slug === image.slug);
  const variant = product?.variants.find((v) => v.id === image.variantId);
  if (!product || !variant) return null;
  return (
    <ProductArtwork
      product={product}
      variant={variant}
      className="max-h-full max-w-full"
    />
  );
}
