"use client";

import type { CSSProperties } from "react";
import type { DesignAsset } from "@/lib/design-file/types";
import type { FitMode } from "@/lib/laser/fit";
import { LETTER_IN, labelRects, type LaserFormat } from "@/lib/laser/formats";
import { FileIcon, ImagePlusIcon } from "lucide-react";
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
        "bg-paper border-paper-foreground/15 @container relative overflow-hidden border shadow-xs",
        // Tiny empty labels on the sheet: a faint tint so the grid shows.
        !asset && !showPlaceholderText && "bg-brand/[0.07]",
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
        <LabelPlaceholder
          wide={format.labelWidthIn / format.labelHeightIn > 1.6}
          text={asset ? asset.format.toUpperCase() : "Tu diseño"}
          file={Boolean(asset)}
        />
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
  testId = "laser-sheet",
}: {
  asset: DesignAsset | null;
  format: LaserFormat;
  fit: FitMode;
  className?: string;
  style?: CSSProperties;
  /** null for decorative copies (the format cards). */
  testId?: string | null;
}) {
  return (
    <div
      className={cn(
        "bg-paper border-paper-foreground/15 relative mx-auto w-full max-w-sm border shadow-sm",
        className,
      )}
      style={{
        aspectRatio: `${LETTER_IN.width} / ${LETTER_IN.height}`,
        ...style,
      }}
      data-testid={testId ?? undefined}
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

/**
 * The empty label: a dashed artwork area with an icon, so it reads as "your
 * design goes here". Sizes follow the label (container units).
 */
function LabelPlaceholder({
  wide,
  text,
  file,
}: {
  wide: boolean;
  text: string;
  /** A file we can't draw (CDR, AI): file icon instead of "add image". */
  file: boolean;
}) {
  const Icon = file ? FileIcon : ImagePlusIcon;
  return (
    <div className="size-full p-[clamp(2px,5cqw,14px)]">
      <div
        className={cn(
          "border-brand/40 bg-brand/[0.06] flex size-full items-center justify-center gap-[clamp(2px,3cqw,10px)] rounded-[clamp(2px,3cqw,12px)] border border-dashed",
          wide ? "flex-row" : "flex-col",
        )}
      >
        <Icon
          aria-hidden
          strokeWidth={1.75}
          className={cn(
            "text-brand shrink-0",
            wide
              ? "size-[clamp(8px,9cqw,28px)]"
              : "size-[clamp(10px,16cqw,44px)]",
          )}
        />
        <span className="text-paper-foreground/60 truncate text-[clamp(8px,7cqw,16px)] leading-none font-medium tracking-tight @max-[4.5rem]:hidden">
          {text}
        </span>
      </div>
    </div>
  );
}
