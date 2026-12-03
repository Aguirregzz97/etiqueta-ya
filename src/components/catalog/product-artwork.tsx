import { ProductArt } from "@/components/site/product-art";
import { RollDiagram } from "@/components/site/roll-diagram";
import { SheetDiagram } from "@/components/site/sheet-diagram";
import type { Product, Variant } from "@/lib/catalog/products";
import { findLaserFormat } from "@/lib/laser/formats";

/** The drawing for a product variant: sheet, roll, ribbon, printer or software. */
export function ProductArtwork({
  product,
  variant,
  className,
}: {
  product: Product;
  variant: Variant;
  className?: string;
}) {
  if (product.art === "sheet") {
    const format = findLaserFormat(variant.laserFormatId ?? "");
    return format ? (
      <SheetDiagram format={format} className={className} />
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
