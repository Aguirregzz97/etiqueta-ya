import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { RefreshWhilePending } from "@/components/orders/refresh-while-pending";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { SyncCartAfterPayment } from "@/components/orders/sync-cart-after-payment";
import { getRequester } from "@/lib/design-files/server";
import { formatCentavos } from "@/lib/orders/email";
import { listEvents } from "@/lib/orders/events";
import {
  findOrderForLink,
  findOrderForRequester,
  getPaidLines,
} from "@/lib/orders/server";
import { STAGE_LABEL, type Stage } from "@/lib/orders/stages";
import { buildTimeline } from "@/lib/orders/timeline";
import { cn } from "@/lib/utils";
import { orderLabel, type OrderStatus } from "@/lib/orders/types";

export const metadata: Metadata = {
  title: "Tu pedido · EtiquetaYa",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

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
  ready: "Tu pedido está listo. Te contactaremos para coordinar la entrega.",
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
    if (own) return { order: own, owner: true };
    const linked = await findOrderForLink(id, t);
    return linked ? { order: linked, owner: false } : null;
  };
  const found = await load().catch((error) => {
    console.error("orders: could not load the order page:", error);
    return null;
  });
  if (!found) notFound();
  const { order, owner } = found;

  // Only the browser that placed the order syncs its cart.
  const placed =
    owner && (order.status === "paid" || order.status === "awaiting_payment");
  // Best effort: the page still shows the order if the cart can't be synced.
  const paidLines = placed
    ? await getPaidLines(order.id).catch((error) => {
        console.error("orders: could not load the paid lines:", error);
        return [];
      })
    : [];
  const paid = order.status === "paid";
  // Best effort: without the history the timeline just has no dates.
  const steps = paid
    ? buildTimeline(
        order.stage,
        await listEvents(order.id).catch((error) => {
          console.error("orders: could not load the order history:", error);
          return [];
        }),
      )
    : [];
  const refunded = order.stage === "refunded";
  return (
    <main className="mx-auto w-full max-w-2xl space-y-8 px-4 py-12 lg:px-8">
      {placed ? <SyncCartAfterPayment lines={paidLines} /> : null}
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          {order.status === "canceled" || order.stage === "refunded"
            ? `Pedido ${orderLabel(order.number)}`
            : `¡Gracias! Pedido ${orderLabel(order.number)}`}
        </h1>
        {paid ? null : (
          <p role="status" data-testid="order-status">
            {STATUS_TEXT[order.status]}
          </p>
        )}
        <RefreshWhilePending pending={order.status === "pending"} />
      </div>
      {paid ? (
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
              {STAGE_LABEL[order.stage]}
            </p>
            <p
              role="status"
              data-testid="order-status"
              className="text-muted-foreground"
            >
              {STAGE_TEXT[order.stage]}
            </p>
          </div>
          <div className="border-t pt-5">
            <OrderTimeline steps={steps} />
          </div>
        </section>
      ) : null}
      <ul className="divide-y rounded-2xl border">
        {order.lines.map((line) => (
          <li key={line.position} className="flex justify-between gap-4 p-4">
            <div>
              <p className="font-medium">{line.title}</p>
              <p className="text-muted-foreground text-sm">
                {line.details.join(" · ")}
              </p>
              <p className="text-muted-foreground text-sm">
                Cantidad: {line.quantity}
              </p>
            </div>
            <p className="tabular-nums">
              {formatCentavos(line.unitCentavos * line.quantity)}
            </p>
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between">
        <p className="text-muted-foreground">Total (IVA incluido)</p>
        <p className="text-xl font-semibold tabular-nums">
          {formatCentavos(order.totalCentavos)}
        </p>
      </div>
      {order.status === "canceled" ? (
        <Link href="/carrito" className={buttonVariants()}>
          Volver al carrito
        </Link>
      ) : (
        <p className="text-muted-foreground text-sm">
          Entrega en Monterrey. Si necesitas envío, escríbenos.
        </p>
      )}
    </main>
  );
}
