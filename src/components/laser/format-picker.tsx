"use client";

import type { DesignAsset } from "@/lib/design-file/types";
import {
  FIT_BADGE_TEXT,
  bestFormatId,
  fitBadge,
  formatRatio,
  designRatioText,
  designShape,
  matchesRatio,
  type FitMode,
} from "@/lib/laser/fit";
import {
  formatSize,
  type LaserFormat,
  type LaserFormatId,
} from "@/lib/laser/formats";
import { DESIGN_SHAPE_TEXT } from "@/lib/laser/fit-text";
import { cn } from "@/lib/utils";
import { FittedLabel, SheetArt } from "./label-preview";

export function FormatPicker({
  formats,
  asset,
  ratio,
  fit,
  value,
  onChange,
}: {
  formats: readonly LaserFormat[];
  asset: DesignAsset | null;
  /** The design's width ÷ height; null when unknown or not uploaded. */
  ratio: number | null;
  fit: FitMode;
  value: LaserFormatId;
  onChange: (id: LaserFormatId) => void;
}) {
  const best = ratio !== null ? bestFormatId(ratio) : null;
  return (
    <div className="space-y-3">
      {asset ? <DesignRatio asset={asset} ratio={ratio} /> : null}
      <div
        role="radiogroup"
        aria-label="Formato de etiqueta"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3"
      >
        {formats.map((f) => {
          const selected = f.id === value;
          const badge =
            ratio !== null && best ? fitBadge(ratio, f, fit, best) : null;
          const sameShape =
            ratio !== null &&
            matchesRatio(ratio, f.labelWidthIn / f.labelHeightIn);
          return (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(f.id)}
              data-testid={`laser-format-${f.id}`}
              data-badge={badge ?? undefined}
              className={cn(
                "bg-card hover:border-foreground/30 focus-visible:ring-ring/50 flex min-w-0 flex-col items-center gap-1 rounded-xl border p-3 text-center text-sm transition-colors outline-none focus-visible:ring-3",
                selected &&
                  "border-brand ring-brand/20 hover:border-brand ring-4",
              )}
            >
              <div className="flex h-[4.5rem] w-full items-center justify-center gap-2">
                <SheetArt
                  // Small formats: a tinted grid; drawing the design in all
                  // 30–80 labels would paint 160+ copies of the image.
                  asset={f.perSheet <= 2 ? asset : null}
                  format={f}
                  fit={fit}
                  testId={null}
                  className="mx-0 h-full w-auto max-w-none shrink-0 shadow-xs"
                />
                <FittedLabel
                  asset={asset}
                  format={f}
                  fit={fit}
                  className="h-12 max-w-28 min-w-0 flex-1"
                />
              </div>
              <span className="text-muted-foreground mt-1 text-xs">
                <span className="text-foreground text-xl font-bold tabular-nums">
                  {f.perSheet}
                </span>{" "}
                por hoja
              </span>
              <span className="text-sm leading-tight font-semibold whitespace-nowrap tabular-nums">
                {formatSize(f.labelWidthIn, f.labelHeightIn)}
              </span>
              <span className="text-muted-foreground text-xs leading-tight">
                {f.name}
              </span>
              <span
                data-testid="ideal-ratio"
                data-match={sameShape || undefined}
                className={cn(
                  "rounded-md px-1.5 py-0.5 text-[11px] whitespace-nowrap",
                  sameShape
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "bg-brand/10 text-brand-ink",
                )}
              >
                Diseño ideal{" "}
                <strong className="tabular-nums">
                  {formatRatio(f.labelWidthIn, f.labelHeightIn)}
                </strong>
              </span>
              {badge ? (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
                    badge === "best"
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "bg-amber-500/10 text-amber-700 dark:text-amber-400",
                  )}
                >
                  {FIT_BADGE_TEXT[badge]}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The customer's own proportion, styled like the cards' "Diseño ideal". */
function DesignRatio({
  asset,
  ratio,
}: {
  asset: DesignAsset;
  ratio: number | null;
}) {
  return (
    <div
      className="bg-muted/40 flex items-center gap-3 rounded-xl border p-3 text-sm"
      data-testid="design-ratio"
    >
      <div className="bg-paper border-paper-foreground/15 flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border">
        {asset.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element -- local object URL
          <img
            src={asset.src}
            alt=""
            className="max-h-full max-w-full object-contain"
            draggable={false}
          />
        ) : (
          <span className="text-paper-foreground/60 text-[10px] font-semibold">
            {asset.format.toUpperCase()}
          </span>
        )}
      </div>
      {ratio !== null ? (
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium">Tu diseño</span>
            <span className="bg-brand/10 text-brand-ink rounded-md px-1.5 py-0.5 text-xs font-bold whitespace-nowrap tabular-nums">
              {designRatioText(ratio)}
            </span>
          </p>
          <p className="text-muted-foreground mt-0.5 text-xs tabular-nums">
            {[
              asset.kind === "image" &&
              (asset.format === "png" || asset.format === "jpg")
                ? `${asset.widthPx.toLocaleString("es-MX")} × ${asset.heightPx.toLocaleString("es-MX")} px`
                : null,
              `formato ${DESIGN_SHAPE_TEXT[designShape(ratio)]}`,
            ]
              .filter(Boolean)
              .join(" · ")
              .replace(/^./, (c) => c.toUpperCase())}
            . Compáralo con el diseño ideal de cada etiqueta.
          </p>
        </div>
      ) : (
        <p className="text-muted-foreground min-w-0 text-xs text-pretty">
          No podemos medir la proporción de tu archivo. Revisa el diseño ideal
          de cada etiqueta o descarga su plantilla.
        </p>
      )}
    </div>
  );
}
