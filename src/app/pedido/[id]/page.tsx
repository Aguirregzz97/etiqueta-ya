import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { RefreshWhilePending } from "@/components/orders/refresh-while-pending";
import { StageStepper } from "@/components/orders/stage-stepper";
import { SyncCartAfterPayment } from "@/components/orders/sync-cart-after-payment";
import { getRequester } from "@/lib/design-files/server";
import { formatCentavos } from "@/lib/orders/email";
import { findOrderForRequester, getPaidLines } from "@/lib/orders/server";
import type { Stage } from "@/lib/orders/stages";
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
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const order = await findOrderForRequester(id, await getRequester()).catch(
    (error) => {
      console.error("orders: could not load the order page:", error);
      return null;
    },
  );
  if (!order) notFound();

  const placed = order.status === "paid" || order.status === "awaiting_payment";
  // Best effort: the page still shows the order if the cart can't be synced.
  const paidLines = placed
    ? await getPaidLines(order.id).catch((error) => {
        console.error("orders: could not load the paid lines:", error);
        return [];
      })
    : [];
  return (
    <main className="mx-auto w-full max-w-2xl space-y-8 px-4 py-12 lg:px-8">
      {placed ? <SyncCartAfterPayment lines={paidLines} /> : null}
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          {order.status === "canceled" || order.stage === "refunded"
            ? `Pedido ${orderLabel(order.number)}`
            : `¡Gracias! Pedido ${orderLabel(order.number)}`}
        </h1>
        <p role="status" data-testid="order-status">
          {order.status === "paid"
            ? STAGE_TEXT[order.stage]
            : STATUS_TEXT[order.status]}
        </p>
        {order.status === "paid" && order.stage !== "refunded" ? (
          <StageStepper stage={order.stage} />
        ) : null}
        <RefreshWhilePending pending={order.status === "pending"} />
      </div>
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
