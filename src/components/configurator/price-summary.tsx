"use client";

import { ArrowDownIcon } from "lucide-react";
import { marginLabel } from "@/lib/configurator/margin";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  LAMINATES,
  MATERIALS,
  SHAPES,
  findChoice,
} from "@/lib/configurator/options";
import type { Quote } from "@/lib/configurator/pricing";
import { FX_BUFFER, IVA_RATE } from "@/lib/configurator/pricing-config";
import type { LabelConfig } from "@/lib/configurator/types";
import { formatLength } from "@/lib/configurator/units";
import type { DesignAsset } from "@/lib/design-file/types";
import type { ExchangeRate } from "@/lib/fx/banxico";
import { cn } from "@/lib/utils";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});
const count = (n: number) => n.toLocaleString("es-MX");

interface PriceSummaryProps {
  quote: Quote;
  onCheckout: () => void;
  /** "bar" sits under the desktop preview; "card" ends the form on phones. */
  variant: "bar" | "card";
  className?: string;
  ref?: React.Ref<HTMLDivElement>;
}

export function PriceSummary({
  quote,
  onCheckout,
  variant,
  className,
  ref,
}: PriceSummaryProps) {
  return (
    <div
      ref={ref}
      className={cn(
        "flex items-center justify-between gap-4",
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
      <Button size="lg" disabled={!quote.fits} onClick={onCheckout}>
        Pagar
      </Button>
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

interface OrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: LabelConfig;
  asset: DesignAsset | null;
  quote: Quote;
  fx: ExchangeRate;
}

export function OrderDialog({
  open,
  onOpenChange,
  config,
  asset,
  quote,
  fx,
}: OrderDialogProps) {
  const rows: [string, string][] = [
    ["Archivo", asset?.fileName ?? "Diseño de ejemplo"],
    ["Material", findChoice(MATERIALS, config.material).label],
    ["Laminado", findChoice(LAMINATES, config.laminate).label],
    ["Forma", findChoice(SHAPES, config.shape).label],
    [
      "Tamaño",
      `${formatLength(config.widthIn, config.unit)} × ${formatLength(config.heightIn, config.unit)}`,
    ],
    ["Margen", marginLabel(config.marginIn, config.unit)],
    ["Etiquetas", count(quote.labelsDelivered)],
    ["Planillas", `${count(quote.sheets)} (${quote.perSheet} por planilla)`],
  ];
  const breakdown: [string, number][] = [
    ["Subtotal", quote.subtotal],
    [`IVA (${Math.round(IVA_RATE * 100)}%)`, quote.iva],
  ];
  const quoted = `Cotizamos a ${mxn.format(fx.mxnPerUsd * (1 + FX_BUFFER))} MXN/USD (incluye ${Math.round(FX_BUFFER * 100)}% de margen cambiario).`;
  const fxNote =
    fx.source === "banxico"
      ? `Tipo de cambio Banxico FIX: ${mxn.format(fx.mxnPerUsd)}${fx.date ? ` (${fx.date})` : ""}. ${quoted}`
      : `Tipo de cambio de referencia: ${mxn.format(fx.mxnPerUsd)}. ${quoted}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Resumen de tu pedido</DialogTitle>
          <DialogDescription>
            Pedido de demostración — todavía no se realiza ningún cobro.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="truncate text-right">{value}</dd>
            </div>
          ))}
        </dl>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t pt-3 text-sm">
          {breakdown.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right tabular-nums">{mxn.format(value)}</dd>
            </div>
          ))}
          <dt className="font-semibold">Total</dt>
          <dd className="text-right font-semibold tabular-nums">
            {mxn.format(quote.total)}
          </dd>
        </dl>
        <p className="text-muted-foreground text-xs">{fxNote}</p>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Entendido</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
