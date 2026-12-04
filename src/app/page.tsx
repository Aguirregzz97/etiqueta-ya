import {
  ArrowRightIcon,
  CheckIcon,
  EyeIcon,
  LockIcon,
  MapPinIcon,
  MessageCircleIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { ShopCard } from "@/components/catalog/shop-card";
import { HeroArt } from "@/components/site/hero-art";
import { SheetDiagram } from "@/components/site/sheet-diagram";
import { buttonVariants } from "@/components/ui/button";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { getSettings } from "@/lib/settings/server";
import { PRODUCTS } from "@/lib/catalog/products";
import { laserFormats } from "@/lib/laser/formats";
import { cn } from "@/lib/utils";

const stagger = (i: number) => ({ "--i": i }) as CSSProperties;

const STEPS = [
  {
    title: "Sube tu diseño",
    text: "PDF, PNG, JPG, SVG o AI. Lo ves sobre tu etiqueta al momento.",
  },
  {
    title: "Elige tamaño y cantidad",
    text: "Forma, material y acabado, con el precio en vivo.",
  },
  {
    title: "Paga y recoge",
    text: "Pagas en línea, las imprimimos y te avisamos cuando estén listas.",
  },
];

const COMPARISON: { row: string; digital: string; laser: string }[] = [
  {
    row: "Material",
    digital: "Papel satinado o plástico (BOPP)",
    laser: "Papel",
  },
  {
    row: "Forma y tamaño",
    digital: "La que quieras",
    laser: "5 tamaños estándar en hoja carta",
  },
  {
    row: "Resistencia",
    digital: "Resiste agua y roce (con laminado)",
    laser: "Uso en interiores",
  },
  {
    row: "Ideal para",
    digital: "Productos para vender",
    laser: "Precios, códigos, regalos, sobres",
  },
  { row: "Precio", digital: "$$", laser: "$ · más económica" },
];

const TRUST = [
  {
    icon: MapPinIcon,
    title: "Hecho en Monterrey",
    text: "Imprimimos y cortamos aquí.",
  },
  {
    icon: EyeIcon,
    title: "Vista previa al instante",
    text: "Ves tu etiqueta antes de pagar.",
  },
  {
    icon: LockIcon,
    title: "Pago seguro",
    text: "Con tarjeta, procesado por Stripe.",
  },
  {
    icon: MessageCircleIcon,
    title: "Te ayudamos",
    text: "¿Dudas con tu diseño? Escríbenos.",
  },
];

const eyebrow = "text-brand-ink text-sm font-semibold tracking-wide uppercase";
const productCard =
  "bg-card ring-brand/30 flex flex-col gap-5 rounded-3xl border p-6 shadow-lg ring-1 shadow-[color-mix(in_oklch,var(--brand)_18%,transparent)] sm:p-8";
const productTag =
  "bg-brand/10 text-brand-ink inline-flex rounded-full px-2.5 py-1 text-xs font-semibold";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [fx, { settings }] = await Promise.all([
    getUsdMxnRate(),
    getSettings(),
  ]);
  return (
    <main className="flex-1">
      {/* Hero: what you can do, and the two ways to do it */}
      <section className="mx-auto max-w-7xl space-y-10 px-4 py-14 lg:px-8 lg:py-20">
        <div className="max-w-3xl space-y-4">
          <p className={cn("rise-in", eyebrow)}>Impresas en Monterrey</p>
          <h1
            className="rise-in text-4xl font-semibold tracking-tight text-balance sm:text-6xl"
            style={stagger(1)}
          >
            Tus etiquetas, con tu diseño
          </h1>
          <p
            className="rise-in text-muted-foreground max-w-2xl text-lg text-pretty"
            style={stagger(2)}
          >
            Sube tu archivo, elige cómo la quieres y nosotros la imprimimos. Ves
            el resultado y el precio al instante.
          </p>
        </div>

        <div className="rise-in grid gap-6 md:grid-cols-2" style={stagger(3)}>
          <article className={productCard}>
            <div className="bg-brand/5 flex h-40 items-center justify-center rounded-2xl">
              <HeroArt className="max-w-56" gradientId="home-digital" />
            </div>
            <div className="flex-1 space-y-3">
              <span className={productTag}>La más resistente</span>
              <h2 className="text-2xl font-semibold tracking-tight">
                Etiqueta digital
              </h2>
              <p className="text-muted-foreground text-pretty">
                Cualquier forma y tamaño, en papel satinado o plástico
                resistente al agua.
              </p>
              <p className="flex items-start gap-2 text-sm">
                <CheckIcon className="text-brand-ink mt-0.5 size-4 shrink-0" />
                Ideal para productos: frascos, botellas, cajas, cosméticos
              </p>
            </div>
            <Link
              href="/etiquetas-digitales"
              className={cn(buttonVariants({ size: "lg" }), "h-11 text-base")}
            >
              Crear etiqueta digital
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </article>

          <article className={productCard}>
            <div className="bg-brand/5 flex h-40 items-center justify-center rounded-2xl">
              <SheetDiagram
                format={laserFormats(settings.laser).find(
                  (f) => f.id === "30",
                )!}
                className="max-h-32 max-w-24"
              />
            </div>
            <div className="flex-1 space-y-3">
              <span className={productTag}>La más económica</span>
              <h2 className="text-2xl font-semibold tracking-tight">
                Etiqueta láser
              </h2>
              <p className="text-muted-foreground text-pretty">
                En hojas tamaño carta, en 5 tamaños estándar. A color o blanco y
                negro.
              </p>
              <p className="flex items-start gap-2 text-sm">
                <CheckIcon className="text-brand-ink mt-0.5 size-4 shrink-0" />
                Ideal para precios, códigos de barras y regalos
              </p>
            </div>
            <Link
              href="/etiquetas-laser"
              className={cn(buttonVariants({ size: "lg" }), "h-11 text-base")}
            >
              Crear etiqueta láser
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </article>
        </div>
      </section>

      {/* How it works */}
      <section className="bg-muted/40 border-y">
        <div className="mx-auto max-w-7xl space-y-8 px-4 py-14 lg:px-8">
          <div className="space-y-2">
            <p className={eyebrow}>Así de fácil</p>
            <h2 className="reveal text-3xl font-semibold tracking-tight">
              Cómo funciona
            </h2>
          </div>
          <ol className="grid gap-6 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li
                key={step.title}
                className="reveal bg-card space-y-2 rounded-2xl border p-6"
              >
                <span className="bg-primary text-primary-foreground inline-flex size-8 items-center justify-center rounded-full text-sm font-semibold">
                  {i + 1}
                </span>
                <h3 className="font-semibold">{step.title}</h3>
                <p className="text-muted-foreground text-sm">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Which one */}
      <section className="mx-auto max-w-7xl space-y-6 px-4 py-14 lg:px-8">
        <div className="max-w-2xl space-y-2">
          <p className={eyebrow}>¿Cuál elijo?</p>
          <h2 className="reveal text-3xl font-semibold tracking-tight">
            Digital o láser
          </h2>
          <p className="text-muted-foreground text-pretty">
            Si tu etiqueta va en un producto que vendes, elige digital. Si
            buscas lo más económico para uso diario, láser.
          </p>
        </div>
        <div className="reveal overflow-x-auto rounded-2xl border">
          <table className="bg-card w-full min-w-[34rem] text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">
                  <span className="sr-only">Característica</span>
                </th>
                <th className="px-4 py-3 font-semibold">Etiqueta digital</th>
                <th className="px-4 py-3 font-semibold">Etiqueta láser</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {COMPARISON.map((r) => (
                <tr key={r.row}>
                  <th
                    scope="row"
                    className="text-muted-foreground px-4 py-3 text-left font-normal"
                  >
                    {r.row}
                  </th>
                  <td className="px-4 py-3">{r.digital}</td>
                  <td className="px-4 py-3">{r.laser}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Shop (keeps the old #productos anchor working) */}
      <section
        id="productos"
        className="bg-muted/40 scroll-mt-(--header-h) border-y"
      >
        <div className="mx-auto max-w-7xl space-y-8 px-4 py-14 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <p className={eyebrow}>Tienda</p>
              <h2 className="reveal text-3xl font-semibold tracking-tight">
                Para imprimir tú mismo
              </h2>
              <p className="text-muted-foreground">
                Todo para imprimir etiquetas en tu negocio.
              </p>
            </div>
            <Link
              href="/tienda"
              className={buttonVariants({ variant: "outline" })}
            >
              Ver tienda
              <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PRODUCTS.map((product) => (
              <li key={product.slug}>
                <ShopCard
                  product={product}
                  compact
                  mxnPerUsd={fx.mxnPerUsd}
                  tienda={settings.tienda}
                  laserLayouts={settings.laser.formats}
                />
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Trust */}
      <section className="mx-auto max-w-7xl px-4 py-14 lg:px-8">
        <h2 className="sr-only">Por qué EtiquetaYa</h2>
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST.map(({ icon: Icon, title, text }) => (
            <li key={title} className="reveal flex gap-3">
              <span className="bg-brand/10 text-brand-ink flex size-10 shrink-0 items-center justify-center rounded-xl">
                <Icon className="size-5" aria-hidden />
              </span>
              <div>
                <p className="font-semibold">{title}</p>
                <p className="text-muted-foreground text-sm">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
