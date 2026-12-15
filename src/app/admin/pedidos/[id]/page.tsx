import { ArrowLeftIcon, MailIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderStatusPanel } from "@/components/admin/order-status-panel";
import { hasPrintWork } from "@/components/admin/print-files";
import { ResendButton } from "@/components/admin/resend-button";
import { staffStepDetails } from "@/components/admin/staff-step-details";
import {
  OrderCustomer,
  OrderDelivery,
  OrderPayment,
} from "@/components/admin/order/order-details";
import { OrderLines } from "@/components/admin/order/order-lines";
import {
  OrderSection,
  OrderSummary,
} from "@/components/admin/order/order-summary";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { requireStaff } from "@/lib/admin/staff";
import { adminInvoiceView } from "@/lib/invoicing/admin-view";
import { getAdminOrder } from "@/lib/orders/admin";
import { isBoardStage } from "@/lib/orders/board";
import { formatCentavos } from "@/lib/orders/email";
import { timeAgo } from "@/lib/orders/format";
import { SECTION, orderOverview } from "@/lib/orders/overview";
import { getPaidLines } from "@/lib/orders/server";
import {
  emailTracked,
  nextStage,
  stageLabel,
  undoTarget,
  type EventKind,
} from "@/lib/orders/stages";
import { buildTimeline, refundedFrom } from "@/lib/orders/timeline";
import { orderLabel } from "@/lib/orders/types";
import { webhookMissing } from "@/lib/orders/webhook";
import { listAdjustments } from "@/lib/print/adjustments";
import { lineFacts } from "@/lib/print/line-facts";
import { getSettings } from "@/lib/settings/server";
import { listShipments } from "@/lib/shipping/shipments";
import { canSimulateScans, trackingSummary } from "@/lib/shipping/tracking";
import { latestScans } from "@/lib/shipping/tracking-server";
import { stripeTestMode } from "@/lib/stripe/server";
import { labelBlock } from "./label-block";

const KIND_LABEL: Record<EventKind, string> = {
  paid: "Pago recibido",
  advance: "Avanzó a",
  undo: "Regresó a",
  refund: "Marcado como",
};

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Monterrey",
});

export default async function AdminOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireStaff();
  const { id } = await params;
  // The lines' frozen configs are for the Tienda products' pictures; best
  // effort (without them those lines show an empty box), and loaded alongside
  // the order since they need only its id.
  const [found, paidLines, { settings }, shipments, sheetVersions, invoicing] =
    await Promise.all([
      getAdminOrder(id),
      getPaidLines(id).catch((error) => {
        console.error("admin: could not load the order's lines:", error);
        return [];
      }),
      getSettings(),
      listShipments(id).catch((error) => {
        console.error("admin: could not load the order's labels:", error);
        return [];
      }),
      listAdjustments(id).catch((error) => {
        console.error("admin: could not load the sheet adjustments:", error);
        return new Map();
      }),
      adminInvoiceView(id).catch((error) => {
        console.error("admin: could not load the order's invoices:", error);
        return null;
      }),
    ]);
  if (!found) notFound();
  const { order, events, webhookAt } = found;
  const noWebhook = webhookMissing(order, webhookAt);
  const configByCartLine = new Map(
    paidLines.map((l) => [l.cartLineId, l.config]),
  );
  const steps = buildTimeline(order.stage, events, order.fulfillment);
  const previous = undoTarget(
    order.stage,
    order.stage === "refunded" ? refundedFrom(events) : null,
  );
  const shipped = order.fulfillment === "shipping";
  const label = shipped ? labelBlock(order, settings, shipments) : null;
  // Estafeta moves shipping orders with a live guía (its scans).
  const liveLabel = shipped
    ? shipments.find((s) => s.status === "created" && s.trackingNumber)
    : undefined;
  const lastScan = liveLabel
    ? ((
        await latestScans([liveLabel.id]).catch((error) => {
          console.error("admin: could not load the label's scans:", error);
          return new Map();
        })
      ).get(liveLabel.id) ?? null)
    : null;
  const tracking = trackingSummary({
    stage: order.stage,
    tracked: Boolean(liveLabel),
    lastScan,
    shippedAt:
      events.findLast((e) => e.stage === "ready" && e.kind === "advance")
        ?.createdAt ?? null,
    now: new Date(),
    ago: (d) => timeAgo(d),
  });
  const stripeUrl = order.stripePaymentIntentId
    ? `https://dashboard.stripe.com/${stripeTestMode() ? "test/" : ""}payments/${encodeURIComponent(order.stripePaymentIntentId)}`
    : null;
  // A refunded order's latest refund, when its customer email is tracked.
  const lastRefund =
    order.stage === "refunded"
      ? events.findLast((e) => e.kind === "refund")
      : undefined;
  const refundEvent =
    lastRefund && emailTracked(lastRefund) ? lastRefund : null;
  const extras = (line: (typeof order.lines)[number]) => {
    const paid = paidLines.find((l) => l.cartLineId === line.cartLineId);
    return {
      config: configByCartLine.get(line.cartLineId),
      printSpec: paid?.printSpec,
      versions: sheetVersions.get(line.position),
    };
  };
  const customLines = order.lines.filter((l) => hasPrintWork(l.kind));
  const overview = orderOverview({
    order,
    webhookMissing: noWebhook,
    printLines: customLines.map((line) => {
      const x = extras(line);
      return {
        title: line.title,
        facts: lineFacts(
          {
            orderId: order.id,
            position: line.position,
            kind: line.kind,
            config: x.config,
            printSpec: x.printSpec,
            quantity: line.quantity,
          },
          settings,
          x.versions,
        ),
      };
    }),
    shipments: label?.views ?? [],
    trackingWarning: tracking?.warning ?? null,
    refundEmail: refundEvent
      ? { sent: Boolean(refundEvent.emailSentAt) }
      : null,
    invoicing,
  });
  const sections = [
    customLines.length > 0 ? "print" : "products",
    "ship",
    "pay",
    "customer",
  ] as const;
  const numberOf = (s: (typeof sections)[number]) => sections.indexOf(s) + 1;

  return (
    <>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={
              isBoardStage(order.stage)
                ? "/admin/pedidos"
                : `/admin/pedidos?etapa=${order.stage}`
            }
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
          >
            <ArrowLeftIcon className="size-4" aria-hidden />
            Pedidos
          </Link>
          <Link
            href={`/admin/pedidos/${order.id}/correos`}
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
          >
            <MailIcon className="size-4" aria-hidden />
            Vista previa de correos
          </Link>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-tight">
              {orderLabel(order.number)}
            </h1>
            <p className="text-muted-foreground mt-1 break-words">
              {order.name ?? order.email ?? "Sin nombre"}
              {order.paidAt ? (
                <>
                  {" · Pagado "}
                  <time
                    dateTime={order.paidAt.toISOString()}
                    title={dateFormat.format(order.paidAt)}
                  >
                    {timeAgo(order.paidAt)}
                  </time>
                </>
              ) : null}
            </p>
          </div>
          <p className="text-2xl font-semibold tabular-nums">
            {formatCentavos(order.totalCentavos)}
          </p>
        </div>
      </div>

      <OrderSummary overview={overview} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <aside
          id={SECTION.status}
          className="scroll-mt-24 lg:sticky lg:top-24 lg:order-last"
        >
          <OrderStatusPanel
            orderId={order.id}
            stage={order.stage}
            next={nextStage(order.stage)}
            fulfillment={order.fulfillment}
            previous={previous}
            refundEmailed={Boolean(refundEvent?.emailSentAt)}
            shipDefaults={label?.shipDefaults}
            tracking={tracking ?? undefined}
            simulateScans={canSimulateScans(process.env.VERCEL_ENV)}
          >
            <div className="border-t pt-5">
              <OrderTimeline steps={steps} details={staffStepDetails} />
            </div>
            <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs">
              <span>Correo a la tienda</span>
              {order.notifiedAt ? (
                <span>Enviado</span>
              ) : (
                <span className="flex items-center gap-2">
                  <span className="text-destructive">No enviado</span>
                  <ResendButton
                    target={{ orderId: order.id }}
                    label="Reenviar correo a la tienda"
                  />
                </span>
              )}
            </div>
            {refundEvent ? (
              <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs">
                <span>Correo de reembolso</span>
                {refundEvent.emailSentAt ? (
                  <span>Enviado</span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span className="text-destructive">
                      No enviado
                      {refundEvent.emailError
                        ? ` (${refundEvent.emailError})`
                        : ""}
                    </span>
                    <ResendButton
                      target={{ eventId: refundEvent.id }}
                      label="Reenviar correo de reembolso"
                    />
                  </span>
                )}
              </div>
            ) : null}
          </OrderStatusPanel>
        </aside>

        <div className="min-w-0 space-y-6">
          <OrderSection
            id={SECTION.print}
            number={numberOf(customLines.length > 0 ? "print" : "products")}
            title={customLines.length > 0 ? "Imprimir" : "Productos"}
            status={overview.print}
          >
            <OrderLines
              orderId={order.id}
              lines={order.lines}
              extras={extras}
              settings={settings}
            />
          </OrderSection>

          <OrderSection
            id={SECTION.ship}
            number={numberOf("ship")}
            title={shipped ? "Enviar" : "Entrega"}
            status={overview.shipping ?? overview.delivery}
            testId="admin-delivery"
          >
            <OrderDelivery order={order} label={label} />
          </OrderSection>

          <OrderSection
            id={SECTION.pay}
            number={numberOf("pay")}
            title={invoicing ? "Pago y factura" : "Pago"}
            status={overview.invoice}
          >
            <OrderPayment
              order={order}
              stripeUrl={stripeUrl}
              webhookMissing={noWebhook}
              invoicing={invoicing}
            />
          </OrderSection>

          <OrderSection
            id={SECTION.customer}
            number={numberOf("customer")}
            title="Cliente"
          >
            <OrderCustomer order={order} />
          </OrderSection>

          <details className="bg-card group rounded-2xl border p-5">
            <summary className="text-muted-foreground cursor-pointer text-sm font-medium select-none">
              Actividad completa ({events.length})
            </summary>
            <ul className="mt-3 space-y-2 text-sm">
              {events.map((event) => (
                <li
                  key={event.id}
                  className="flex flex-wrap justify-between gap-x-3"
                >
                  <span>
                    {KIND_LABEL[event.kind]}
                    {event.kind === "paid"
                      ? ""
                      : ` ${stageLabel(event.stage, order.fulfillment)}`}
                    <span className="text-muted-foreground">
                      {" · "}
                      {event.source === "estafeta"
                        ? "Estafeta (automático)"
                        : (event.byName ?? "Sistema")}
                      {event.note ? ` · a mano: ${event.note}` : ""}
                      {emailTracked(event)
                        ? event.emailSentAt
                          ? " · correo enviado"
                          : ` · correo no enviado${event.emailError ? ` (${event.emailError})` : ""}`
                        : ""}
                    </span>
                  </span>
                  <time
                    dateTime={event.createdAt.toISOString()}
                    className="text-muted-foreground tabular-nums"
                  >
                    {dateFormat.format(event.createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </div>
    </>
  );
}
