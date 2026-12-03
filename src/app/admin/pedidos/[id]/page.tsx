import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderActions } from "@/components/admin/order-actions";
import { ResendButton } from "@/components/admin/resend-button";
import { StageStepper } from "@/components/orders/stage-stepper";
import { requireStaff } from "@/lib/admin/staff";
import { getAdminOrder } from "@/lib/orders/admin";
import { formatCentavos } from "@/lib/orders/email";
import { whatsAppLink } from "@/lib/orders/format";
import {
  STAGE_LABEL,
  canRefund,
  nextStage,
  sendsEmail,
  type EventKind,
} from "@/lib/orders/stages";
import { orderLabel } from "@/lib/orders/types";
import { stripeTestMode } from "@/lib/stripe/server";

const KIND_LABEL: Record<EventKind, string> = {
  paid: "Pago",
  advance: "Avance",
  undo: "Deshacer",
  refund: "Reembolso",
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
  const found = await getAdminOrder(id);
  if (!found) notFound();
  const { order, events } = found;
  const next = nextStage(order.stage);
  const lastRefund = [...events].reverse().find((e) => e.kind === "refund");
  const canUndo =
    order.stage === "refunded"
      ? Boolean(lastRefund?.fromStage)
      : order.stage !== "new";
  const wa = whatsAppLink(order.phone);
  const stripeUrl = order.stripePaymentIntentId
    ? `https://dashboard.stripe.com/${stripeTestMode() ? "test/" : ""}payments/${encodeURIComponent(order.stripePaymentIntentId)}`
    : null;

  return (
    <>
      <Link
        href={`/admin/pedidos?etapa=${order.stage}`}
        className="text-muted-foreground text-sm"
      >
        ← Pedidos
      </Link>
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          {orderLabel(order.number)}
        </h1>
        <StageStepper stage={order.stage} />
        <OrderActions
          orderId={order.id}
          stage={order.stage}
          next={next}
          canUndo={canUndo}
          canRefund={canRefund(order.stage)}
        />
      </header>

      <section className="space-y-1 rounded-2xl border p-4">
        <h2 className="font-semibold">Cliente</h2>
        <p>{order.name ?? "Sin nombre"}</p>
        {order.email ? (
          <p>
            <a href={`mailto:${order.email}`} className="underline">
              {order.email}
            </a>
          </p>
        ) : null}
        {order.phone ? (
          <p>
            {order.phone}
            {wa ? (
              <>
                {" · "}
                <a
                  href={wa}
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  WhatsApp
                </a>
              </>
            ) : null}
          </p>
        ) : null}
        <p className="text-muted-foreground text-sm">Recoger en tienda</p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Productos</h2>
        <ul className="divide-y rounded-2xl border">
          {order.lines.map((line) => (
            <li
              key={line.position}
              className="flex flex-wrap justify-between gap-4 p-4"
            >
              <div className="flex gap-3">
                {line.designFileId ? (
                  // eslint-disable-next-line @next/next/no-img-element -- private, auth-checked route
                  <img
                    src={`/api/design-files/${line.designFileId}/thumbnail`}
                    alt=""
                    loading="lazy"
                    className="size-16 rounded-lg border object-contain"
                  />
                ) : null}
                <div>
                  <p className="font-medium">{line.title}</p>
                  <p className="text-muted-foreground text-sm">
                    {line.details.join(" · ")}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    Cantidad: {line.quantity} ·{" "}
                    {formatCentavos(line.unitCentavos)} c/u
                  </p>
                  {line.designFileId ? (
                    <a
                      href={`/api/design-files/${line.designFileId}`}
                      className="text-sm underline"
                    >
                      Descargar diseño
                    </a>
                  ) : null}
                </div>
              </div>
              <p className="font-medium tabular-nums">
                {formatCentavos(line.unitCentavos * line.quantity)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-1 rounded-2xl border p-4">
        <h2 className="font-semibold">Pago</h2>
        <p className="text-xl font-semibold tabular-nums">
          {formatCentavos(order.totalCentavos)}
        </p>
        {order.paidAt ? (
          <p className="text-muted-foreground text-sm">
            Pagado el {dateFormat.format(order.paidAt)}
          </p>
        ) : null}
        {stripeUrl ? (
          <a
            href={stripeUrl}
            target="_blank"
            rel="noreferrer"
            className="text-sm underline"
          >
            Ver en Stripe
          </a>
        ) : null}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Historial</h2>
        <ul className="divide-y rounded-2xl border text-sm">
          <li className="flex flex-wrap items-center justify-between gap-2 p-3">
            <span>Correo a la tienda</span>
            {order.notifiedAt ? (
              <span className="text-muted-foreground">Enviado</span>
            ) : (
              <span className="flex items-center gap-2">
                <span className="text-destructive">No enviado</span>
                <ResendButton
                  target={{ orderId: order.id }}
                  label="Reenviar correo a la tienda"
                />
              </span>
            )}
          </li>
          {events.map((event, index) => (
            <li
              key={event.id}
              className="flex flex-wrap items-center justify-between gap-2 p-3"
            >
              <span>
                <span className="font-medium">{STAGE_LABEL[event.stage]}</span>
                {" · "}
                {KIND_LABEL[event.kind]} · {event.byName ?? "Sistema"} ·{" "}
                <time dateTime={event.createdAt.toISOString()}>
                  {dateFormat.format(event.createdAt)}
                </time>
              </span>
              {!sendsEmail(event.kind) ? (
                <span className="text-muted-foreground">Sin correo</span>
              ) : event.emailSentAt ? (
                <span className="text-muted-foreground">Correo enviado</span>
              ) : (
                <span className="flex items-center gap-2">
                  <span
                    className="text-destructive"
                    title={event.emailError ?? undefined}
                  >
                    No enviado
                    {event.kind === "paid" || index === events.length - 1
                      ? event.emailError
                        ? ` · ${event.emailError}`
                        : ""
                      : " (superado)"}
                  </span>
                  {event.kind === "paid" || index === events.length - 1 ? (
                    <ResendButton
                      target={{ eventId: event.id }}
                      label={`Reenviar correo: ${STAGE_LABEL[event.stage]}`}
                    />
                  ) : null}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
