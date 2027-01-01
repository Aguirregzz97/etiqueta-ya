import type { Metadata } from "next";
import { CartView } from "@/components/cart/cart-view";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { getPublicSettings } from "@/lib/settings/server";

export const metadata: Metadata = {
  title: "Carrito",
  robots: { index: false, follow: false },
};

// Per request, like the configurator: label prices follow the current rate.
export const dynamic = "force-dynamic";

export default async function CartPage() {
  const [fx, { settings }] = await Promise.all([
    getUsdMxnRate(),
    getPublicSettings(),
  ]);
  return (
    <main className="mx-auto w-full max-w-4xl space-y-8 px-4 py-12 lg:px-8">
      <h1 className="text-3xl font-semibold tracking-tight">Carrito</h1>
      <CartView
        mxnPerUsd={fx.mxnPerUsd}
        settings={settings}
        checkoutEnabled={Boolean(
          process.env.STRIPE_SECRET_KEY &&
          process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
        )}
      />
    </main>
  );
}
