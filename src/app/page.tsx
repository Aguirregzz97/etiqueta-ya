// src/app/page.tsx
import { ArrowRightIcon } from "lucide-react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { HeroArt } from "@/components/site/hero-art";
import { ProductArt } from "@/components/site/product-art";
import { RollDiagram } from "@/components/site/roll-diagram";
import { SheetDiagram } from "@/components/site/sheet-diagram";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  PRODUCTS,
  formatPrice,
  fromPrice,
  type Product,
} from "@/lib/catalog/products";
import { findLaserFormat } from "@/lib/laser/formats";

const stagger = (i: number) => ({ "--i": i }) as CSSProperties;

function CatalogArt({ product }: { product: Product }) {
  if (product.art === "sheet")
    return (
      <SheetDiagram format={findLaserFormat("10")!} className="max-w-28" />
    );
  if (product.art === "roll")
    return <RollDiagram widthIn={4} heightIn={2} className="max-w-48" />;
  return (
    <ProductArt
      kind={product.art === "software" ? "software" : "printer"}
      className="max-w-36"
    />
  );
}

const STEPS = [
  {
    title: "Sube tu diseño",
    text: "PDF, PNG, SVG o JPG. Lo ves al instante sobre tu etiqueta.",
  },
  {
    title: "Elige opciones",
    text: "Material, acabado, forma, tamaño y cantidad, con precio en vivo.",
  },
  {
    title: "Recibe tus etiquetas",
    text: "Las imprimimos y cortamos en Monterrey.",
  },
];

export default function Home() {
  return (
    <main className="flex-1">
      {/* Hero */}
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 lg:grid-cols-[1.1fr_1fr] lg:px-8 lg:py-24">
        <div className="space-y-6">
          <p className="rise-in text-brand-ink text-sm font-semibold tracking-wide uppercase">
            Hecho en Monterrey
          </p>
          <h1
            className="rise-in text-4xl font-semibold tracking-tight text-balance sm:text-6xl"
            style={stagger(1)}
          >
            Etiquetas para tu negocio, impresas en Monterrey
          </h1>
          <p
            className="rise-in text-muted-foreground max-w-xl text-lg text-pretty"
            style={stagger(2)}
          >
            Diseña etiquetas personalizadas con vista previa al instante, o
            consigue todo para imprimirlas tú mismo.
          </p>
          <div className="rise-in flex flex-wrap gap-3" style={stagger(3)}>
            <Link
              href="/etiquetas-digitales"
              className={buttonVariants({ size: "lg" })}
            >
              Diseña tus etiquetas
            </Link>
            <Link
              href="#productos"
              className={buttonVariants({ size: "lg", variant: "outline" })}
            >
              Ver productos
            </Link>
          </div>
        </div>
        <HeroArt className="mx-auto" />
      </section>

      {/* Custom labels */}
      <section className="mx-auto max-w-7xl space-y-6 px-4 py-12 lg:px-8">
        <h2 className="reveal text-2xl font-semibold tracking-tight">
          Etiquetas personalizadas
        </h2>
        <div className="grid gap-6 md:grid-cols-2">
          <Link
            href="/etiquetas-digitales"
            className="lift reveal group bg-card flex flex-col gap-6 rounded-2xl border p-6 sm:flex-row sm:items-center"
          >
            <HeroArt
              className="max-w-40 shrink-0"
              gradientId="hero-label-card"
            />
            <div className="space-y-2">
              <h3 className="text-xl font-semibold">Digitales</h3>
              <p className="text-muted-foreground text-sm text-pretty">
                Satín o BOPP, laminado, cualquier forma y tamaño, desde 40
                planillas.
              </p>
              <span className="text-brand-ink inline-flex items-center gap-1 text-sm font-medium">
                Diseñar <ArrowRightIcon className="lift-arrow size-4" />
              </span>
            </div>
          </Link>
          <Link
            href="/etiquetas-laser"
            className="lift reveal group bg-card flex flex-col gap-6 rounded-2xl border p-6 sm:flex-row sm:items-center"
          >
            <SheetDiagram
              format={findLaserFormat("30")!}
              className="max-w-28 shrink-0"
            />
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-semibold">Láser</h3>
                <Badge variant="secondary">Próximamente</Badge>
              </div>
              <p className="text-muted-foreground text-sm text-pretty">
                Papel, 6 formatos carta, blanco y negro o color. Ideal para
                códigos de barras y etiquetas de regalo.
              </p>
              <span className="text-brand-ink inline-flex items-center gap-1 text-sm font-medium">
                Ver formatos <ArrowRightIcon className="lift-arrow size-4" />
              </span>
            </div>
          </Link>
        </div>
      </section>

      {/* Catalog */}
      <section
        id="productos"
        className="mx-auto max-w-7xl scroll-mt-(--header-h) space-y-6 px-4 py-12 lg:px-8"
      >
        <h2 className="reveal text-2xl font-semibold tracking-tight">
          Para imprimir tú mismo
        </h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {PRODUCTS.map((product) => {
            const from = fromPrice(product);
            return (
              <Link
                key={product.slug}
                href={`/${product.slug}`}
                className="lift reveal group bg-card flex flex-col gap-4 rounded-2xl border p-5"
              >
                <div className="bg-muted/30 flex h-40 items-center justify-center rounded-xl">
                  <CatalogArt product={product} />
                </div>
                <div className="flex-1 space-y-1">
                  <h3 className="font-semibold">{product.name}</h3>
                  <p className="text-muted-foreground text-sm text-pretty">
                    {product.tagline}
                  </p>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    {from !== null ? `Desde ${formatPrice(from)}` : ""}
                  </span>
                  <ArrowRightIcon className="lift-arrow text-brand size-4" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-7xl space-y-6 px-4 py-16 lg:px-8">
        <h2 className="reveal text-2xl font-semibold tracking-tight">
          Cómo funciona
        </h2>
        <ol className="grid gap-6 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              className="reveal space-y-2 rounded-2xl border p-6"
            >
              <span className="bg-brand/10 text-brand-ink inline-flex size-8 items-center justify-center rounded-full text-sm font-semibold">
                {i + 1}
              </span>
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-muted-foreground text-sm">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
