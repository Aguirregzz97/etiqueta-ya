// What Estafeta's scans (through Envia's tracking) do to an order: each
// Envia status has one effect, and the effect moves the order forward at
// most to "Enviado" or "Entregado", never back. Pure.
import type { Stage } from "@/lib/orders/stages";

export type TrackingEffect = "carrier" | "delivered" | "problem" | "none";

/**
 * Envia's status catalog (docs.envia.com, Track shipments), in Spanish for
 * staff, with what each one means for the order.
 */
const STATUS: Record<string, { text: string; effect: TrackingEffect }> = {
  created: { text: "Guía creada", effect: "none" },
  pending: { text: "Pendiente", effect: "none" },
  information: { text: "Información", effect: "none" },
  "n/a": { text: "Sin información", effect: "none" },
  "out for pickup": { text: "Va a recolectar", effect: "none" },
  "1 pickup attempt": { text: "Intento de recolección", effect: "none" },
  "picked up": { text: "Recolectado", effect: "carrier" },
  shipped: { text: "En tránsito", effect: "carrier" },
  "partially shipped": { text: "Enviado en parte", effect: "carrier" },
  "out for delivery": { text: "En reparto", effect: "carrier" },
  redirected: { text: "Redirigido", effect: "carrier" },
  delayed: { text: "Retrasado", effect: "carrier" },
  "pickup at office": {
    text: "En sucursal para recoger",
    effect: "carrier",
  },
  "1 delivery attempt": { text: "1 intento de entrega", effect: "carrier" },
  "2 delivery attempts": { text: "2 intentos de entrega", effect: "carrier" },
  "3 delivery attempts": { text: "3 intentos de entrega", effect: "carrier" },
  "delivery attempt": { text: "Intento de entrega", effect: "carrier" },
  delivered: { text: "Entregado", effect: "delivered" },
  "partially delivered": { text: "Entregado en parte", effect: "problem" },
  lost: { text: "Extraviado", effect: "problem" },
  returned: { text: "Devuelto", effect: "problem" },
  damaged: { text: "Dañado", effect: "problem" },
  "delivered at origin": {
    text: "Regresó al origen",
    effect: "problem",
  },
  "return problem": { text: "Problema en la devolución", effect: "problem" },
  "address error": { text: "Error en la dirección", effect: "problem" },
  undeliverable: { text: "No se pudo entregar", effect: "problem" },
  rejected: { text: "Rechazado", effect: "problem" },
  canceled: { text: "Guía cancelada", effect: "problem" },
};

const key = (status: string) => status.trim().toLowerCase();

/** What an Envia status does; unknown ones do nothing (recorded only). */
export function trackingEffect(status: string): TrackingEffect {
  return STATUS[key(status)]?.effect ?? "none";
}

/**
 * A scan the customer sees on their order page: the package moving
 * (picked up, in transit, out for delivery, delivered…). Problems (lost,
 * damaged, returned…) stay with staff, who contact the customer first;
 * labels being created and unknown statuses are noise.
 */
export function isCustomerScan(status: string): boolean {
  const effect = trackingEffect(status);
  return effect === "carrier" || effect === "delivered";
}

/** The status in Spanish for staff ("Recolectado"); unknown ones as sent. */
export function trackingStatusText(status: string): string {
  return STATUS[key(status)]?.text ?? status.trim();
}

/**
 * Where a status takes an order at `stage`, or null: the carrier having it
 * makes a Nuevo or En producción order "Enviado"; a delivery makes any of
 * them (or Enviado) "Entregado". Never back, never out of Entregado or
 * Reembolsado.
 */
export function trackingTarget(
  stage: Stage,
  effect: TrackingEffect,
): Stage | null {
  if (effect === "carrier")
    return stage === "new" || stage === "in_production" ? "ready" : null;
  if (effect === "delivered")
    return stage === "new" || stage === "in_production" || stage === "ready"
      ? "delivered"
      : null;
  return null;
}

/** Days an order can sit in "Enviado" with no scan before staff are told. */
export const QUIET_DAYS = 5;

/** "Sin movimiento de Estafeta": Enviado and no scan for QUIET_DAYS. */
export function trackingQuiet(
  stage: Stage,
  lastScanAt: Date | null,
  shippedAt: Date | null,
  now: Date,
): boolean {
  if (stage !== "ready") return false;
  const since = lastScanAt ?? shippedAt;
  return !!since && now.getTime() - since.getTime() > QUIET_DAYS * 86_400_000;
}

export interface TrackingSummary {
  /** "Enviado" / "Entregado": what the next scan does (null: nothing). */
  waitingFor: string | null;
  /** "Recolectado · Monterrey · hace 2 h". */
  lastScan: string | null;
  /** An Estafeta problem, or no scan for QUIET_DAYS while Enviado. */
  warning: string | null;
}

/**
 * What staff see for an order Estafeta tracks (a shipping order with a live
 * guía), or null for every other order: what moves it next, its latest
 * scan, and a warning when something's off.
 */
export function trackingSummary(input: {
  stage: Stage;
  tracked: boolean;
  lastScan: { status: string; location: string | null; at: Date } | null;
  /** When it last became "Enviado". */
  shippedAt: Date | null;
  now: Date;
  ago: (date: Date) => string;
}): TrackingSummary | null {
  const { stage, lastScan, now } = input;
  if (!input.tracked || stage === "refunded") return null;
  const waitingFor =
    stage === "new" || stage === "in_production"
      ? "Enviado"
      : stage === "ready"
        ? "Entregado"
        : null;
  const scan = lastScan
    ? [
        trackingStatusText(lastScan.status),
        lastScan.location?.trim() || null,
        input.ago(lastScan.at),
      ]
        .filter(Boolean)
        .join(" · ")
    : null;
  let warning: string | null = null;
  if (
    lastScan &&
    stage !== "delivered" &&
    trackingEffect(lastScan.status) === "problem"
  )
    warning = `Estafeta reporta: ${trackingStatusText(lastScan.status)}. Revisa el envío en Envia o con Estafeta.`;
  else if (trackingQuiet(stage, lastScan?.at ?? null, input.shippedAt, now)) {
    const since = lastScan?.at ?? input.shippedAt!;
    const days = Math.floor((now.getTime() - since.getTime()) / 86_400_000);
    warning = `Sin movimiento de Estafeta desde hace ${days} días. Sincroniza o revisa con Estafeta.`;
  }
  return { waitingFor, lastScan: scan, warning };
}

/**
 * The scans staff can simulate outside production ("Simular escaneo"), to
 * try the automatic moves and warnings without Envia.
 */
export const SIMULATED_SCANS = [
  "Picked Up",
  "Shipped",
  "Out for Delivery",
  "Delivered",
  "Returned",
  "Address error",
  "Lost",
] as const;

/** Simulated scans: never in production (the server checks it too). */
export const canSimulateScans = (vercelEnv: string | undefined) =>
  vercelEnv !== "production";

/**
 * A time Envia sends: ISO with a zone ("…Z", "…-06:00") as is; without one
 * ("2026-12-14 18:00:00", its tracking API) it's Mexico City time (UTC−6).
 * Null when unreadable.
 */
export function enviaTime(value: string | null | undefined): Date | null {
  const text = value?.trim();
  if (!text) return null;
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
    const d = new Date(text);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const m = text.match(
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2}(?:\.\d+)?)?$/,
  );
  if (!m) return null;
  const d = new Date(`${m[1]}T${m[2]}${m[3] ?? ":00"}-06:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}
