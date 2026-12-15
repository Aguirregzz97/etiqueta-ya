import { ChevronRightIcon, RotateCcwIcon } from "lucide-react";
import Link from "next/link";
import { CartLineImage } from "@/components/cart/cart-line-image";
import { buttonVariants } from "@/components/ui/button";
import { formatCentavos } from "@/lib/orders/email";
import type { CustomerOrderRow } from "@/lib/orders/server";
import { MAIN_STAGES, stageLabel, type Stage } from "@/lib/orders/stages";
import { orderLabel } from "@/lib/orders/types";
import type { LaserSettings } from "@/lib/settings/schema";
import { cn } from "@/lib/utils";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeZone: "America/Monterrey",
});

/**
 * One order in "Mis pedidos", as a compact row: its first product's
 * picture, number and date, what's in it, its stage, total, and "Pedir de
 * nuevo". The row opens the order.
 */
export function OrderListItem({
  order,
  laserLayouts,
}: {
  order: CustomerOrderRow;
  laserLayouts?: LaserSettings["formats"];
}) {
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
  const again = order.againHref;
  const number = orderLabel(order.number);

  return (
    <div className="hover:bg-muted/40 flex items-center gap-2 pr-2 transition-colors sm:gap-3 sm:pr-3">
      <Link
        href={`/pedido/${order.id}`}
        className="group focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-3 rounded-xl py-3 pl-3 outline-none focus-visible:ring-2 focus-visible:ring-inset sm:gap-4 sm:pl-4"
      >
        {order.image ? (
          <CartLineImage
            image={order.image}
            laserLayouts={laserLayouts}
            className="size-12 rounded-md p-1"
          />
        ) : (
          <div
            aria-hidden
            className="bg-muted/30 size-12 shrink-0 rounded-md border"
          />
        )}
        <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,1fr)_10rem_6rem] sm:items-center sm:gap-4">
          <div className="min-w-0">
            <p className="flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate">
                <span className="font-semibold">{number}</span>
                <span className="text-muted-foreground">
                  {" · "}
                  <time dateTime={order.placedAt.toISOString()}>
                    {dateFormat.format(order.placedAt)}
                  </time>
                </span>
              </span>
              <span className="font-semibold tabular-nums sm:hidden">
                {formatCentavos(order.totalCentavos)}
              </span>
            </p>
            {order.firstTitle ? (
              <p className="text-muted-foreground truncate text-sm">
                {order.firstTitle}
                {more > 0 ? ` +${more} más` : ""}
              </p>
            ) : null}
          </div>
          <div className="mt-1 flex items-center gap-2 sm:mt-0 sm:flex-col sm:items-start sm:gap-1">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 text-sm font-medium",
                refunded && "text-destructive",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "size-2 shrink-0 rounded-full",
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
                      "h-1 w-4 rounded-full",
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
          <p className="hidden text-right font-semibold tabular-nums sm:block">
            {formatCentavos(order.totalCentavos)}
          </p>
        </div>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground group-hover:text-foreground hidden size-4 shrink-0 sm:block"
        />
      </Link>
      {/* A fixed slot, so totals line up whether or not a row has it. */}
      <div className="flex w-11 shrink-0 justify-center sm:w-9">
        {again ? (
          <Link
            href={again}
            aria-label={`Pedir de nuevo ${number}`}
            title="Pedir de nuevo"
            className={cn(
              buttonVariants({ variant: "outline", size: "icon" }),
              "max-sm:size-11",
            )}
          >
            <RotateCcwIcon />
          </Link>
        ) : null}
      </div>
    </div>
  );
}
