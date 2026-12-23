"use client";

import { WaiverNote } from "@/components/pricing/waiver-note";
import { ArrowDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PriceLines } from "@/components/pricing/price-lines";
import type { Quote } from "@/lib/configurator/pricing";
import { partsFromQuote } from "@/lib/pricing/parts";
import { cn } from "@/lib/utils";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});
const count = (n: number) => n.toLocaleString("es-MX");

interface PriceSummaryProps {
  quote: Quote;
  /** No price or add until there's a design: the quote is for the artwork. */
  hasDesign: boolean;
  onAdd: () => void;
  /** Shown on the button while adding (e.g. upload progress); disables it. */
  busyLabel?: string | null;
  /** Extra reason to disable the button (e.g. the cart is still loading). */
  disabled?: boolean;
  /** Button label when idle; defaults to "Agregar al carrito". */
  actionLabel?: string;
  /** Full-width line under the summary (add-to-cart feedback). */
  footer?: React.ReactNode;
  /** Beside the button (staff: test print files). */
  extra?: React.ReactNode;
  /** "bar" sits under the desktop preview; "card" ends the form on phones. */
  variant: "bar" | "card";
  className?: string;
  ref?: React.Ref<HTMLDivElement>;
}

export function PriceSummary({
  quote,
  hasDesign,
  onAdd,
  busyLabel,
  actionLabel,
  disabled,
  footer,
  extra,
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
      {quote.fits && hasDesign ? (
        <div className="basis-full space-y-1.5 border-b pb-3">
          <PriceLines
            parts={partsFromQuote(quote)}
            itemsLabel={`Etiquetas · ${count(quote.sheets)} planillas`}
          />
          <WaiverNote quote={quote} />
        </div>
      ) : null}
      {hasDesign ? (
        <div className="min-w-0 space-y-0.5">
          <p
            className="text-2xl font-semibold tracking-tight tabular-nums"
            data-testid="price-total"
          >
            {quote.fits ? mxn.format(quote.total) : "—"}
          </p>
          <p className="text-muted-foreground text-xs text-pretty">
            {quote.fits
              ? `Total con IVA · ${mxn.format(quote.unitPrice)} por etiqueta`
              : "Tamaño fuera de la planilla"}
          </p>
        </div>
      ) : (
        <p
          className="text-muted-foreground min-w-0 text-sm text-pretty"
          data-testid="price-needs-design"
        >
          Sube tu diseño para ver el precio.
        </p>
      )}
      {/* The card (phones) gives the button the full width: the main action,
          easy to tap. */}
      <div
        className={cn("flex flex-wrap gap-2", variant === "card" && "w-full")}
      >
        {extra}
        <Button
          size="lg"
          className={variant === "card" ? "flex-1" : undefined}
          disabled={!hasDesign || !quote.fits || Boolean(busyLabel) || disabled}
          onClick={onAdd}
        >
          {busyLabel ?? actionLabel ?? "Agregar al carrito"}
        </Button>
      </div>
      {footer ? <div className="basis-full">{footer}</div> : null}
    </div>
  );
}

interface PricePillProps {
  quote: Quote;
  /** Hidden until there's a design (no price before it). */
  hasDesign: boolean;
  /** Shown only while the price card is off-screen. */
  visible: boolean;
  onClick: () => void;
  className?: string;
}

export function PricePill({
  quote,
  hasDesign,
  visible: cardOffScreen,
  onClick,
  className,
}: PricePillProps) {
  const visible = cardOffScreen && hasDesign;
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
