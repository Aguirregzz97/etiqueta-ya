import type { Metadata } from "next";
import { CartView } from "@/components/cart/cart-view";
import { getUsdMxnRate } from "@/lib/fx/banxico";

export const metadata: Metadata = {
  title: "Carrito · EtiquetaYa",
  robots: { index: false },
};

// Per request, like the configurator: label prices follow the current rate.
export const dynamic = "force-dynamic";

export default async function CartPage() {
  const fx = await getUsdMxnRate();
  return (
    <main className="mx-auto w-full max-w-4xl space-y-8 px-4 py-12 lg:px-8">
      <h1 className="text-3xl font-semibold tracking-tight">Carrito</h1>
      <CartView
        mxnPerUsd={fx.mxnPerUsd}
        checkoutEnabled={Boolean(process.env.STRIPE_SECRET_KEY)}
      />
    </main>
  );
}
