import {
  ArrowLeftIcon,
  DownloadIcon,
  ExternalLinkIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
  StoreIcon,
  TruckIcon,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CartLineImage } from "@/components/cart/cart-line-image";
import { OrderStatusPanel } from "@/components/admin/order-status-panel";
import { PrintFiles, hasPrintWork } from "@/components/admin/print-files";
import { labelKind, labelKindOfItem } from "@/lib/label-kinds";
import { ResendButton } from "@/components/admin/resend-button";
import { staffStepDetails } from "@/components/admin/staff-step-details";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { requireStaff } from "@/lib/admin/staff";
import { getAdminOrder } from "@/lib/orders/admin";
import { addressLines, postalCodeMismatch } from "@/lib/shipping/delivery";
import { orderShippingLines } from "@/lib/shipping/describe";
import { listShipments } from "@/lib/shipping/shipments";
import { ShipmentLabel } from "@/components/admin/shipment-label";
import { labelBlock } from "./label-block";
import { formatCentavos } from "@/lib/orders/email";
import { lineImage } from "@/lib/orders/line-image";
import { getPaidLines } from "@/lib/orders/server";
import { listAdjustments } from "@/lib/print/adjustments";
import { InvoiceCard } from "@/components/admin/invoice-card";
import { adminInvoiceView } from "@/lib/invoicing/admin-view";
import { getSettings } from "@/lib/settings/server";
import { timeAgo, whatsAppLink } from "@/lib/orders/format";
import {
  nextStage,
  stageLabel,
  emailTracked,
  undoTarget,
  type EventKind,
} from "@/lib/orders/stages";
import { buildTimeline, refundedFrom } from "@/lib/orders/timeline";
import { orderLabel } from "@/lib/orders/types";
import { isBoardStage } from "@/lib/orders/board";
import { webhookMissing } from "@/lib/orders/webhook";
import { stripeTestMode } from "@/lib/stripe/server";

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

const card = "bg-card rounded-2xl border p-5";
const cardTitle =
  "text-muted-foreground mb-3 text-xs font-medium tracking-wide uppercase";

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
  const wa = whatsAppLink(order.phone);
  const mismatch = postalCodeMismatch(order);
  const shipped = order.fulfillment === "shipping";
  const label = shipped ? labelBlock(order, settings, shipments) : null;
  const stripeUrl = order.stripePaymentIntentId
    ? `https://dashboard.stripe.com/${stripeTestMode() ? "test/" : ""}payments/${encodeURIComponent(order.stripePaymentIntentId)}`
    : null;
  const products = order.lines.reduce((sum, l) => sum + l.quantity, 0);
  // A refunded order's latest refund, when its customer email is tracked.
  const lastRefund =
    order.stage === "refunded"
      ? events.findLast((e) => e.kind === "refund")
      : undefined;
  const refundEvent =
    lastRefund && emailTracked(lastRefund) ? lastRefund : null;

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

      {noWebhook ? (
        <div
          role="alert"
          data-testid="webhook-missing"
          className="border-destructive/40 bg-destructive/5 space-y-1 rounded-2xl border p-4 text-sm"
        >
          <p className="text-destructive font-medium">
            Stripe no avisó de este pago.
          </p>
          <p className="text-muted-foreground text-pretty">
            El pago se confirmó cuando el cliente regresó a la tienda, pero el
            webhook de Stripe nunca llegó. Revisa en Stripe (Developers →
            Webhooks) que el endpoint de este sitio exista y responda 200: sin
            él, los pedidos de clientes que cierran la página antes de volver se
            quedan sin confirmar.
          </p>
        </div>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <aside className="lg:sticky lg:top-[calc(1.5rem+env(safe-area-inset-top,0px))] lg:order-last">
          <OrderStatusPanel
            orderId={order.id}
            stage={order.stage}
            next={nextStage(order.stage)}
            fulfillment={order.fulfillment}
            previous={previous}
            refundEmailed={Boolean(refundEvent?.emailSentAt)}
            shipDefaults={label?.shipDefaults}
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
          <section className={card}>
            <h2 className={cardTitle}>
              Productos · {products} {products === 1 ? "pieza" : "piezas"}
            </h2>
            <ul className="divide-y">
              {order.lines.map((line) => {
                const image = line.designFileId
                  ? null
                  : lineImage(
                      line.kind,
                      configByCartLine.get(line.cartLineId),
                      // Staff may open the designs of paid orders.
                      true,
                    );
                return (
                  <li key={line.position} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex gap-4">
                      {line.designFileId ? (
                        // eslint-disable-next-line @next/next/no-img-element -- private, auth-checked route
                        <img
                          src={`/api/design-files/${line.designFileId}/thumbnail`}
                          alt=""
                          loading="lazy"
                          className="bg-muted size-20 shrink-0 rounded-xl border object-contain"
                        />
                      ) : image ? (
                        <CartLineImage
                          image={image}
                          laserLayouts={settings.laser.formats}
                          className="rounded-xl"
                        />
                      ) : (
                        <div
                          aria-hidden
                          className="bg-muted size-20 shrink-0 rounded-xl border"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <p className="font-medium">
                            {line.title}
                            {staffHintOf(line.kind)}
                          </p>
                          <p className="font-medium tabular-nums">
                            {formatCentavos(line.unitCentavos * line.quantity)}
                          </p>
                        </div>
                        <p className="text-muted-foreground text-sm">
                          {line.details.join(" · ")}
                        </p>
                        <p className="text-muted-foreground text-sm">
                          {line.quantity} × {formatCentavos(line.unitCentavos)}
                        </p>
                        {line.designFileId && !hasPrintWork(line.kind) ? (
                          <a
                            href={`/api/design-files/${line.designFileId}`}
                            className="text-brand-ink inline-flex items-center gap-1 pt-1 text-sm font-medium hover:underline"
                          >
                            <DownloadIcon className="size-4" aria-hidden />
                            Descargar diseño
                          </a>
                        ) : null}
                      </div>
                    </div>
                    <PrintFiles
                      orderId={order.id}
                      position={line.position}
                      kind={line.kind}
                      config={configByCartLine.get(line.cartLineId)}
                      printSpec={
                        paidLines.find((l) => l.cartLineId === line.cartLineId)
                          ?.printSpec
                      }
                      digital={settings.digital}
                      laser={settings.laser}
                      quantity={line.quantity}
                      designFileId={line.designFileId}
                      sheetVersions={sheetVersions.get(line.position)}
                    />
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="grid gap-6 sm:grid-cols-2">
            <section className={card}>
              <h2 className={cardTitle}>Cliente</h2>
              <p className="font-medium break-words">
                {order.name ?? "Sin nombre"}
              </p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {order.email ? (
                  <li>
                    <a
                      href={`mailto:${order.email}`}
                      className="hover:text-brand-ink inline-flex items-center gap-2 break-all"
                    >
                      <MailIcon
                        className="text-muted-foreground size-4 shrink-0"
                        aria-hidden
                      />
                      {order.email}
                    </a>
                  </li>
                ) : null}
                {order.phone ? (
                  <li className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-2">
                      <PhoneIcon
                        className="text-muted-foreground size-4 shrink-0"
                        aria-hidden
                      />
                      {order.phone}
                    </span>
                    {wa ? (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
                      >
                        <MessageCircleIcon className="size-3.5" aria-hidden />
                        WhatsApp
                      </a>
                    ) : null}
                  </li>
                ) : null}
              </ul>
            </section>

            <section className={card}>
              <h2 className={cardTitle}>Pago</h2>
              <p className="text-xl font-semibold tabular-nums">
                {formatCentavos(order.totalCentavos)}
              </p>
              <p className="text-muted-foreground text-sm">IVA incluido</p>
              {order.shippingCentavos > 0 ? (
                <p className="text-muted-foreground text-sm">
                  Incluye envío {formatCentavos(order.shippingCentavos)}
                </p>
              ) : null}
              {order.paidAt ? (
                <p className="text-muted-foreground mt-2 text-sm">
                  {dateFormat.format(order.paidAt)}
                </p>
              ) : null}
              {stripeUrl ? (
                <a
                  href={stripeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-brand-ink mt-2 inline-flex items-center gap-1 text-sm font-medium hover:underline"
                >
                  Ver en Stripe
                  <ExternalLinkIcon className="size-3.5" aria-hidden />
                </a>
              ) : null}
              {invoicing ? (
                <div className="mt-4 border-t pt-4">
                  <InvoiceCard orderId={order.id} {...invoicing} />
                </div>
              ) : null}
            </section>

            <section className={card} data-testid="admin-delivery">
              <h2 className={cardTitle}>Entrega</h2>
              <p className="inline-flex items-center gap-2 font-medium">
                {shipped ? (
                  <TruckIcon className="size-4 shrink-0" aria-hidden />
                ) : (
                  <StoreIcon className="size-4 shrink-0" aria-hidden />
                )}
                {shipped ? "Envío a domicilio" : "Recoger en tienda"}
              </p>
              {shipped ? (
                order.shippingAddress ? (
                  <div className="mt-2 text-sm">
                    {addressLines(order.shippingAddress).map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                  </div>
                ) : (
                  <p className="text-destructive mt-2 text-sm">
                    Sin dirección: revisa el pago en Stripe.
                  </p>
                )
              ) : null}
              {shipped && (order.carrier || order.trackingNumber) ? (
                <p className="text-muted-foreground mt-2 text-sm">
                  {[
                    order.carrier && `Paquetería: ${order.carrier}`,
                    order.trackingNumber && `Guía: ${order.trackingNumber}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
              {shipped && order.shippingIssue ? (
                <p
                  role="alert"
                  className="text-destructive mt-2 text-sm font-medium"
                  data-testid="admin-shipping-issue"
                >
                  {order.shippingIssue}
                </p>
              ) : null}
              {shipped && order.shippingQuote ? (
                <div
                  className="text-muted-foreground mt-2 space-y-0.5 text-sm"
                  data-testid="admin-shipping-quote"
                >
                  {orderShippingLines(order.shippingQuote).map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </div>
              ) : null}
              {label ? (
                <ShipmentLabel
                  orderId={order.id}
                  shipments={label.views}
                  blocked={label.blocked}
                />
              ) : null}
              {mismatch ? (
                <p role="alert" className="text-destructive mt-2 text-sm">
                  CP de la dirección ({mismatch.actual}) distinto al cotizado (
                  {mismatch.quoted}). Revisa el costo de envío.
                </p>
              ) : null}
            </section>
          </div>

          <details className={`${card} group`}>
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
                      {event.byName ?? "Sistema"}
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

/** " (digital)" / " (láser)" after a custom label's title, for staff. */
function staffHintOf(itemKind: string) {
  const kind = labelKindOfItem(itemKind);
  return kind ? (
    <span className="text-muted-foreground font-normal">
      {" "}
      ({labelKind(kind).staffHint})
    </span>
  ) : null;
}
