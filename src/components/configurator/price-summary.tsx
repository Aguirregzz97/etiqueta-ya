"use client";

import { ArrowDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Quote } from "@/lib/configurator/pricing";
import { cn } from "@/lib/utils";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});
const count = (n: number) => n.toLocaleString("es-MX");

interface PriceSummaryProps {
  quote: Quote;
  onAdd: () => void;
  /** Shown on the button while adding (e.g. upload progress); disables it. */
  busyLabel?: string | null;
  /** Extra reason to disable the button (e.g. the cart is still loading). */
  disabled?: boolean;
  /** Button label when idle; defaults to "Agregar al carrito". */
  actionLabel?: string;
  /** Full-width line under the summary (add-to-cart feedback). */
  footer?: React.ReactNode;
  /** "bar" sits under the desktop preview; "card" ends the form on phones. */
  variant: "bar" | "card";
  className?: string;
  ref?: React.Ref<HTMLDivElement>;
}

export function PriceSummary({
  quote,
  onAdd,
  busyLabel,
  actionLabel,
  disabled,
  footer,
  variant,
  className,
  ref,
}: PriceSummaryProps) {
  return (
    <div
      ref={ref}
      className={cn(
        "flex flex-wrap items-center justify-between gap-4",
        variant === "bar" ? "bg-background px-5 py-4" : "rounded-xl border p-4",
        className,
      )}
    >
      <div className="min-w-0 space-y-0.5">
        <p
          className="text-2xl font-semibold tracking-tight tabular-nums"
          data-testid="price-total"
        >
          {quote.fits ? mxn.format(quote.total) : "—"}
        </p>
        <p className="text-muted-foreground text-xs text-pretty">
          {quote.fits
            ? `${mxn.format(quote.unitPrice)} por etiqueta · ${count(quote.sheets)} planillas · IVA incluido`
            : "Tamaño fuera de la planilla"}
        </p>
      </div>
      <Button
        size="lg"
        disabled={!quote.fits || Boolean(busyLabel) || disabled}
        onClick={onAdd}
      >
        {busyLabel ?? actionLabel ?? "Agregar al carrito"}
      </Button>
      {footer ? <div className="basis-full">{footer}</div> : null}
    </div>
  );
}

interface PricePillProps {
  quote: Quote;
  /** Shown only while the price card is off-screen. */
  visible: boolean;
  onClick: () => void;
  className?: string;
}

export function PricePill({
  quote,
  visible,
  onClick,
  className,
}: PricePillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      inert={!visible}
      aria-label={`Ver resumen: ${quote.fits ? mxn.format(quote.total) : "tamaño fuera de la planilla"}`}
      data-testid="price-pill"
      data-visible={visible}
      className={cn(
        "bg-foreground text-background fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-20 flex items-center gap-1.5 rounded-full py-2 pr-3 pl-4 text-sm font-semibold tabular-nums shadow-lg transition duration-200",
        visible
          ? "translate-y-0 opacity-100"
          : "pointer-events-none translate-y-3 opacity-0",
        className,
      )}
    >
      {quote.fits ? mxn.format(quote.total) : "—"}
      <ArrowDownIcon aria-hidden className="size-4" />
    </button>
  );
}
