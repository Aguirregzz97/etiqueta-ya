// The admin order page's summary: one status per section (print, ship,
// payment and invoice) and every warning of the order in one list, each
// pointing at the section that explains it. Pure; the details stay in the
// sections themselves.
import type { InvoiceItemView } from "@/components/admin/invoice-card";
import type { ShipmentView } from "@/components/admin/shipment-label";
import type { PrintFacts } from "@/lib/print/facts";
import type { OrderBilling } from "@/lib/invoicing/billing";
import {
  postalCodeMismatch,
  type Fulfillment,
  type ShippingAddress,
} from "@/lib/shipping/delivery";
import { stageLabel, type Stage } from "./stages";

/** The page's sections, as anchors. */
export const SECTION = {
  print: "imprimir",
  ship: "enviar",
  pay: "pago",
  customer: "cliente",
  status: "estado",
} as const;
export type SectionId = (typeof SECTION)[keyof typeof SECTION];

/** What a link to each section says ("Ir a Envío"). */
export const SECTION_NAME: Record<SectionId, string> = {
  imprimir: "Impresión",
  enviar: "Envío",
  pago: "Pago",
  cliente: "Cliente",
  estado: "Estado",
};

import type { Tone } from "@/lib/tone";
export type { Tone };

export interface Status {
  text: string;
  tone: Tone;
  section: SectionId;
}

export interface Alert {
  tone: "warn" | "error";
  text: string;
  section: SectionId;
}

export interface OverviewInput {
  order: {
    stage: Stage;
    fulfillment: Fulfillment;
    shippingPostalCode: string | null;
    shippingAddress: ShippingAddress | null;
    shippingIssue: string | null;
    notifiedAt: Date | null;
  };
  /** Stripe's webhook never arrived for this payment. */
  webhookMissing: boolean;
  /** Each custom label line's facts (null: its config couldn't be read). */
  printLines: { title: string; facts: PrintFacts | null }[];
  /** The order's guías (shipping orders). */
  shipments: ShipmentView[];
  /** Estafeta reports a problem, or no scan for days (tracking.ts). */
  trackingWarning?: string | null;
  /** The refund email, when the order's refund is tracked. */
  refundEmail: { sent: boolean } | null;
  /** The invoice card's data; null when invoicing is off or unpaid. */
  invoicing: {
    billing: OrderBilling | null;
    delivered: boolean;
    refunded: boolean;
    invoices: InvoiceItemView[];
    global: { monthText: string } | null;
    globalIssued: string | null;
  } | null;
}

export interface Overview {
  stage: Status;
  delivery: Status;
  print: Status | null;
  shipping: Status | null;
  invoice: Status | null;
  alerts: Alert[];
}

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString("es-MX")} ${n === 1 ? one : many}`;

const dayFormat = new Intl.DateTimeFormat("es-MX", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
/** "jue 14 de dic" for a pickup's "2026-12-14". */
export const pickupDay = (date: string) =>
  dayFormat.format(new Date(`${date}T12:00:00Z`)).replaceAll(".", "");

export function orderOverview(input: OverviewInput): Overview {
  const { order } = input;
  const alerts: Alert[] = [];
  const shipped = order.fulfillment === "shipping";
  const closed = order.stage === "delivered" || order.stage === "refunded";

  // ── Payment and emails ──
  if (input.webhookMissing)
    alerts.push({
      tone: "error",
      text: "Stripe no avisó de este pago: revisa el webhook.",
      section: SECTION.pay,
    });
  if (!order.notifiedAt)
    alerts.push({
      tone: "warn",
      text: "El correo del pedido a la tienda no se envió.",
      section: SECTION.status,
    });
  if (input.refundEmail && !input.refundEmail.sent)
    alerts.push({
      tone: "warn",
      text: "El correo de reembolso al cliente no se envió.",
      section: SECTION.status,
    });

  // ── Print ──
  let planillas = 0;
  let hojas = 0;
  // Lines that share a title ("Etiquetas personalizadas") are told apart
  // by their place in the order.
  const titleCount = new Map<string, number>();
  for (const l of input.printLines)
    titleCount.set(l.title, (titleCount.get(l.title) ?? 0) + 1);
  for (const [i, line] of input.printLines.entries()) {
    const name =
      (titleCount.get(line.title) ?? 0) > 1
        ? `${line.title} (producto ${i + 1})`
        : line.title;
    const f = line.facts;
    if (!f) continue;
    if (f.ok && f.kind === "digital") planillas += f.sheets * f.quantity;
    if (f.ok && f.kind === "laser") hojas += f.sheets * f.quantity;
    for (const n of f.notices)
      if (n.tone !== "info")
        alerts.push({
          tone: n.tone,
          text: `${name}: ${n.text}`,
          section: SECTION.print,
        });
  }
  const sheets = [
    planillas ? plural(planillas, "planilla", "planillas") : null,
    hojas ? plural(hojas, "hoja", "hojas") : null,
  ].filter(Boolean);
  const print: Status | null =
    input.printLines.length === 0
      ? null
      : {
          text: sheets.length ? sheets.join(" · ") : "Revisa la impresión",
          tone: sheets.length ? "neutral" : "error",
          section: SECTION.print,
        };

  // ── Shipping ──
  let shipping: Status | null = null;
  if (shipped) {
    if (order.shippingIssue)
      alerts.push({
        tone: "error",
        text: order.shippingIssue,
        section: SECTION.ship,
      });
    if (!order.shippingAddress)
      alerts.push({
        tone: "error",
        text: "Sin dirección de envío: revisa el pago en Stripe.",
        section: SECTION.ship,
      });
    const mismatch = postalCodeMismatch(order);
    if (mismatch)
      alerts.push({
        tone: "error",
        text: `CP de la dirección (${mismatch.actual}) distinto al cotizado (${mismatch.quoted}).`,
        section: SECTION.ship,
      });
    if (input.trackingWarning)
      alerts.push({
        tone: "error",
        text: input.trackingWarning,
        section: SECTION.status,
      });
    const active = input.shipments.find((s) => s.status === "created");
    const creating = input.shipments.find((s) => s.status === "creating");
    if (creating?.stuck) {
      alerts.push({
        tone: "error",
        text: "Envia no respondió al generar la guía: revísalo en su panel.",
        section: SECTION.ship,
      });
      shipping = {
        text: "Guía sin respuesta",
        tone: "error",
        section: SECTION.ship,
      };
    } else if (creating) {
      shipping = {
        text: "Generando guía…",
        tone: "neutral",
        section: SECTION.ship,
      };
    } else if (active?.pickup && active.pickupOverdue && !closed) {
      alerts.push({
        tone: "warn",
        text: `La paquetería no recogió el ${pickupDay(active.pickup.date)}: programa otra recolección.`,
        section: SECTION.ship,
      });
      shipping = {
        text: "Recolección vencida",
        tone: "warn",
        section: SECTION.ship,
      };
    } else if (active?.pickup) {
      shipping = {
        text: `Recolección ${pickupDay(active.pickup.date)}`,
        tone: "ok",
        section: SECTION.ship,
      };
    } else if (active) {
      shipping = { text: "Guía lista", tone: "ok", section: SECTION.ship };
    } else {
      shipping = {
        text: closed ? "Sin guía" : "Guía pendiente",
        tone: "neutral",
        section: SECTION.ship,
      };
    }
  }

  // ── Invoice ──
  let invoice: Status | null = null;
  const inv = input.invoicing;
  if (inv) {
    const at = (text: string, tone: Tone): Status => ({
      text,
      tone,
      section: SECTION.pay,
    });
    const valid = inv.invoices.find((i) => i.status === "valid");
    const creating = inv.invoices.find((i) => i.status === "creating");
    const last = inv.invoices.at(-1);
    if (valid) invoice = at("Factura emitida", "ok");
    else if (creating?.stuck) {
      alerts.push({
        tone: "error",
        text: "Facturapi no respondió al timbrar la factura.",
        section: SECTION.pay,
      });
      invoice = at("Factura sin respuesta", "error");
    } else if (creating) invoice = at("Facturando…", "neutral");
    else if (inv.global)
      invoice = at(`En la global de ${inv.global.monthText}`, "ok");
    else if (last?.status === "failed" && !inv.refunded) {
      alerts.push({
        tone: "error",
        text: `La factura falló${last.error ? `: ${last.error}` : "."}`,
        section: SECTION.pay,
      });
      invoice = at("Factura falló", "error");
    } else if (inv.refunded)
      invoice = at("Sin factura (reembolsado)", "neutral");
    else if (inv.billing && inv.delivered) {
      alerts.push({
        tone: "warn",
        text: "Pedido entregado con datos de facturación y sin su factura.",
        section: SECTION.pay,
      });
      invoice = at("Factura por emitir", "warn");
    } else if (inv.billing) invoice = at("Se factura al entregar", "neutral");
    else if (inv.globalIssued)
      invoice = at(`Global de ${inv.globalIssued} ya emitida`, "neutral");
    else invoice = at("Sin datos: va a la global", "neutral");
  }

  return {
    stage: {
      text: stageLabel(order.stage, order.fulfillment),
      tone: order.stage === "refunded" ? "warn" : "neutral",
      section: SECTION.status,
    },
    delivery: {
      text: shipped
        ? `Envío${order.shippingPostalCode ? ` · CP ${order.shippingPostalCode}` : ""}`
        : "Recoger en tienda",
      tone: "neutral",
      section: SECTION.ship,
    },
    print,
    shipping,
    invoice,
    // Errors first; each group keeps its order.
    alerts: [
      ...alerts.filter((a) => a.tone === "error"),
      ...alerts.filter((a) => a.tone === "warn"),
    ],
  };
}
