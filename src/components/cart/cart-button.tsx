"use client";

import { ShoppingCartIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCart } from "./cart-provider";

export function CartButton() {
  const { count, status } = useCart();
  const shown = status === "ready" && count > 0;
  const label = shown
    ? `Carrito, ${count} ${count === 1 ? "producto" : "productos"}`
    : "Carrito";

  return (
    <Link
      href="/carrito"
      aria-label={label}
      className={cn(
        buttonVariants({ variant: "ghost", size: "icon" }),
        "relative",
      )}
    >
      <ShoppingCartIcon aria-hidden />
      {shown ? (
        <span
          data-testid="cart-count"
          className="bg-primary text-primary-foreground absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none font-semibold tabular-nums"
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
