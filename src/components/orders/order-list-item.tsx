import { ChevronRightIcon, RotateCcwIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { formatCentavos } from "@/lib/orders/email";
import type { CustomerOrderRow } from "@/lib/orders/server";
import { MAIN_STAGES, stageLabel, type Stage } from "@/lib/orders/stages";
import { orderLabel } from "@/lib/orders/types";
import { cn } from "@/lib/utils";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeZone: "America/Monterrey",
});

/** One order in "Mis pedidos": number, date, total, what's in it and its stage. */
export function OrderListItem({ order }: { order: CustomerOrderRow }) {
  const paid = order.status === "paid";
  const refunded = paid && order.stage === "refunded";
  const delivered = paid && order.stage === "delivered";
  const reached = paid
    ? (MAIN_STAGES as readonly Stage[]).indexOf(order.stage)
    : -1;
  const label = paid
    ? stageLabel(order.stage, order.fulfillment)
    : "Pago en proceso";
  const more = order.lineCount - 1;
  const detail = `/pedido/${order.id}`;
  const again = order.againHref;
  return (
    <div className="bg-card hover:border-foreground/20 rounded-2xl border transition-colors">
      <Link href={detail} className="group flex items-center gap-4 p-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="font-semibold">
              {orderLabel(order.number)}
              <span className="text-muted-foreground font-normal">
                {" · "}
                <time dateTime={order.placedAt.toISOString()}>
                  {dateFormat.format(order.placedAt)}
                </time>
              </span>
            </p>
            <p className="font-semibold tabular-nums">
              {formatCentavos(order.totalCentavos)}
            </p>
          </div>
          {order.firstTitle ? (
            <p className="text-muted-foreground truncate text-sm">
              {order.firstTitle}
              {more > 0 ? ` +${more} más` : ""}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 text-sm font-medium",
                refunded && "text-destructive",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "size-2 rounded-full",
                  refunded
                    ? "bg-destructive"
                    : delivered
                      ? "bg-emerald-500"
                      : paid
                        ? "bg-brand"
                        : "bg-muted-foreground",
                )}
              />
              {label}
            </span>
            {reached >= 0 ? (
              <span aria-hidden className="flex gap-1">
                {MAIN_STAGES.map((s, i) => (
                  <span
                    key={s}
                    className={cn(
                      "h-1.5 w-5 rounded-full",
                      i <= reached
                        ? delivered
                          ? "bg-emerald-500"
                          : "bg-brand"
                        : "bg-border",
                    )}
                  />
                ))}
              </span>
            ) : null}
          </div>
        </div>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground group-hover:text-foreground size-5 shrink-0"
        />
      </Link>
      {again ? (
        <div className="flex items-center justify-between gap-3 border-t px-4 py-2.5">
          <p className="text-muted-foreground text-xs">
            {order.lineCount > 1
              ? "Elige qué producto pedir de nuevo."
              : "Ajusta cantidad o material y agrégalo al carrito."}
          </p>
          <Link
            href={again}
            aria-label={`Pedir de nuevo ${orderLabel(order.number)}`}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "shrink-0",
            )}
          >
            <RotateCcwIcon data-icon="inline-start" />
            Pedir de nuevo
          </Link>
        </div>
      ) : null}
    </div>
  );
}
