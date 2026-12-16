import {
  ExternalLinkIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { InvoiceCard } from "@/components/admin/invoice-card";
import {
  ShipmentLabel,
  type ShipmentView,
} from "@/components/admin/shipment-label";
import type { adminInvoiceView } from "@/lib/invoicing/admin-view";
import { formatCentavos } from "@/lib/orders/email";
import { whatsAppLink } from "@/lib/orders/format";
import type { OrderRecord } from "@/lib/orders/types";
import { addressLines, postalCodeMismatch } from "@/lib/shipping/delivery";
import { orderShippingLines } from "@/lib/shipping/describe";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Monterrey",
});

const subTitle = "text-muted-foreground mb-1.5 text-xs font-medium";

/** Section 2: where it goes (address) beside how (quote, guía, pickup). */
export function OrderDelivery({
  order,
  label,
}: {
  order: OrderRecord;
  label: { views: ShipmentView[]; blocked: string | null } | null;
}) {
  if (order.fulfillment !== "shipping")
    return (
      <p className="text-sm">
        El cliente recoge en la tienda (Monterrey): avísale cuando esté listo.
      </p>
    );
  const mismatch = postalCodeMismatch(order);
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="space-y-2 text-sm">
        <h3 className={subTitle}>Dirección</h3>
        {order.shippingAddress ? (
          <div>
            {addressLines(order.shippingAddress).map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        ) : (
          <p className="text-destructive">
            Sin dirección: revisa el pago en Stripe.
          </p>
        )}
        {mismatch ? (
          <p role="alert" className="text-destructive">
            CP de la dirección ({mismatch.actual}) distinto al cotizado (
            {mismatch.quoted}). Revisa el costo de envío.
          </p>
        ) : null}
        {order.carrier || order.trackingNumber ? (
          <p className="text-muted-foreground">
            {[
              order.carrier && `Paquetería: ${order.carrier}`,
              order.trackingNumber && `Guía: ${order.trackingNumber}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        ) : null}
      </div>
      <div className="min-w-0 space-y-2 text-sm">
        <h3 className={subTitle}>Paquetería</h3>
        {order.shippingIssue ? (
          <p
            role="alert"
            className="text-destructive font-medium"
            data-testid="admin-shipping-issue"
          >
            {order.shippingIssue}
          </p>
        ) : null}
        {order.shippingQuote ? (
          <div
            className="text-muted-foreground space-y-0.5"
            data-testid="admin-shipping-quote"
          >
            {orderShippingLines(order.shippingQuote).map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        ) : null}
      </div>
      {label ? (
        // The full width: the guía's actions fit on one line.
        <div className="min-w-0 sm:col-span-2">
          <ShipmentLabel
            orderId={order.id}
            shipments={label.views}
            blocked={label.blocked}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Section 3: what was charged and where, beside the invoice. */
export function OrderPayment({
  order,
  stripeUrl,
  webhookMissing,
  invoicing,
}: {
  order: OrderRecord;
  stripeUrl: string | null;
  webhookMissing: boolean;
  invoicing: Awaited<ReturnType<typeof adminInvoiceView>>;
}) {
  return (
    <div className="space-y-4">
      {webhookMissing ? (
        <div
          role="alert"
          data-testid="webhook-missing"
          className="border-destructive/40 bg-destructive/5 space-y-1 rounded-xl border p-4 text-sm"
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
      <div className={invoicing ? "grid gap-5 sm:grid-cols-2" : undefined}>
        <div className="text-sm">
          <h3 className={subTitle}>Pago</h3>
          <p className="text-xl font-semibold tabular-nums">
            {formatCentavos(order.totalCentavos)}
          </p>
          <p className="text-muted-foreground">
            IVA incluido
            {order.shippingCentavos > 0
              ? ` · incluye envío ${formatCentavos(order.shippingCentavos)}`
              : ""}
          </p>
          {order.paidAt ? (
            <p className="text-muted-foreground mt-2">
              {dateFormat.format(order.paidAt)}
            </p>
          ) : null}
          {stripeUrl ? (
            <a
              href={stripeUrl}
              target="_blank"
              rel="noreferrer"
              className="text-brand-ink mt-2 inline-flex items-center gap-1 font-medium hover:underline"
            >
              Ver en Stripe
              <ExternalLinkIcon className="size-3.5" aria-hidden />
            </a>
          ) : null}
        </div>
        {invoicing ? (
          <div className="min-w-0 max-sm:border-t max-sm:pt-4">
            <InvoiceCard orderId={order.id} {...invoicing} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Section 4: who it is and how to reach them, in one row. */
export function OrderCustomer({ order }: { order: OrderRecord }) {
  const wa = whatsAppLink(order.phone);
  const items: ReactNode[] = [];
  if (order.email)
    items.push(
      <a
        key="email"
        href={`mailto:${order.email}`}
        className="hover:text-brand-ink inline-flex items-center gap-2 break-all"
      >
        <MailIcon
          className="text-muted-foreground size-4 shrink-0"
          aria-hidden
        />
        {order.email}
      </a>,
    );
  if (order.phone)
    items.push(
      <span key="phone" className="inline-flex items-center gap-2">
        <PhoneIcon
          className="text-muted-foreground size-4 shrink-0"
          aria-hidden
        />
        {order.phone}
      </span>,
    );
  if (wa)
    items.push(
      <a
        key="wa"
        href={wa}
        target="_blank"
        rel="noreferrer"
        className="bg-success-soft text-success hover:bg-success/20 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
      >
        <MessageCircleIcon className="size-3.5" aria-hidden />
        WhatsApp
      </a>,
    );
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <span className="font-medium break-words">
        {order.name ?? "Sin nombre"}
      </span>
      {items}
    </div>
  );
}
