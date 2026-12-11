// What the order page's "Guía de envío" block shows (pure): the labels,
// whether a new one can be made and why not, and what it would be.
import type { ShipmentView } from "@/components/admin/shipment-label";
import type { OrderRecord } from "@/lib/orders/types";
import type { Settings } from "@/lib/settings/schema";
import type { Shipment } from "@/lib/shipping/delivery";
import {
  STUCK_AFTER_MS,
  mtyToday,
  originMissing,
  pickupOverdue,
  trackingUrl,
} from "@/lib/shipping/label";
import type { ShipmentRow } from "@/lib/shipping/shipments";

export function labelBlock(
  order: Pick<
    OrderRecord,
    "status" | "stage" | "shippingQuote" | "shippingAddress"
  >,
  settings: Settings,
  shipments: ShipmentRow[],
  now: Date = new Date(),
  production: boolean = process.env.VERCEL_ENV === "production",
): {
  views: ShipmentView[];
  blocked: string | null;
  shipDefaults: Shipment | undefined;
} {
  const q = order.shippingQuote;
  const today = mtyToday(now);
  const carrierName = (carrier: string) =>
    q?.carrier === carrier && q.carrierName ? q.carrierName : carrier;
  const views: ShipmentView[] = shipments.map((s) => ({
    id: s.id,
    status: s.status,
    carrierName: carrierName(s.carrier),
    service:
      q?.carrier === s.carrier && q.service === s.service && q.serviceName
        ? q.serviceName
        : s.service,
    trackingNumber: s.trackingNumber,
    labelUrl: s.labelUrl,
    trackUrl: s.trackingNumber
      ? trackingUrl(s.trackingNumber, s.trackUrl, production)
      : null,
    costCentavos: s.costCentavos,
    refundedCentavos: s.refundedCentavos,
    pickup: s.pickup ?? null,
    pickupOverdue: pickupOverdue(s.pickup, today),
    stuck:
      s.status === "creating" &&
      now.getTime() - s.createdAt.getTime() > STUCK_AFTER_MS,
  }));
  const active = views.find((v) => v.status === "created");

  const missing = originMissing(settings.envio);
  const blocked =
    order.status !== "paid"
      ? "Se puede generar cuando el pedido esté pagado."
      : order.stage === "refunded" || order.stage === "delivered"
        ? "Este pedido ya no se envía."
        : !q?.carrier || !q.service
          ? "Este pedido no tiene una cotización de Envia: genera la guía en el panel de Envia."
          : !order.shippingAddress?.line1
            ? "Falta la dirección del cliente: revisa el pago en Stripe."
            : missing.length > 0
              ? `Completa la dirección de origen en Ajustes → Envío (${missing.join(", ")}).`
              : null;

  return {
    views,
    blocked,
    shipDefaults: active
      ? {
          carrier: active.carrierName,
          trackingNumber: active.trackingNumber ?? undefined,
        }
      : q?.carrierName
        ? { carrier: q.carrierName }
        : undefined,
  };
}
