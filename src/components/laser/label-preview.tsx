"use client";

import type { CSSProperties } from "react";
import type { DesignAsset } from "@/lib/design-file/types";
import type { FitMode } from "@/lib/laser/fit";
import { LETTER_IN, labelRects, type LaserFormat } from "@/lib/laser/formats";
import { cn } from "@/lib/utils";

/** The design inside one label, as it will print (contain = whole, cover = cropped). */
export function LabelArt({
  asset,
  format,
  fit,
  className,
  style,
  showPlaceholderText = true,
}: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
  style?: CSSProperties;
  /** Off for the tiny labels of the sheet view. */
  showPlaceholderText?: boolean;
}) {
  return (
    <div
      className={cn(
        "bg-paper @container relative overflow-hidden border shadow-xs",
        className,
      )}
      style={{
        aspectRatio: `${format.labelWidthIn} / ${format.labelHeightIn}`,
        borderRadius: format.cornerRadiusIn > 0 ? 6 : 2,
        ...style,
      }}
    >
      {asset?.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL
        <img
          src={asset.src}
          alt=""
          className="size-full"
          style={{ objectFit: fit }}
          draggable={false}
        />
      ) : showPlaceholderText ? (
        <div className="text-paper-foreground/60 flex size-full items-center justify-center p-1 text-center text-[clamp(9px,9cqw,20px)] leading-tight font-semibold">
          {asset ? asset.format.toUpperCase() : "Tu diseño"}
        </div>
      ) : null}
    </div>
  );
}

/**
 * A label as large as it can be inside its box (the box needs a definite
 * width and height), keeping the label's proportion.
 */
export function FittedLabel({
  asset,
  format,
  fit,
  className,
  labelClassName,
}: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
  labelClassName?: string;
}) {
  const ratio = format.labelWidthIn / format.labelHeightIn;
  return (
    <div
      className={cn("flex items-center justify-center", className)}
      style={{ containerType: "size" }}
    >
      <LabelArt
        asset={asset}
        format={format}
        fit={fit}
        className={labelClassName}
        style={{ width: `min(100cqw, ${ratio} * 100cqh)` }}
      />
    </div>
  );
}

/** The whole letter sheet with the design in every position. */
export function SheetArt({
  asset,
  format,
  fit,
  className,
  style,
}: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={cn(
        "bg-paper relative mx-auto w-full max-w-sm border shadow-sm",
        className,
      )}
      style={{
        aspectRatio: `${LETTER_IN.width} / ${LETTER_IN.height}`,
        ...style,
      }}
      data-testid="laser-sheet"
    >
      {labelRects(format).map((r, i) => (
        <LabelArt
          key={i}
          asset={asset}
          format={format}
          fit={fit}
          showPlaceholderText={format.perSheet <= 2}
          className="absolute shadow-none"
          style={{
            left: `${(r.x / LETTER_IN.width) * 100}%`,
            top: `${(r.y / LETTER_IN.height) * 100}%`,
            width: `${(r.w / LETTER_IN.width) * 100}%`,
            borderRadius: format.cornerRadiusIn > 0 ? 2 : 0,
          }}
        />
      ))}
    </div>
  );
}

/** The sheet as large as it can be inside its box (definite width and height). */
export function FittedSheet(props: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
}) {
  const { className, ...rest } = props;
  return (
    <div
      className={cn("flex items-center justify-center", className)}
      style={{ containerType: "size" }}
    >
      <SheetArt
        {...rest}
        className="max-w-none"
        style={{
          width: `min(100cqw, ${LETTER_IN.width / LETTER_IN.height} * 100cqh)`,
        }}
      />
    </div>
  );
}
