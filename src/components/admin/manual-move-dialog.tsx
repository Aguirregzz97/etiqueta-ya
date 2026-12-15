"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  MANUAL_REASONS,
  MANUAL_REASON_TEXT,
  SHIPS_WITH_GUIA,
  type ManualReason,
} from "@/lib/orders/manual-move";
import type { Shipment } from "@/lib/shipping/delivery";
import { cn } from "@/lib/utils";

/**
 * Moving by hand an order Estafeta's scans move: only from ⋯, and only
 * with a reason (kept on the order's history). "Otro" needs a note.
 */
export function ManualMoveDialog({
  open,
  onOpenChange,
  pending,
  targetLabel,
  shipping,
  tracked,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  /** "Enviado", "Entregado". */
  targetLabel: string;
  /**
   * Marking "Enviado": asks for the carrier and guía for the customer's
   * email (filled in from the order's label or quote).
   */
  shipping?: Shipment;
  /** Estafeta tracks it (a guía): no "otra paquetería" reason. */
  tracked: boolean;
  onConfirm: (
    manual: { reason: ManualReason; note?: string },
    shipment?: Shipment,
  ) => void;
}) {
  const [reason, setReason] = useState<ManualReason | null>(null);
  const [note, setNote] = useState("");
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setReason(null);
      setNote("");
      setCarrier(shipping?.carrier ?? "");
      setTrackingNumber(shipping?.trackingNumber ?? "");
    }
  }
  const reasons = MANUAL_REASONS.filter(
    (r) => r !== "other_carrier" || (!tracked && shipping !== undefined),
  );
  const ready = reason !== null && (reason !== "other" || note.trim() !== "");
  // Carrier and guía only where there is one (another carrier, or
  // Estafeta's own guía it didn't scan): never "Estafeta" for in person.
  const withGuia =
    shipping !== undefined &&
    reason !== null &&
    SHIPS_WITH_GUIA.includes(reason);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Marcar como {targetLabel.toLowerCase()} a mano
          </DialogTitle>
          <DialogDescription>
            {tracked
              ? "Este pedido se mueve solo cuando Estafeta escanea el paquete. Hazlo a mano solo si algo salió mal;"
              : "Los envíos pasan a Enviado cuando Estafeta escanea su guía (genérala en Enviar). Hazlo a mano solo si lo enviaste de otra forma;"}{" "}
            el motivo queda en el historial y le enviaremos el correo al
            cliente.
          </DialogDescription>
        </DialogHeader>
        <form
          id="manual-move-form"
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason || !ready) return;
            onConfirm(
              { reason, note: note.trim() || undefined },
              withGuia
                ? {
                    carrier: carrier.trim() || undefined,
                    trackingNumber: trackingNumber.trim() || undefined,
                  }
                : undefined,
            );
          }}
        >
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Motivo</legend>
            {reasons.map((r) => (
              <label
                key={r}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 text-sm",
                  reason === r && "border-primary bg-primary/5",
                )}
              >
                <input
                  type="radio"
                  name="manual-reason"
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="accent-primary size-4"
                />
                {MANUAL_REASON_TEXT[r]}
              </label>
            ))}
          </fieldset>
          {withGuia ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Paquetería</span>
                <Input
                  value={carrier}
                  maxLength={60}
                  placeholder="Estafeta, DHL, FedEx…"
                  onChange={(e) => setCarrier(e.target.value)}
                />
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>Número de guía</span>
                <Input
                  value={trackingNumber}
                  maxLength={80}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                />
              </label>
            </div>
          ) : null}
          <label className="block space-y-1.5 text-sm font-medium">
            <span>
              Nota{" "}
              <span className="text-muted-foreground font-normal">
                {reason === "other" ? "(obligatoria)" : "(opcional)"}
              </span>
            </span>
            <Input
              value={note}
              maxLength={200}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Qué pasó"
            />
          </label>
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Cancelar
          </DialogClose>
          <Button
            type="submit"
            form="manual-move-form"
            disabled={pending || !ready}
            data-testid="manual-move-confirm"
          >
            Marcar como {targetLabel.toLowerCase()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
