"use client";

import {
  CheckoutForm,
  CheckoutFormProvider,
  useCheckoutForm,
} from "@stripe/react-stripe-js/checkout";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { ArrowLeftIcon, Loader2Icon, LockIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useRef, useState } from "react";
import { PriceLines } from "@/components/pricing/price-lines";
import { PickupPlace } from "@/components/site/pickup-place";
import { Button } from "@/components/ui/button";
import { quoteCheckoutShipping } from "@/lib/orders/shipping-actions";
import { partsWithShipping, type PriceParts } from "@/lib/pricing/parts";
import { cn } from "@/lib/utils";

let stripePromise: Promise<Stripe | null> | null = null;
function getStripeJs(): Promise<Stripe | null> | null {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  if (!key) return null;
  stripePromise ??= loadStripe(key, { locale: "es-419" });
  return stripePromise;
}

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

/** Said wherever the customer pays: we never see or keep card data. */
export function CardSafetyNote({ className }: { className?: string }) {
  return (
    <div
      className={className}
      data-testid="card-safety"
      role="note"
      aria-label="Pago seguro"
    >
      <p className="flex items-center gap-2 text-sm font-medium">
        <LockIcon aria-hidden className="size-4 shrink-0" />
        Pago seguro con Stripe
      </p>
      <p className="text-muted-foreground mt-1 text-xs text-pretty">
        Los datos de tu tarjeta van directo a Stripe, la plataforma de pagos.
        EtiquetaYa nunca los ve ni los guarda.
      </p>
    </div>
  );
}

interface PaymentStepProps {
  clientSecret: string;
  orderId: string;
  /** Shipping order: the form asks for an address and we quote it. */
  shipping: boolean;
  /** The products' price parts (no shipping), for the summary. */
  parts: PriceParts;
  /** First line of the summary ("1 producto · Envío a domicilio"). */
  headline: string;
  /** Under the total (IVA, job charge). */
  note: string;
  onBack: () => void;
}

/**
 * Paying, on the cart page: Stripe's form (contact, shipping address,
 * shipping choice, card) inside our page, beside a summary that follows the
 * shipping option chosen in the form. Shipping options are quoted by our
 * server for the address the customer enters.
 */
export function PaymentStep(props: PaymentStepProps) {
  const stripe = getStripeJs();
  const { resolvedTheme } = useTheme();
  // Stripe's pay button can't be told "not now": after a refused payment
  // its checkout stays busy, so it starts again on the same session.
  const [restarts, setRestarts] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  if (!stripe)
    return (
      <p className="text-destructive text-sm" role="alert">
        El pago en línea no está disponible por ahora.
      </p>
    );
  return (
    <CheckoutFormProvider
      key={restarts}
      stripe={stripe}
      options={{
        clientSecret: props.clientSecret,
        appearance: {
          theme: resolvedTheme === "dark" ? "night" : "stripe",
          // The theme's --primary as hex (Stripe takes no oklch): navy in
          // light mode, a medium blue that reads on Stripe's dark "night".
          variables: {
            colorPrimary: resolvedTheme === "dark" ? "#5073b5" : "#13316d",
            borderRadius: "10px",
          },
        },
      }}
    >
      <Payment
        {...props}
        notice={notice}
        onRefused={(message) => {
          setNotice(message);
          setRestarts((n) => n + 1);
        }}
      />
    </CheckoutFormProvider>
  );
}

type ShippingState =
  | { kind: "waiting" } // no complete address yet
  | { kind: "quoting" }
  | { kind: "ready" }
  | { kind: "error"; message: string };

function Payment({
  orderId,
  shipping,
  parts,
  headline,
  note,
  onBack,
  notice,
  onRefused,
}: PaymentStepProps & {
  /** Why the last payment attempt was refused (kept across a restart). */
  notice: string | null;
  onRefused: (message: string) => void;
}) {
  const state = useCheckoutForm();
  // The postal code last quoted, so each one is quoted once.
  const quoted = useRef<string | null>(null);
  // Shipping orders can only be paid once the current address is quoted:
  // there's no price without it.
  const [ship, setShip] = useState<ShippingState>({ kind: "waiting" });
  // The quote in flight (resolves true when it's in Stripe), so pressing
  // pay while it runs waits for it instead of refusing.
  const pending = useRef<Promise<boolean> | null>(null);
  const confirmError = ship.kind === "ready" ? null : notice;

  const checkout = state.type === "success" ? state.checkout : null;
  // The option selected in Stripe's form, once our quote is in.
  const option =
    shipping && ship.kind === "ready" && checkout?.shipping
      ? checkout.shipping.shippingOption
      : null;
  const shippingMxn =
    option && checkout
      ? option.minorUnitsAmount / checkout.minorUnitsAmountDivisor
      : null;

  return (
    <div
      className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]"
      data-testid="payment-step"
      data-order-id={orderId}
    >
      <div className="min-w-0 space-y-4">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeftIcon data-icon="inline-start" />
          Volver al carrito
        </Button>
        <CardSafetyNote className="bg-muted/40 rounded-xl border p-3" />
        {ship.kind === "error" || confirmError ? (
          <p className="text-destructive text-sm" role="alert">
            {ship.kind === "error" ? ship.message : confirmError}
          </p>
        ) : null}
        {state.type === "loading" ? (
          <p className="text-muted-foreground text-sm" role="status">
            Cargando el pago seguro…
          </p>
        ) : state.type === "error" ? (
          <p className="text-destructive text-sm" role="alert">
            No pudimos cargar el pago: {state.error.message}
          </p>
        ) : (
          <CheckoutForm
            onChange={async ({ value, status }) => {
              if (!shipping || !checkout) return;
              const address = value.shippingAddress?.address;
              if (!status.shippingAddress?.complete || !address) {
                quoted.current = null;
                setShip({ kind: "waiting" });
                return;
              }
              // The price depends only on the postal code: editing the street
              // (or Stripe tidying it) mustn't re-quote, which would reset
              // the option the customer picked.
              const key = `${address.country ?? ""}|${address.postal_code?.trim() ?? ""}`;
              if (key === quoted.current) return;
              quoted.current = key;
              setShip({ kind: "quoting" });
              const run = (async () => {
                const result = await checkout
                  .runServerUpdate(async () => {
                    const r = await quoteCheckoutShipping(orderId, address);
                    if (r.type === "error") throw new Error(r.message);
                    return r;
                  })
                  .catch((error: unknown) => ({
                    type: "error" as const,
                    error: {
                      message:
                        error instanceof Error
                          ? error.message
                          : "No pudimos calcular el envío.",
                    },
                  }));
                // A newer address took over while this one was quoted.
                if (quoted.current !== key) return false;
                if (result.type === "error") {
                  // Quote again when the address changes or is re-entered.
                  quoted.current = null;
                  setShip({ kind: "error", message: result.error.message });
                  return false;
                }
                setShip({ kind: "ready" });
                return true;
              })();
              pending.current = run;
              await run;
            }}
            onConfirm={async (event) => {
              if (!checkout) return;
              if (shipping && ship.kind !== "ready") {
                // Quoting: wait for it, then pay. Otherwise there's no
                // shipping price yet.
                const ready =
                  ship.kind === "quoting" && pending.current
                    ? await pending.current
                    : false;
                if (!ready) {
                  const message =
                    "No hay precio de envío para esa dirección, así que no se hizo ningún cargo. Revisa tu dirección y vuelve a escribir tus datos para pagar.";
                  if ("paymentFailed" in event) {
                    event.paymentFailed();
                    setShip((s) =>
                      s.kind === "error" ? s : { kind: "error", message },
                    );
                  } else onRefused(message);
                  return;
                }
              }
              try {
                await checkout.confirm({ formConfirmEvent: event });
              } catch (error) {
                // Stripe's form shows the customer-facing error itself.
                console.error("checkout: confirm failed:", error);
              }
            }}
          />
        )}
      </div>

      <aside
        className="bg-card h-fit space-y-4 rounded-2xl border p-5 lg:sticky lg:top-20"
        data-testid="payment-summary"
      >
        <p className="text-sm font-medium">{headline}</p>
        <PriceLines
          className="border-b pb-3"
          parts={partsWithShipping(parts, shippingMxn ?? 0)}
          itemsLabel="Productos"
        />
        {shipping ? (
          <ShippingRow ship={ship} option={option} />
        ) : (
          <div className="border-b pb-3" data-testid="pickup-place">
            <p className="text-muted-foreground text-sm">
              Recoges en nuestra sucursal:
            </p>
            <PickupPlace className="mt-1" />
          </div>
        )}
        <div className="flex items-baseline justify-between">
          <p className="text-muted-foreground">
            {shipping && shippingMxn === null ? "Total sin envío" : "Total"}
          </p>
          <p
            className="text-xl font-semibold tabular-nums"
            data-testid="payment-total"
          >
            {mxn.format(parts.total + (shippingMxn ?? 0))}
          </p>
        </div>
        <p className="text-muted-foreground text-xs">{note}</p>
      </aside>

      {/* Stripe's form has no indicator while options update: ours stays in
          view wherever the customer is in the form. */}
      {ship.kind === "quoting" ? (
        <div
          role="status"
          data-testid="shipping-quoting"
          className="bg-foreground text-background fixed inset-x-0 bottom-4 z-50 mx-auto flex w-fit items-center gap-2 rounded-full px-4 py-2 text-sm shadow-lg"
        >
          <Loader2Icon
            aria-hidden
            className="size-4 motion-safe:animate-spin"
          />
          Calculando envío para tu dirección…
        </div>
      ) : null}
    </div>
  );
}

function ShippingRow({
  ship,
  option,
}: {
  ship: ShippingState;
  option: {
    displayName: string | null;
    deliveryEstimate: { maximum: { value: number } | null } | null;
  } | null;
}) {
  const row = (text: React.ReactNode, className?: string) => (
    <div
      className={cn(
        "flex items-start justify-between gap-3 text-sm",
        className,
      )}
      data-testid="payment-shipping"
    >
      <p className="text-muted-foreground">Método de envío</p>
      <div className="text-right">{text}</div>
    </div>
  );
  if (ship.kind === "quoting")
    return row(
      <span className="text-muted-foreground inline-flex items-center gap-1.5">
        <Loader2Icon
          aria-hidden
          className="size-3.5 motion-safe:animate-spin"
        />
        Calculando…
      </span>,
    );
  if (ship.kind === "error") return row("No disponible", "text-destructive");
  if (option) {
    const days = option.deliveryEstimate?.maximum?.value;
    return row(
      <>
        <span className="block">{option.displayName}</span>
        {days ? (
          <span className="text-muted-foreground block text-xs">
            {days <= 1
              ? "Llega al día siguiente"
              : `Llega en unos ${days} días`}
          </span>
        ) : null}
      </>,
    );
  }
  return row(
    <span className="text-muted-foreground">Se calcula con tu dirección</span>,
  );
}
