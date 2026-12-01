"use client";

import { useState } from "react";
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
  config: LabelConfig;
  asset: DesignAsset | null;
  quote: Quote;
  fx: ExchangeRate;
  className?: string;
}

export function PriceSummary({
  config,
  asset,
  quote,
  fx,
  className,
}: PriceSummaryProps) {
  const [open, setOpen] = useState(false);

  const rows: [string, string][] = [
    ["Archivo", asset?.fileName ?? "Diseño de ejemplo"],
    ["Material", findChoice(MATERIALS, config.material).label],
    ["Laminado", findChoice(LAMINATES, config.laminate).label],
    ["Forma", findChoice(SHAPES, config.shape).label],
    [
      "Tamaño",
      `${formatLength(config.widthIn, config.unit)} × ${formatLength(config.heightIn, config.unit)}`,
    ],
    [
      "Margen",
      config.marginIn === 0
        ? "Sin margen"
        : formatLength(config.marginIn, config.unit),
    ],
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
    <div
      className={cn(
        "bg-background/95 rounded-xl border p-4 shadow-lg backdrop-blur",
        className,
      )}
    >
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <p
            className="text-2xl font-semibold tabular-nums"
            data-testid="price-total"
          >
            {quote.fits ? mxn.format(quote.total) : "—"}
          </p>
          <p className="text-muted-foreground text-xs">
            {quote.fits
              ? `${mxn.format(quote.unitPrice)} por etiqueta · IVA incluido`
              : "Tamaño fuera de la planilla"}
          </p>
        </div>
        <Button size="lg" disabled={!quote.fits} onClick={() => setOpen(true)}>
          Pagar
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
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
            <Button onClick={() => setOpen(false)}>Entendido</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
