"use client";

import { MinusIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { cartTotals } from "@/lib/cart/ops";
import { MAX_QUANTITY } from "@/lib/cart/types";
import { CartLineImage } from "./cart-line-image";
import { useCart, type CartOpResult } from "./cart-provider";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

export function CartView({ mxnPerUsd }: { mxnPerUsd: number }) {
  const { items, status, loadError, setQuantity, remove } = useCart();
  const [message, setMessage] = useState<string | null>(null);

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

  const { lines, subtotal, unpricedCount } = cartTotals(items, { mxnPerUsd });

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
              </div>
              {/* Phones: controls and price share a row under the details.
                  Wider screens: controls under the details, price on the right. */}
              <div className="col-span-2 flex items-center justify-between gap-4 sm:contents">
                <div className="flex flex-wrap items-center gap-1 sm:col-start-2 sm:row-start-2">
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
                    disabled={item.quantity >= MAX_QUANTITY}
                    onClick={() =>
                      void run(setQuantity(item.id, item.quantity + 1))
                    }
                  >
                    <PlusIcon />
                  </Button>
                  {description.editable ? (
                    <Link
                      href={`/etiquetas-digitales?editar=${item.id}`}
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "sm" }),
                        "text-muted-foreground ml-2",
                      )}
                    >
                      <PencilIcon aria-hidden />
                      Editar
                    </Link>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground ml-2"
                    onClick={() => void run(remove(item.id))}
                  >
                    <Trash2Icon />
                    Quitar
                  </Button>
                </div>
                <div className="text-right sm:col-start-3 sm:row-span-2 sm:row-start-1">
                  <p className="font-medium tabular-nums">
                    {lineTotal === null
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
        <div className="flex items-baseline justify-between">
          <p className="text-muted-foreground">Subtotal</p>
          <p
            data-testid="cart-subtotal"
            className="text-xl font-semibold tabular-nums"
          >
            {unpricedCount === lines.length
              ? "Precio por confirmar"
              : mxn.format(subtotal)}
          </p>
        </div>
        <p className="text-muted-foreground text-xs">
          IVA incluido.
          {unpricedCount > 0
            ? ` No incluye ${unpricedCount} ${unpricedCount === 1 ? "producto" : "productos"} con precio por confirmar.`
            : ""}
        </p>
        <Button size="lg" className="w-full" disabled>
          Finalizar compra · Próximamente
        </Button>
      </aside>
    </div>
  );
}
