"use client";

import type { DesignAsset } from "@/lib/design-file/types";
import {
  FIT_BADGE_TEXT,
  bestFormatId,
  fitBadge,
  formatRatio,
  type FitMode,
} from "@/lib/laser/fit";
import {
  LASER_FORMATS,
  formatSize,
  type LaserFormatId,
} from "@/lib/laser/formats";
import { cn } from "@/lib/utils";
import { FittedLabel, SheetArt } from "./label-preview";

export function FormatPicker({
  asset,
  ratio,
  fit,
  value,
  onChange,
}: {
  asset: DesignAsset | null;
  /** The design's width ÷ height; null when unknown or not uploaded. */
  ratio: number | null;
  fit: FitMode;
  value: LaserFormatId;
  onChange: (id: LaserFormatId) => void;
}) {
  const best = ratio !== null ? bestFormatId(ratio) : null;
  return (
    <div
      role="radiogroup"
      aria-label="Formato de etiqueta"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3"
    >
      {LASER_FORMATS.map((f) => {
        const selected = f.id === value;
        const badge =
          ratio !== null && best ? fitBadge(ratio, f, fit, best) : null;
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
            <span className="bg-brand/10 text-brand-ink rounded-md px-1.5 py-0.5 text-[11px] whitespace-nowrap">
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
  );
}
