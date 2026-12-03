"use client";

import type { DesignAsset } from "@/lib/design-file/types";
import {
  FIT_BADGE_TEXT,
  bestFormatId,
  fitBadge,
  type FitMode,
} from "@/lib/laser/fit";
import {
  LASER_FORMATS,
  formatInches,
  type LaserFormatId,
} from "@/lib/laser/formats";
import { cn } from "@/lib/utils";
import { FittedLabel } from "./label-preview";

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
              "bg-card hover:border-foreground/30 focus-visible:ring-ring/50 flex min-w-0 flex-col items-center gap-1.5 rounded-xl border p-3 text-center text-sm transition-colors outline-none focus-visible:ring-3",
              selected &&
                "border-brand ring-brand/20 hover:border-brand ring-4",
            )}
          >
            <FittedLabel
              asset={asset}
              format={f}
              fit={fit}
              className="mb-1 h-16 w-full"
            />
            <span className="font-semibold tabular-nums">
              {formatInches(f.labelWidthIn)} × {formatInches(f.labelHeightIn)}{" "}
              in
            </span>
            <span className="text-muted-foreground text-xs">
              {f.perSheet} por hoja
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
