import type { Metadata } from "next";
import Link from "next/link";
import { RotateCcwIcon } from "lucide-react";
import { CartLineImage } from "@/components/cart/cart-line-image";
import { buttonVariants } from "@/components/ui/button";
import { getSession } from "@/lib/auth/server";
import { KINDS } from "@/lib/cart/kinds";
import { ITEM_KINDS, type ItemKind } from "@/lib/cart/types";
import { labelKind, labelKindOfItem } from "@/lib/label-kinds";
import { lineImage } from "@/lib/orders/line-image";
import type { MyDesign } from "@/lib/orders/my-designs";
import { reorderHref } from "@/lib/orders/reorder";
import { listDesignsForUser } from "@/lib/orders/server";
import { orderLabel } from "@/lib/orders/types";
import { getSettings } from "@/lib/settings/server";
import type { Settings } from "@/lib/settings/schema";

export const metadata: Metadata = {
  title: "Mis diseños",
  robots: { index: false, follow: false },
};

const dayFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "America/Monterrey",
});

/** The line's options as the cart lists them, minus the file name. */
function detailsOf(d: MyDesign, settings: Settings | null): string[] {
  const { kind, config } = d.latest;
  if (!(ITEM_KINDS as readonly string[]).includes(kind)) return [];
  const kindModule = KINDS[kind as ItemKind];
  const parsed = kindModule.schema.safeParse(config);
  if (!parsed.success) return [];
  return kindModule
    .describe(parsed.data, settings ?? undefined)
    .details.filter((line) => !line.includes(d.fileName))
    .slice(0, 2);
}

/** /cuenta/disenos: the designs of the account's orders, to order again. */
export default async function MyDesignsPage() {
  const session = await getSession();
  // The layout already sent signed-out visitors home.
  if (!session) return null;
  const [designs, settings] = await Promise.all([
    listDesignsForUser(session.user.id).catch((error) => {
      console.error("orders: could not load the account's designs:", error);
      return null;
    }),
    getSettings()
      .then((r) => r.settings)
      .catch(() => null),
  ]);

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">
          Mis diseños
          {designs?.length ? (
            <span className="text-muted-foreground font-normal">
              {" "}
              · {designs.length}
            </span>
          ) : null}
        </h2>
        <p className="text-muted-foreground text-sm">
          Los diseños de tus pedidos. Pídelos de nuevo con las mismas opciones y
          cambia lo que quieras antes de agregarlos al carrito.
        </p>
      </div>
      {designs === null ? (
        <p className="text-muted-foreground">
          No pudimos cargar tus diseños. Intenta de nuevo en un momento.
        </p>
      ) : designs.length === 0 ? (
        <div className="bg-card space-y-3 rounded-2xl border p-6 text-center">
          <p className="text-muted-foreground">
            Aquí aparecerán los diseños de tus etiquetas personalizadas.
          </p>
          <Link
            href="/etiquetas-para-productos"
            className={buttonVariants({ variant: "outline" })}
          >
            Diseña tus etiquetas
          </Link>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2" data-testid="my-designs">
          {designs.map((d) => {
            const { latest } = d;
            const image = lineImage(latest.kind, latest.config, true);
            const kind = labelKindOfItem(latest.kind);
            const again = reorderHref(latest.orderId, latest);
            return (
              <li
                key={d.designFileId}
                className="bg-card flex flex-col gap-3 rounded-2xl border p-4"
                data-testid="my-design"
              >
                <div className="flex gap-4">
                  {image ? (
                    <CartLineImage
                      image={image}
                      laserLayouts={settings?.laser.formats}
                      className="size-20 shrink-0"
                    />
                  ) : null}
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate font-medium" title={d.fileName}>
                      {d.fileName}
                    </p>
                    {kind ? (
                      <p className="text-brand-ink text-xs font-medium">
                        {labelKind(kind).name}
                      </p>
                    ) : null}
                    <ul className="text-muted-foreground text-xs">
                      {detailsOf(d, settings).map((line) => (
                        <li key={line} className="break-words">
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                {/* The last order on two short lines, so the button always
                    fits beside it on the right. */}
                <div className="mt-auto flex items-center justify-between gap-3 border-t pt-3">
                  <p className="text-muted-foreground min-w-0 text-xs">
                    <span className="block">
                      <Link
                        href={`/pedido/${latest.orderId}`}
                        className="hover:text-foreground underline underline-offset-4"
                      >
                        {orderLabel(latest.orderNumber)}
                      </Link>{" "}
                      · {dayFormat.format(latest.placedAt)}
                    </span>
                    {d.orders > 1 ? (
                      <span className="block">Pedido {d.orders} veces</span>
                    ) : null}
                  </p>
                  {again ? (
                    <Link
                      href={again}
                      className={buttonVariants({
                        size: "sm",
                        className: "shrink-0",
                      })}
                      data-testid="my-design-again"
                    >
                      <RotateCcwIcon data-icon="inline-start" />
                      Pedir de nuevo
                    </Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
