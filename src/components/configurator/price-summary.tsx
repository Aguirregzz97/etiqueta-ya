"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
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
  FINISHES,
  MATERIALS,
  SHAPES,
  findChoice,
} from "@/lib/configurator/options";
import {
  IS_PLACEHOLDER_PRICING,
  IVA_RATE,
  type PriceBreakdown,
} from "@/lib/configurator/pricing";
import type { LabelConfig } from "@/lib/configurator/types";
import { formatLength } from "@/lib/configurator/units";
import type { DesignAsset } from "@/lib/design-file/types";
import { cn } from "@/lib/utils";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

interface PriceSummaryProps {
  config: LabelConfig;
  asset: DesignAsset | null;
  price: PriceBreakdown;
  className?: string;
}

export function PriceSummary({
  config,
  asset,
  price,
  className,
}: PriceSummaryProps) {
  const [open, setOpen] = useState(false);

  const rows: [string, string][] = [
    ["Archivo", asset?.fileName ?? "Diseño de ejemplo"],
    ["Material", findChoice(MATERIALS, config.material).label],
    ["Acabado", findChoice(FINISHES, config.finish).label],
    ["Forma", findChoice(SHAPES, config.shape).label],
    [
      "Tamaño",
      `${formatLength(config.widthIn, config.unit)} × ${formatLength(config.heightIn, config.unit)}`,
    ],
    ["Cantidad", config.quantity.toLocaleString("es-MX")],
  ];
  const breakdown: [string, number][] = [
    ["Subtotal", price.subtotal],
    ["Preparación", price.setupFee],
    [`IVA (${Math.round(IVA_RATE * 100)}%)`, price.iva],
  ];

  return (
    <div
      className={cn(
        "bg-background/95 rounded-xl border p-4 shadow-lg backdrop-blur",
        className,
      )}
    >
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          {IS_PLACEHOLDER_PRICING ? (
            <Badge variant="outline">Precios de demostración</Badge>
          ) : null}
          <p
            className="text-2xl font-semibold tabular-nums"
            data-testid="price-total"
          >
            {mxn.format(price.total)}
          </p>
          <p className="text-muted-foreground text-xs">
            {mxn.format(price.unitPrice)} por etiqueta · IVA incluido
          </p>
        </div>
        <Button size="lg" onClick={() => setOpen(true)}>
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
              {mxn.format(price.total)}
            </dd>
          </dl>
          <DialogFooter>
            <Button onClick={() => setOpen(false)}>Entendido</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
