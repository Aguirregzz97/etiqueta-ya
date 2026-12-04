import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { ShopCard } from "@/components/catalog/shop-card";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { getSettings } from "@/lib/settings/server";
import { PRODUCTS } from "@/lib/catalog/products";

export const metadata: Metadata = {
  title: "Tienda · EtiquetaYa",
  description:
    "Hojas de etiquetas, impresoras térmicas, rollos, ribbons y el software DinLabel para imprimir etiquetas en tu negocio.",
};

export const dynamic = "force-dynamic";

export default async function TiendaPage() {
  const [fx, { settings }] = await Promise.all([
    getUsdMxnRate(),
    getSettings(),
  ]);
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-10 px-4 py-12 lg:px-8 lg:py-16">
      <header className="max-w-2xl space-y-3">
        <p className="rise-in text-brand-ink text-sm font-semibold tracking-wide uppercase">
          Para imprimir tú mismo
        </p>
        <h1
          className="rise-in text-4xl font-semibold tracking-tight sm:text-5xl"
          style={{ "--i": 1 } as CSSProperties}
        >
          Tienda
        </h1>
        <p
          className="rise-in text-muted-foreground text-lg text-pretty"
          style={{ "--i": 2 } as CSSProperties}
        >
          Todo para imprimir etiquetas en tu negocio.
        </p>
      </header>
      <h2 className="sr-only">Productos</h2>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {PRODUCTS.map((product) => (
          <li key={product.slug}>
            <ShopCard
              product={product}
              mxnPerUsd={fx.mxnPerUsd}
              tienda={settings.tienda}
              laserLayouts={settings.laser.formats}
            />
          </li>
        ))}
      </ul>
    </main>
  );
}
