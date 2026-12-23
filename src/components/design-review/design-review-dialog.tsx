"use client";

import { AlertTriangleIcon, CheckIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DESIGN_REVIEW } from "@/lib/label-kinds";
import { cn } from "@/lib/utils";

export interface ReviewFact {
  label: string;
  value: string;
}

type View = "label" | "sheet";

/**
 * "Revisa tu diseño": the last look before a custom label goes to the
 * cart (both designers). The label as it prints, or the whole sheet it's
 * printed on; what was chosen; the warnings already found. Nothing is
 * uploaded until it's confirmed.
 */
export function DesignReviewDialog({
  open,
  onOpenChange,
  label,
  sheet,
  sheetName,
  facts,
  warnings,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** One label as it prints (fills a fixed-height box). */
  label: ReactNode;
  /** The sheet it's printed on (fills a fixed-height box). */
  sheet: ReactNode;
  /** The sheet's name for the switch ("Planilla", "Hoja"). */
  sheetName: string;
  facts: readonly ReviewFact[];
  /** Problems already found (white border, pixelated, cropped…). */
  warnings: readonly string[];
  /** "Agregar al carrito" or "Actualizar carrito". */
  confirmLabel: string;
  onConfirm: () => void;
}) {
  const [view, setView] = useState<View>("label");
  // Confirmed once per opening: the button stays on screen while the
  // dialog fades out, and a second click would add the label twice.
  const [confirmed, setConfirmed] = useState(false);
  // Each review starts fresh, on the label (the parent opens it, so no
  // event to hook).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setView("label");
      setConfirmed(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // Scroll padding the pinned footer's height (two stacked buttons on
        // phones, one row wider up), so focus never lands behind it.
        className="max-h-[calc(100svh-2rem)] scroll-pb-36 overflow-y-auto sm:max-w-4xl sm:scroll-pb-24"
        data-testid="design-review"
      >
        <DialogHeader>
          <DialogTitle>{DESIGN_REVIEW.title}</DialogTitle>
          <DialogDescription>{DESIGN_REVIEW.description}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="space-y-2">
            <div
              role="group"
              aria-label="Vista previa"
              className="bg-muted inline-flex rounded-lg p-0.5 text-xs"
            >
              {(
                [
                  ["label", "Etiqueta"],
                  ["sheet", sheetName],
                ] as const
              ).map(([v, text]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={cn(
                    "rounded-md px-3 py-1 font-medium",
                    view === v
                      ? "bg-background shadow-xs"
                      : "text-muted-foreground",
                  )}
                >
                  {text}
                </button>
              ))}
            </div>
            <div
              className="bg-muted/40 h-72 overflow-hidden rounded-xl border p-3 sm:h-[26rem]"
              data-testid="design-review-preview"
              data-view={view}
            >
              {view === "label" ? label : sheet}
            </div>
          </div>
          <div className="space-y-5">
            <dl className="space-y-2 text-sm">
              {facts.map((f) => (
                <div key={f.label}>
                  <dt className="text-muted-foreground text-xs">{f.label}</dt>
                  <dd className="font-medium break-words">{f.value}</dd>
                </div>
              ))}
            </dl>
            <div className="space-y-2 text-sm">
              <p className="font-medium">{DESIGN_REVIEW.checksTitle}</p>
              <ul className="space-y-1">
                {DESIGN_REVIEW.checks.map((c) => (
                  <li key={c} className="text-muted-foreground flex gap-2">
                    <CheckIcon
                      className="text-brand mt-0.5 size-4 shrink-0"
                      aria-hidden
                    />
                    <span className="text-pretty">{c}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {warnings.length > 0 ? (
          <ul
            className="border-warning/40 bg-warning-soft space-y-1.5 rounded-xl border p-3 text-sm"
            data-testid="design-review-warnings"
          >
            {warnings.map((w) => (
              <li key={w} className="flex gap-2">
                <AlertTriangleIcon
                  className="text-warning mt-0.5 size-4 shrink-0"
                  aria-hidden
                />
                <span className="text-pretty">{w}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {/* Pinned to the bottom while the dialog scrolls (phones), so
            "Agregar al carrito" is always in reach. */}
        {/* Opaque, but the same color as the shared translucent footer
            (muted at 50 % over the dialog). */}
        <DialogFooter className="sticky -bottom-4 z-10 bg-[color-mix(in_oklab,var(--muted)_50%,var(--popover))]">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Seguir editando
          </Button>
          <Button
            type="button"
            disabled={confirmed}
            onClick={() => {
              if (confirmed) return;
              setConfirmed(true);
              onOpenChange(false);
              onConfirm();
            }}
            data-testid="design-review-confirm"
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
