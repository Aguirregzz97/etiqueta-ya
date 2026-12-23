import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  PackageSearchIcon,
  RotateCcwIcon,
  StoreIcon,
  TruckIcon,
} from "lucide-react";
import { addressLines } from "@/lib/shipping/delivery";
import { customerTrackingUrl } from "@/lib/shipping/shipments";
import { orderScans } from "@/lib/shipping/tracking-server";
import { CarrierScans } from "@/components/orders/carrier-scans";
import { estimateDayText, estimateOrder } from "@/lib/orders/estimate";
import { CartLineImage } from "@/components/cart/cart-line-image";
import { buttonVariants } from "@/components/ui/button";
import { RefreshWhilePending } from "@/components/orders/refresh-while-pending";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { SyncCartAfterPayment } from "@/components/orders/sync-cart-after-payment";
import { ContactLinks } from "@/components/site/contact-links";
import { PickupPlace } from "@/components/site/pickup-place";
import { getRequester } from "@/lib/design-files/server";
import {
  confirmWithStripe,
  needsStripeCheck,
  type SessionState,
} from "@/lib/orders/confirm";
import { formatCentavos } from "@/lib/orders/email";
import { listEvents } from "@/lib/orders/events";
import { lineImage } from "@/lib/orders/line-image";
import {
  findOrderForLink,
  findOrderForRequester,
  getOrder,
  getPaidLines,
} from "@/lib/orders/server";
import { reorderHref } from "@/lib/orders/reorder";
import { stageLabel, type Stage } from "@/lib/orders/stages";
import { buildTimeline } from "@/lib/orders/timeline";
import { getSettings } from "@/lib/settings/server";
import { siteOrigin } from "@/lib/stripe/server";
import { cn } from "@/lib/utils";
import {
  OrderInvoice,
  type OrderInvoiceView,
} from "@/components/invoicing/order-invoice";
import { EMPTY_BILLING } from "@/lib/invoicing/billing";
import { facturapiConfigured } from "@/lib/invoicing/facturapi";
import { folioOf } from "@/lib/invoicing/issue";
import {
  invoiceRequestOpen,
  monthText,
  mtyMonth,
} from "@/lib/invoicing/period";
import {
  deliveredAt,
  getBillingProfile,
  invoicesOfOrder,
} from "@/lib/invoicing/server";
import {
  orderLabel,
  type OrderRecord,
  type OrderStatus,
} from "@/lib/orders/types";
import type { BillingData } from "@/lib/invoicing/billing";

export const metadata: Metadata = {
  title: "Tu pedido",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "long",
  timeZone: "America/Monterrey",
});

const STATUS_TEXT: Record<OrderStatus, string> = {
  pending: "Confirmando tu pago…",
  awaiting_payment:
    "Tu pago está en proceso. Te avisaremos cuando se confirme.",
  paid: "Pago recibido.",
  canceled: "Este pedido se canceló.",
};

const STAGE_TEXT: Record<Stage, string> = {
  new: "Pago recibido. Te avisaremos cuando tu pedido entre a producción.",
  in_production: "Tu pedido está en producción.",
  // Shipping orders say "va en camino" instead (below).
  ready:
    "Tu pedido está listo. Ya puedes pasar por él a nuestra sucursal; menciona tu número de pedido.",
  delivered: "Tu pedido fue entregado. ¡Gracias por tu compra!",
  refunded: "Este pedido fue reembolsado.",
};

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
}) {
  const { id } = await params;
  const { t } = await searchParams;
  const load = async () => {
    // The browser that placed the order, or a signed link from an email.
    const own = await findOrderForRequester(id, await getRequester());
    if (own) {
      if (!needsStripeCheck(own)) {
        return { order: own, owner: true, session: null as SessionState };
      }
      // Back from Checkout: ask Stripe instead of only waiting for the
      // webhook, so a slow or broken webhook doesn't leave the customer
      // without a confirmation. Re-read whatever happened: the order may be
      // paid even if a later step (an email) failed.
      const session = await confirmWithStripe(own, await siteOrigin());
      const order = session ? ((await getOrder(id)) ?? own) : own;
      return { order, owner: true, session };
    }
    const linked = await findOrderForLink(id, t);
    return linked
      ? { order: linked, owner: false, session: null as SessionState }
      : null;
  };
  const [found, { settings }] = await Promise.all([
    load().catch((error) => {
      console.error("orders: could not load the order page:", error);
      return null;
    }),
    getSettings(),
  ]);
  if (!found) notFound();
  const { order, owner, session } = found;

  const paid = order.status === "paid";
  const placed = order.status === "paid" || order.status === "awaiting_payment";
  const refunded = order.stage === "refunded";
  // Loaded together. The lines' frozen configs: pictures, "Pedir de nuevo"
  // and the cart sync; the history: the timeline's dates; the tracking
  // link while on its way and after (not once refunded). All best effort.
  const [paidLines, events, trackUrl, scans] = await Promise.all([
    placed
      ? getPaidLines(order.id).catch((error) => {
          console.error("orders: could not load the paid lines:", error);
          return [];
        })
      : [],
    paid
      ? listEvents(order.id).catch((error) => {
          console.error("orders: could not load the order history:", error);
          return [];
        })
      : [],
    paid && !refunded ? customerTrackingUrl(order) : null,
    // The carrier's scans, shown under "Enviado".
    paid && !refunded && order.fulfillment === "shipping"
      ? orderScans(order.id).catch((error) => {
          console.error("orders: could not load the carrier's scans:", error);
          return [];
        })
      : [],
  ]);
  const steps = paid
    ? buildTimeline(order.stage, events, order.fulfillment)
    : [];
  // "Listo aprox. …" until it's ready (or shipped).
  const estimate =
    paid && order.paidAt
      ? estimateOrder({
          paidAt: order.paidAt,
          stage: order.stage,
          fulfillment: order.fulfillment,
          shippingDays: order.shippingQuote?.days ?? null,
        })
      : null;
  // "Pedir de nuevo" is for whoever placed the order (their designs).
  const canReorder = owner && paid;
  const configByCartLine = new Map(
    paidLines.map((l) => [l.cartLineId, l.config]),
  );
  const pieces = order.lines.reduce((sum, l) => sum + l.quantity, 0);
  const thanks = order.status !== "canceled" && !refunded;
  // "Factura": paid orders that weren't refunded, best effort.
  const invoicing =
    paid && !refunded && facturapiConfigured()
      ? await invoiceView(order, owner).catch((error) => {
          console.error(
            "invoicing: could not load the order's invoice:",
            error,
          );
          return null;
        })
      : null;

  return (
    <main
      className={cn(
        "mx-auto w-full space-y-8 px-4 py-12 lg:px-8",
        paid ? "max-w-5xl" : "max-w-2xl",
      )}
    >
      {/* Only the browser that placed the order syncs its cart. */}
      {owner && placed ? <SyncCartAfterPayment lines={paidLines} /> : null}
      <header className="space-y-2">
        {thanks ? (
          <p className="text-brand-ink text-sm font-semibold tracking-wide uppercase">
            ¡Gracias por tu compra!
          </p>
        ) : null}
        <h1 className="text-3xl font-semibold tracking-tight">
          Pedido {orderLabel(order.number)}
        </h1>
        <p className="text-muted-foreground">
          {dateFormat.format(order.paidAt ?? order.createdAt)} · {pieces}{" "}
          {pieces === 1 ? "producto" : "productos"} ·{" "}
          {formatCentavos(order.totalCentavos)}
        </p>
        {paid ? null : (
          <p role="status" data-testid="order-status" className="pt-2">
            {STATUS_TEXT[order.status]}
          </p>
        )}
        <RefreshWhilePending
          pending={order.status === "pending"}
          orderLabel={orderLabel(order.number)}
          paymentDone={session === "complete"}
          contact={<ContactLinks />}
        />
      </header>

      <div
        className={cn(
          "grid items-start gap-6",
          paid && "lg:grid-cols-[minmax(0,1fr)_22rem]",
        )}
      >
        {paid ? (
          <aside className="lg:sticky lg:top-24 lg:order-last">
            <section
              aria-label="Estado del pedido"
              className="bg-card space-y-5 rounded-2xl border p-5 shadow-xs"
            >
              <div className="space-y-1">
                <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                  Estado
                </p>
                <p
                  className={cn(
                    "inline-flex items-center gap-2 text-lg font-semibold",
                    refunded && "text-destructive",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "size-2.5 rounded-full",
                      refunded
                        ? "bg-destructive"
                        : order.stage === "delivered"
                          ? "bg-emerald-500"
                          : "bg-brand animate-pulse",
                    )}
                  />
                  {stageLabel(order.stage, order.fulfillment)}
                </p>
                <p
                  role="status"
                  data-testid="order-status"
                  className="text-muted-foreground text-sm"
                >
                  {order.stage === "ready" && order.fulfillment === "shipping"
                    ? "Tu pedido va en camino."
                    : STAGE_TEXT[order.stage]}
                </p>
                {estimate?.late ? (
                  // Past the date and not ready: no date in the past.
                  <p
                    className="bg-muted/50 mt-2 rounded-xl p-3 text-sm text-pretty"
                    data-testid="order-estimate"
                    data-late
                  >
                    Está tardando un poco más de lo previsto. Te escribimos en
                    cuanto{" "}
                    {order.fulfillment === "pickup"
                      ? "esté listo para recoger"
                      : "salga de Monterrey"}
                    .
                  </p>
                ) : estimate ? (
                  <div
                    className="bg-muted/50 mt-2 space-y-1 rounded-xl p-3 text-sm"
                    data-testid="order-estimate"
                  >
                    <dl className="space-y-1">
                      <div className="flex flex-wrap justify-between gap-x-3">
                        <dt className="text-muted-foreground">
                          {order.fulfillment === "pickup"
                            ? "Listo para recoger"
                            : "Sale de Monterrey"}
                        </dt>
                        <dd className="font-medium">
                          aprox. el {estimateDayText(estimate.ready)}
                        </dd>
                      </div>
                      {estimate.arrives ? (
                        <div className="flex flex-wrap justify-between gap-x-3">
                          <dt className="text-muted-foreground">
                            Llega a tu domicilio
                          </dt>
                          <dd className="font-medium">
                            aprox. el {estimateDayText(estimate.arrives)}
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                    <p className="text-muted-foreground pt-1 text-xs">
                      Fechas estimadas, en días hábiles. Te escribimos en cada
                      paso.
                    </p>
                  </div>
                ) : null}
                {order.stage === "ready" && order.fulfillment === "pickup" ? (
                  <PickupPlace className="pt-1" />
                ) : null}
                {order.fulfillment === "shipping" &&
                (order.carrier || order.trackingNumber) ? (
                  <div className="space-y-2">
                    <p className="text-sm">
                      {[
                        order.carrier && `Paquetería: ${order.carrier}`,
                        order.trackingNumber && `Guía: ${order.trackingNumber}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {trackUrl ? (
                      <a
                        href={trackUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                        })}
                        data-testid="order-track"
                      >
                        <PackageSearchIcon data-icon="inline-start" />
                        Rastrear envío
                        <span className="sr-only">
                          {" "}
                          (se abre en otra pestaña)
                        </span>
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="border-t pt-5">
                <OrderTimeline
                  steps={steps}
                  // Where the package is: the carrier's scans under "Enviado".
                  details={(step) =>
                    // Only once it's shipped (a staff undo can take it back).
                    step.stage === "ready" &&
                    step.state !== "todo" &&
                    scans.length > 0 ? (
                      <CarrierScans scans={scans} />
                    ) : null
                  }
                />
              </div>
            </section>
          </aside>
        ) : null}

        <div className="min-w-0 space-y-6">
          <section
            id="pedir-de-nuevo"
            aria-label="Productos"
            className="scroll-mt-24 space-y-3"
          >
            <h2 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Productos
            </h2>
            <ul className="space-y-3">
              {order.lines.map((line) => {
                const config = configByCartLine.get(line.cartLineId);
                const image = lineImage(line.kind, config, owner);
                const again = canReorder
                  ? reorderHref(order.id, {
                      kind: line.kind,
                      config,
                      position: line.position,
                    })
                  : null;
                return (
                  <li
                    key={line.position}
                    className="bg-card overflow-hidden rounded-2xl border"
                  >
                    <div className="flex gap-4 p-4">
                      {image ? (
                        <CartLineImage
                          image={image}
                          laserLayouts={settings.laser.formats}
                        />
                      ) : null}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <p className="font-medium">{line.title}</p>
                          <p className="font-semibold tabular-nums">
                            {formatCentavos(line.unitCentavos * line.quantity)}
                          </p>
                        </div>
                        <p className="text-muted-foreground text-sm">
                          {line.details.join(" · ")}
                        </p>
                        <p className="text-muted-foreground text-sm">
                          Cantidad: {line.quantity}
                          {line.quantity > 1
                            ? ` · ${formatCentavos(line.unitCentavos)} c/u`
                            : ""}
                        </p>
                      </div>
                    </div>
                    {again ? (
                      <div className="bg-muted/40 flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2.5">
                        <p className="text-muted-foreground text-xs">
                          ¿Necesitas más? Ajusta cantidad o material y agrégalo
                          al carrito.
                        </p>
                        <Link
                          href={again}
                          className={cn(
                            buttonVariants({ variant: "outline", size: "sm" }),
                            "bg-background shrink-0",
                          )}
                        >
                          <RotateCcwIcon data-icon="inline-start" />
                          Pedir de nuevo
                        </Link>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="bg-card space-y-4 rounded-2xl border p-5">
            {order.shippingCentavos > 0 ? (
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <p className="text-muted-foreground">Envío</p>
                <p className="tabular-nums">
                  {formatCentavos(order.shippingCentavos)}
                </p>
              </div>
            ) : null}
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-muted-foreground">Total (IVA incluido)</p>
              <p className="text-2xl font-semibold tabular-nums">
                {formatCentavos(order.totalCentavos)}
              </p>
            </div>
            {order.status === "canceled" ? (
              <Link href="/carrito" className={buttonVariants()}>
                Volver al carrito
              </Link>
            ) : (
              <div className="flex items-start gap-2 border-t pt-4 text-sm">
                {order.fulfillment === "shipping" ? (
                  <TruckIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                ) : (
                  <StoreIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                )}
                <div className="text-muted-foreground">
                  <p className="text-foreground font-medium">
                    {order.fulfillment === "shipping"
                      ? "Envío a domicilio"
                      : "Recoger en nuestra sucursal"}
                  </p>
                  {order.fulfillment === "shipping" ? (
                    order.shippingAddress ? (
                      addressLines(order.shippingAddress).map((line, i) => (
                        <p key={i}>{line}</p>
                      ))
                    ) : null
                  ) : // Once ready, the status card already shows it.
                  order.stage === "ready" ? null : (
                    <PickupPlace className="mt-1" />
                  )}
                </div>
              </div>
            )}
          </section>
          {invoicing ? (
            <OrderInvoice
              orderId={order.id}
              token={typeof t === "string" ? t : null}
              view={invoicing.view}
              prefill={invoicing.prefill}
              emailPlaceholder={order.email ?? "tu correo"}
            />
          ) : null}
        </div>
      </div>
    </main>
  );
}

/** The order's invoice as the customer sees it, and the form's prefill. */
async function invoiceView(
  order: OrderRecord,
  owner: boolean,
): Promise<{ view: OrderInvoiceView; prefill: BillingData }> {
  const { own, global } = await invoicesOfOrder(order.id);
  const profile =
    !order.billing && owner && order.ownerUserId
      ? await getBillingProfile(order.ownerUserId)
      : null;
  const source = order.billing ?? profile;
  const prefill: BillingData = source
    ? {
        rfc: source.rfc,
        legalName: source.legalName,
        zip: source.zip,
        taxSystem: source.taxSystem,
        cfdiUse: source.cfdiUse,
        email: source.email,
      }
    : EMPTY_BILLING;
  const live = own.find((i) => i.status === "valid" || i.status === "creating");
  if (live?.status === "valid")
    return {
      view: {
        kind: "issued",
        invoiceId: live.id,
        folio: folioOf({ series: live.series, folio_number: live.folioNumber }),
      },
      prefill,
    };
  if (live) return { view: { kind: "creating" }, prefill };
  if (global) return { view: { kind: "global" }, prefill };
  const delivered = order.stage === "delivered";
  if (order.billing)
    return {
      view: {
        kind: "waiting",
        rfc: order.billing.rfc,
        legalName: order.billing.legalName,
        delivered,
      },
      prefill,
    };
  // When it was delivered; an order marked delivered without that step in
  // its history (old or fixed by hand) counts from its payment.
  const at = delivered
    ? ((await deliveredAt(order.id)) ?? order.paidAt ?? order.createdAt)
    : null;
  if (at && !invoiceRequestOpen(at, new Date()))
    return {
      view: { kind: "closed", month: monthText(mtyMonth(at)) },
      prefill,
    };
  return {
    view: { kind: "ask", until: at ? monthText(mtyMonth(at)) : null },
    prefill,
  };
}
