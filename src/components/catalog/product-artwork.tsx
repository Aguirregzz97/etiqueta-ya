import { ProductArt } from "@/components/site/product-art";
import { RollDiagram } from "@/components/site/roll-diagram";
import { SheetDiagram } from "@/components/site/sheet-diagram";
import type { Product, Variant } from "@/lib/catalog/products";
import { findLaserFormat } from "@/lib/laser/formats";
import type { LaserSettings } from "@/lib/settings/schema";

/** The drawing for a product variant: sheet, roll, ribbon, printer or software. */
export function ProductArtwork({
  product,
  variant,
  className,
  laserLayouts,
}: {
  product: Product;
  variant: Variant;
  className?: string;
  /** Saved laser sheet layouts; the built-in ones when absent. */
  laserLayouts?: LaserSettings["formats"];
}) {
  if (product.art === "sheet") {
    const format = findLaserFormat(variant.laserFormatId ?? "");
    return format ? (
      <SheetDiagram
        format={{ ...format, ...laserLayouts?.[format.id] }}
        className={className}
      />
    ) : null;
  }
  if (product.art === "roll" && variant.rollLabelIn) {
    return (
      <RollDiagram
        widthIn={variant.rollLabelIn.widthIn}
        heightIn={variant.rollLabelIn.heightIn}
        className={className}
      />
    );
  }
  return (
    <ProductArt
      kind={
        product.art === "software"
          ? "software"
          : product.art === "ribbon"
            ? "ribbon"
            : "printer"
      }
      className={className}
    />
  );
}
