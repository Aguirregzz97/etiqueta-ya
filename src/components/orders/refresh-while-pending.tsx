"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

const MAX_REFRESHES = 20;

/**
 * Re-renders the page every 3 s (up to a minute) until the payment is
 * confirmed (each render also asks Stripe), then explains what that means and
 * how to reach the shop. "Revisar de nuevo" starts another round. Only when
 * Stripe says the payment went through does it tell the customer not to pay
 * again; otherwise they may simply not have paid.
 */
export function RefreshWhilePending({
  pending,
  orderLabel,
  paymentDone,
  contact,
}: {
  pending: boolean;
  orderLabel: string;
  /** Stripe reports the Checkout Session complete. */
  paymentDone: boolean;
  /** The shop's contact links (a server component). */
  contact: ReactNode;
}) {
  const router = useRouter();
  const [round, setRound] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (!pending) return;
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      if (tries > MAX_REFRESHES) {
        clearInterval(timer);
        setGaveUp(true);
      } else router.refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [pending, router, round]);
  if (!pending || !gaveUp) return null;
  return (
    <div
      className="bg-muted/40 mt-4 space-y-3 rounded-xl border p-4 text-sm"
      data-testid="payment-delayed"
    >
      {paymentDone ? (
        <>
          <p className="font-medium text-pretty">
            Recibimos tu pago y estamos terminando de confirmar tu pedido.
          </p>
          <p className="text-muted-foreground text-pretty">
            Tu pedido {orderLabel} está registrado.{" "}
            <strong className="text-foreground font-medium">
              No vuelvas a pagar:
            </strong>{" "}
            los productos siguen en tu carrito solo hasta que se confirme.
          </p>
        </>
      ) : (
        <>
          <p className="font-medium text-pretty">
            Aún no recibimos la confirmación de tu pago.
          </p>
          <p className="text-muted-foreground text-pretty">
            Si ya pagaste, tu pedido {orderLabel} se confirmará en cuanto nos
            llegue el aviso; escríbenos antes de volver a pagar. Si no
            terminaste el pago, puedes hacerlo desde tu carrito.
          </p>
        </>
      )}
      <p className="text-muted-foreground text-pretty">
        ¿Dudas? Escríbenos con tu número de pedido:
      </p>
      {contact}
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setGaveUp(false);
          setRound((r) => r + 1);
          router.refresh();
        }}
      >
        Revisar de nuevo
      </Button>
    </div>
  );
}
