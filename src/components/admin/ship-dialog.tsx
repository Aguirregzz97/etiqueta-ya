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
import type { Shipment } from "@/lib/shipping/delivery";

/** Asks for the carrier and tracking number (both optional) before "Enviado". */
export function ShipDialog({
  open,
  onOpenChange,
  pending,
  onConfirm,
  defaults,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  onConfirm: (shipment: Shipment) => void;
  /** The label bought through Envia, if any: filled in for staff. */
  defaults?: Shipment;
}) {
  const [carrier, setCarrier] = useState(defaults?.carrier ?? "");
  const [trackingNumber, setTrackingNumber] = useState(
    defaults?.trackingNumber ?? "",
  );
  // Each opening starts from the current label (one may have been made).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setCarrier(defaults?.carrier ?? "");
      setTrackingNumber(defaults?.trackingNumber ?? "");
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Marcar como enviado</DialogTitle>
          <DialogDescription>
            Le enviaremos al cliente un correo con la paquetería y la guía.
            Puedes dejarlas en blanco.
          </DialogDescription>
        </DialogHeader>
        <form
          id="ship-form"
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm({
              carrier: carrier.trim() || undefined,
              trackingNumber: trackingNumber.trim() || undefined,
            });
          }}
        >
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
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Cancelar
          </DialogClose>
          <Button type="submit" form="ship-form" disabled={pending}>
            Marcar como enviado
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
