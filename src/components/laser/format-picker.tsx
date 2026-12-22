"use client";

import type { DesignAsset } from "@/lib/design-file/types";
import {
  FIT_BADGE_TEXT,
  bestFormatId,
  effectiveFit,
  fitBadge,
  type FitMode,
} from "@/lib/laser/fit";
import {
  formatSize,
  type LaserFormat,
  type LaserFormatId,
} from "@/lib/laser/formats";
import { cn } from "@/lib/utils";
import { SheetArt } from "./label-preview";

/**
 * How many labels per sheet: each card is the letter sheet with the
 * customer's design in every label, and one plain-words badge.
 */
export function FormatPicker({
  formats,
  asset,
  ratio,
  fit,
  grayscale = false,
  value,
  onChange,
}: {
  formats: readonly LaserFormat[];
  asset: DesignAsset | null;
  /** The design's width ÷ height; null when unknown or not uploaded. */
  ratio: number | null;
  /** The customer's fit choice; each card applies it as `effectiveFit` says. */
  fit: FitMode;
  /** "Blanco y negro": the design in grays, as it prints. */
  grayscale?: boolean;
  value: LaserFormatId;
  onChange: (id: LaserFormatId) => void;
}) {
  const best = ratio !== null ? bestFormatId(ratio) : null;
  return (
    <div
      role="radiogroup"
      aria-label="Etiquetas por hoja"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3"
    >
      {formats.map((f) => {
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
            <SheetArt
              asset={asset}
              format={f}
              fit={effectiveFit(ratio, f, fit)}
              grayscale={grayscale}
              testId={null}
              className="mx-auto h-24 w-auto max-w-none shadow-xs"
            />
            <span className="text-muted-foreground mt-1 text-xs">
              <span className="text-foreground text-xl font-bold tabular-nums">
                {f.perSheet}
              </span>{" "}
              por hoja
            </span>
            <span className="text-muted-foreground text-xs leading-tight">
              {formatSize(f.labelWidthIn, f.labelHeightIn)} · {f.name}
            </span>
            {badge ? (
              <span
                data-testid="fit-badge"
                className={cn(
                  "mt-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
                  badge === "perfect"
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : badge === "closest"
                      ? "border border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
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
