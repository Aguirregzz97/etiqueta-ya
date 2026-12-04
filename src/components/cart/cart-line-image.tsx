"use client";

import { useId, useState } from "react";
import { ProductArtwork } from "@/components/catalog/product-artwork";
import { PRODUCTS } from "@/lib/catalog/products";
import type { LineImage } from "@/lib/cart/types";
import { MATERIAL_COLORS } from "@/components/configurator/label-texture";
import { artBox, artPath } from "@/lib/configurator/margin";
import { shapePath } from "@/lib/configurator/shape-path";
import type { LaserSettings } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";

/** A small decorative picture for a cart line; the title sits right beside it. */
export function CartLineImage({
  image,
  className,
  laserLayouts,
}: {
  image: LineImage;
  className?: string;
  /** Saved laser sheet layouts; the built-in ones when absent. */
  laserLayouts?: LaserSettings["formats"];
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
      <Picture image={image} laserLayouts={laserLayouts} />
    </div>
  );
}

function Picture({
  image,
  laserLayouts,
}: {
  image: LineImage;
  laserLayouts?: LaserSettings["formats"];
}) {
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
  if (image.kind === "label-art")
    return <LabelArt key={image.designFileId} image={image} />;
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
      laserLayouts={laserLayouts}
      className="max-h-full max-w-full"
    />
  );
}

function LabelArt({
  image,
}: {
  image: Extract<LineImage, { kind: "label-art" }>;
}) {
  const clipId = `art-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [failed, setFailed] = useState(false);
  const { widthIn: w, heightIn: h, marginIn: m } = image;
  const box = artBox(w, h, m);
  const pad = 0.02 * Math.max(w, h);
  return (
    <svg
      viewBox={`${-pad} ${-pad} ${w + 2 * pad} ${h + 2 * pad}`}
      className="size-full"
    >
      <defs>
        <clipPath id={clipId}>
          <path d={artPath(image.shape, w, h, m)} />
        </clipPath>
      </defs>
      <path
        d={shapePath(image.shape, w, h)}
        fill={MATERIAL_COLORS[image.material]}
        className="stroke-border"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
      {failed ? (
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
      ) : (
        <image
          href={`/api/design-files/${image.designFileId}/thumbnail`}
          x={box.x}
          y={box.y}
          width={box.w}
          height={box.h}
          preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${clipId})`}
          onError={() => setFailed(true)}
        />
      )}
    </svg>
  );
}
