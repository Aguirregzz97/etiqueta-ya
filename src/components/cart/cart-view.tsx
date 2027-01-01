"use client";

import { MinusIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PriceLines } from "@/components/pricing/price-lines";
import { KIND_EDIT_PATH, maxQuantityOf } from "@/lib/cart/kinds";
import { cartTotals } from "@/lib/cart/ops";
import { formatPrice } from "@/lib/catalog/products";
import {
  PICKUP,
  readDelivery,
  toDelivery,
  writeDelivery,
  type DeliveryDraft,
} from "@/lib/shipping/storage";
import {
  MAX_CHECKOUT_CENTAVOS,
  checkoutLimit,
  type LineProblemReason,
} from "@/lib/orders/build";
import type { PublicSettings } from "@/lib/settings/public";
import { ContactLinks } from "@/components/site/contact-links";
import { CartLineImage } from "./cart-line-image";
import { DeliveryPicker } from "./delivery-picker";
import { CardSafetyNote, PaymentStep } from "./payment-step";
import { useCart, type CartOpResult } from "./cart-provider";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

const PROBLEM_TEXT: Record<LineProblemReason, string> = {
  unavailable: "Este producto ya no está disponible. Quítalo para continuar.",
  "legacy-design": "Vuelve a subir este diseño para poder pagarlo.",
  "design-unavailable":
    "No pudimos usar este diseño. Quítalo y vuelve a subirlo.",
};

function PayButton({
  lines,
  unpricedCount,
  paying,
  checkoutEnabled,
  onPay,
}: {
  lines: number;
  unpricedCount: number;
  paying: boolean;
  checkoutEnabled: boolean;
  onPay: () => void;
}) {
  if (!checkoutEnabled) {
    return (
      <Button size="lg" className="w-full" disabled>
        Finalizar compra · Próximamente
      </Button>
    );
  }
  const pricedCount = lines - unpricedCount;
  const label =
    unpricedCount === 0
      ? "Ir a pagar"
      : `Pagar ${pricedCount} ${pricedCount === 1 ? "producto" : "productos"}`;
  return (
    <Button
      size="lg"
      className="w-full"
      disabled={pricedCount === 0 || paying}
      onClick={onPay}
    >
      {paying ? "Preparando el pago…" : label}
    </Button>
  );
}

/** Instead of "Pagar" when the order is more than Stripe can charge at once. */
function LargeOrderNotice({ singleLine }: { singleLine: boolean }) {
  return (
    <div
      className="bg-muted/40 space-y-2 rounded-xl border p-4 text-sm"
      data-testid="large-order"
    >
      <p className="font-medium text-pretty">
        Tu pedido es más grande de lo que podemos cobrar en línea (máximo{" "}
        {mxn.format(MAX_CHECKOUT_CENTAVOS / 100)}).
      </p>
      <p className="text-muted-foreground text-pretty">
        {singleLine
          ? "Contáctanos y lo cotizamos contigo."
          : "Contáctanos y lo cotizamos contigo, o divídelo en pedidos más pequeños."}
      </p>
      <ContactLinks />
    </div>
  );
}

export function CartView({
  mxnPerUsd,
  settings,
  checkoutEnabled,
}: {
  mxnPerUsd: number;
  settings: PublicSettings;
  checkoutEnabled: boolean;
}) {
  const { items, status, loadError, setQuantity, remove, checkout } = useCart();
  const [message, setMessage] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [problems, setProblems] = useState<Map<string, string>>(new Map());
  // The server has no localStorage. The picker only shows once the cart has
  // loaded (after hydration), so the two first renders still match.
  const [delivery, setDeliveryState] = useState<DeliveryDraft>(() =>
    typeof window === "undefined" ? PICKUP : readDelivery(),
  );
  const setDelivery = (next: DeliveryDraft) => {
    setDeliveryState(next);
    writeDelivery(next);
  };
  // Set once "Pagar" created the order: the page shows Stripe's form.
  const [payment, setPayment] = useState<{
    clientSecret: string;
    orderId: string;
  } | null>(null);
  const shipping = delivery.method === "shipping";

  const pay = async () => {
    setPaying(true);
    setMessage(null);
    setProblems(new Map());
    const result = await checkout(toDelivery(delivery));
    setPaying(false);
    if (result.ok) {
      setPayment({
        clientSecret: result.clientSecret,
        orderId: result.orderId,
      });
      window.scrollTo({ top: 0 });
      return;
    }
    setMessage(result.message);
    setProblems(
      new Map(
        (result.problems ?? []).map((p) => [p.lineId, PROBLEM_TEXT[p.reason]]),
      ),
    );
  };

  const run = async (op: Promise<CartOpResult>) => {
    const result = await op;
    setMessage(result.ok ? null : result.message);
  };

  if (status === "loading") {
    return <p className="text-muted-foreground">Cargando tu carrito…</p>;
  }

  const notice = message ?? loadError;
  const noticeLine = (
    <p role="status" className="text-destructive text-sm empty:hidden">
      {notice}
    </p>
  );

  if (items.length === 0) {
    return (
      <div className="space-y-4">
        {noticeLine}
        <div className="bg-card space-y-4 rounded-2xl border p-8 text-center">
          <p className="text-lg font-medium">Tu carrito está vacío.</p>
          <Link href="/" className={buttonVariants()}>
            Ver productos
          </Link>
        </div>
      </div>
    );
  }

  const { lines, subtotal, breakdown, unpricedCount, unavailableCount } =
    cartTotals(items, { mxnPerUsd, settings });
  // Removed products don't count as lines to pay or to price.
  const forSale = lines.length - unavailableCount;
  // Shipping is priced in the payment form, once there's an address.
  const parts = breakdown;
  const total = subtotal;
  const limit = checkoutLimit(
    lines.map((l) => ({ unitPrice: l.unitPrice, quantity: l.item.quantity })),
  );
  const allUnpriced = forSale > 0 && unpricedCount === forSale;

  const totals = (
    <>
      {breakdown.total > 0 ? (
        <PriceLines
          className="border-b pb-3"
          parts={parts}
          itemsLabel="Productos"
        />
      ) : null}
      {shipping && breakdown.total > 0 ? (
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <p className="text-muted-foreground">Envío</p>
          <p
            className="text-muted-foreground text-right"
            data-testid="cart-shipping"
          >
            Se calcula con tu dirección al pagar
          </p>
        </div>
      ) : null}
      <div className="flex items-baseline justify-between">
        <p className="text-muted-foreground">
          {shipping && breakdown.total > 0 ? "Total sin envío" : "Total"}
        </p>
        <p
          data-testid="cart-subtotal"
          className="text-xl font-semibold tabular-nums"
        >
          {allUnpriced ? "Precio por confirmar" : mxn.format(total)}
        </p>
      </div>
      <p className="text-muted-foreground text-xs">
        {breakdown.fixed > 0 ? jobChargeNote(settings) : "IVA incluido."}
        {unpricedCount > 0
          ? ` No incluye ${unpricedCount} ${unpricedCount === 1 ? "producto" : "productos"} con precio por confirmar.`
          : ""}
      </p>
    </>
  );

  if (payment) {
    const count = forSale - unpricedCount;
    return (
      <PaymentStep
        clientSecret={payment.clientSecret}
        orderId={payment.orderId}
        shipping={shipping}
        parts={breakdown}
        headline={`${count} ${count === 1 ? "producto" : "productos"} · ${shipping ? "Envío a domicilio" : "Recoger en Monterrey"}`}
        note={breakdown.fixed > 0 ? jobChargeNote(settings) : "IVA incluido."}
        onBack={() => setPayment(null)}
      />
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_18rem]">
      <div className="space-y-4">
        {noticeLine}
        <ul className="divide-y rounded-2xl border">
          {lines.map(({ item, description, unitPrice, lineTotal }) => (
            <li
              key={item.id}
              data-testid="cart-line"
              className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto]"
            >
              <CartLineImage
                image={description.image}
                laserLayouts={settings.laser.formats}
                className="size-16 sm:row-span-2 sm:size-20"
              />
              <div className="space-y-1">
                {description.href ? (
                  <Link
                    href={description.href}
                    className="font-medium hover:underline"
                  >
                    {description.title}
                  </Link>
                ) : (
                  <p className="font-medium">{description.title}</p>
                )}
                <ul className="text-muted-foreground text-sm">
                  {description.details.map((detail, index) => (
                    <li key={index} className="break-words">
                      {detail}
                    </li>
                  ))}
                </ul>
                {description.unavailable && !problems.has(item.id) ? (
                  <p className="text-destructive text-sm">
                    {description.unavailableReason ?? PROBLEM_TEXT.unavailable}
                  </p>
                ) : null}
                {problems.has(item.id) ? (
                  <p className="text-destructive text-sm">
                    {problems.get(item.id)}
                  </p>
                ) : null}
              </div>
              {/* Phones: controls and price share a row under the details.
                  Wider screens: controls under the details, price on the right. */}
              <div className="col-span-2 flex items-center justify-between gap-4 sm:contents">
                <div className="flex flex-wrap items-center gap-1 sm:col-start-2 sm:row-start-2">
                  {/* Custom label jobs are one per line: "Editar" changes the
                      count. A line saved above 1 before that can still go down. */}
                  {description.unavailable ||
                  (maxQuantityOf(item.kind) === 1 &&
                    item.quantity <= 1) ? null : (
                    <>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label="Restar uno"
                        disabled={item.quantity <= 1}
                        onClick={() =>
                          void run(setQuantity(item.id, item.quantity - 1))
                        }
                      >
                        <MinusIcon />
                      </Button>
                      <span
                        data-testid="line-quantity"
                        className="w-10 text-center tabular-nums"
                      >
                        {item.quantity}
                      </span>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label="Sumar uno"
                        disabled={item.quantity >= maxQuantityOf(item.kind)}
                        onClick={() =>
                          void run(setQuantity(item.id, item.quantity + 1))
                        }
                      >
                        <PlusIcon />
                      </Button>
                    </>
                  )}
                  {description.editable &&
                  !description.unavailable &&
                  KIND_EDIT_PATH[item.kind] ? (
                    <Link
                      href={`${KIND_EDIT_PATH[item.kind]}?editar=${item.id}`}
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "sm" }),
                        "text-muted-foreground",
                        maxQuantityOf(item.kind) > 1 && "ml-2",
                      )}
                    >
                      <PencilIcon aria-hidden />
                      Editar
                    </Link>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    className={cn(
                      "text-muted-foreground",
                      description.unavailable ? "-ml-2" : "ml-2",
                    )}
                    onClick={() => void run(remove(item.id))}
                  >
                    <Trash2Icon />
                    Quitar
                  </Button>
                </div>
                <div className="text-right sm:col-start-3 sm:row-span-2 sm:row-start-1">
                  <p className="font-medium tabular-nums">
                    {description.unavailable
                      ? "No disponible"
                      : lineTotal === null
                        ? "Precio por confirmar"
                        : mxn.format(lineTotal)}
                  </p>
                  {unitPrice !== null && item.quantity > 1 ? (
                    <p className="text-muted-foreground text-xs tabular-nums">
                      {mxn.format(unitPrice)} c/u
                    </p>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <aside className="bg-card h-fit space-y-4 rounded-2xl border p-5">
        {breakdown.total > 0 ? (
          <DeliveryPicker value={delivery} onChange={setDelivery} />
        ) : null}
        {totals}
        {checkoutEnabled && limit !== "ok" ? (
          <LargeOrderNotice singleLine={limit === "line"} />
        ) : (
          <PayButton
            lines={forSale}
            unpricedCount={unpricedCount}
            paying={paying}
            checkoutEnabled={checkoutEnabled}
            onPay={() => void pay()}
          />
        )}
        {checkoutEnabled ? <CardSafetyNote /> : null}
        {checkoutEnabled && unpricedCount > 0 && unpricedCount < forSale ? (
          <p className="text-muted-foreground text-xs">
            Los productos con precio por confirmar se quedan en tu carrito.
          </p>
        ) : null}
      </aside>
    </div>
  );
}

/**
 * Under the cart total: which custom labels carry the job charge (those
 * below the waiver, when it's on).
 */
function jobChargeNote(settings: PublicSettings): string {
  const d = settings.digital.waiveFixedFromMxn;
  const l = settings.laser.waiveFixedFromMxn;
  if (d === 0 && l === 0) {
    return "Cada etiqueta personalizada incluye un cargo por trabajo.";
  }
  return d === l
    ? `Las etiquetas personalizadas de menos de ${formatPrice(d)} (antes de IVA) incluyen un cargo por trabajo.`
    : "Las etiquetas personalizadas más pequeñas incluyen un cargo por trabajo.";
}
