import { EyeIcon, LockIcon, MapPinIcon, MessageCircleIcon } from "lucide-react";
import Link from "next/link";
import { ShopCard } from "@/components/catalog/shop-card";
import { CutSheet } from "@/components/site/cut-sheet";
import { HeroArt } from "@/components/site/hero-art";
import { SheetDiagram } from "@/components/site/sheet-diagram";
import { buttonVariants } from "@/components/ui/button";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { getSettings } from "@/lib/settings/server";
import { PRODUCTS } from "@/lib/catalog/products";
import { laserFormats } from "@/lib/laser/formats";
import { cn } from "@/lib/utils";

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
    title: "Paga y recibe",
    text: "Pagas en línea, las imprimimos y las recoges en Monterrey o te las enviamos a todo México.",
  },
];

/** The same rows, in the same order, under each kind of label. */
const FACTS = [
  "Material",
  "Forma y tamaño",
  "Resistencia",
  "Ideal para",
  "Precio",
] as const;
type Facts = Record<(typeof FACTS)[number], string>;

/** The minimum comes from the admin settings. */
const digitalFacts = (minSheets: number): Facts => ({
  Material: "Papel satinado o plástico (BOPP)",
  "Forma y tamaño": "La que quieras, cortada con láser",
  Resistencia: "Agua y roce, con laminado",
  "Ideal para": "Frascos, botellas, cajas y cosméticos",
  Precio: `Por planilla, desde ${minSheets} planillas`,
});

const LASER: Facts = {
  Material: "Papel",
  "Forma y tamaño": "5 tamaños estándar en hoja carta",
  Resistencia: "Uso en interiores",
  "Ideal para": "Precios, códigos de barras, regalos y sobres",
  Precio: "La más económica",
};

const TRUST = [
  { icon: EyeIcon, text: "Ves tu etiqueta antes de pagar" },
  { icon: LockIcon, text: "Pago con tarjeta, procesado por Stripe" },
  { icon: MessageCircleIcon, text: "¿Dudas con tu diseño? Escríbenos" },
];

const section = "mx-auto max-w-7xl px-4 lg:px-8";

function Kind({
  title,
  summary,
  art,
  facts,
  href,
  cta,
  className,
}: {
  title: string;
  summary: string;
  art: React.ReactNode;
  facts: Facts;
  href: string;
  cta: string;
  className?: string;
}) {
  return (
    <article className={cn("flex flex-col gap-6", className)}>
      <div className="bg-muted/60 flex h-44 items-center justify-center rounded-2xl">
        {art}
      </div>
      <div className="space-y-2">
        <h3 className="text-2xl font-semibold tracking-tight [font-stretch:112.5%]">
          {title}
        </h3>
        <p className="text-muted-foreground max-w-prose text-pretty">
          {summary}
        </p>
      </div>
      <dl className="divide-y border-y text-sm">
        {FACTS.map((row) => (
          <div
            key={row}
            className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-2.5"
          >
            <dt className="text-muted-foreground">{row}</dt>
            <dd>{facts[row]}</dd>
          </div>
        ))}
      </dl>
      <Link
        href={href}
        className={cn(
          buttonVariants({ size: "lg" }),
          "mt-auto h-11 self-start px-5 text-base",
        )}
      >
        {cta}
      </Link>
    </article>
  );
}

export const dynamic = "force-dynamic";

export default async function Home() {
  const [fx, { settings }] = await Promise.all([
    getUsdMxnRate(),
    getSettings(),
  ]);
  return (
    <main className="flex-1">
      {/* Hero: a planilla whose labels the laser cuts on load. */}
      <section
        className={cn(
          section,
          "grid items-center gap-12 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-16 lg:py-20",
        )}
      >
        <div className="space-y-6">
          <h1 className="text-5xl leading-[1.02] font-extrabold tracking-tight text-balance [font-stretch:125%] sm:text-7xl">
            Tus etiquetas, con tu diseño
          </h1>
          <p className="text-muted-foreground max-w-xl text-lg text-pretty">
            Sube tu archivo, elige forma y tamaño, y nosotros las imprimimos y
            cortamos. Ves cómo quedan y cuánto cuestan al instante.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/etiquetas-digitales"
              className={cn(
                buttonVariants({ size: "lg" }),
                "h-12 px-6 text-base",
              )}
            >
              Crear etiqueta digital
            </Link>
            <Link
              href="/etiquetas-laser"
              className={cn(
                buttonVariants({ size: "lg", variant: "outline" }),
                "h-12 px-6 text-base",
              )}
            >
              Crear etiqueta láser
            </Link>
          </div>
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <MapPinIcon className="text-brand-ink size-4" aria-hidden />
            Impresas en Monterrey. Recoge aquí o te lo enviamos a todo México.
          </p>
        </div>
        <CutSheet className="mx-auto max-w-72 sm:max-w-80 lg:max-w-none" />
      </section>

      {/* Digital or laser, compared row by row */}
      <section className="bg-muted/30 border-y">
        <div className={cn(section, "space-y-10 py-16")}>
          <div className="max-w-2xl space-y-3">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Digital o láser
            </h2>
            <p className="text-muted-foreground text-lg text-pretty">
              Si tu etiqueta va en un producto que vendes, elige digital. Si
              buscas lo más económico para uso diario, láser.
            </p>
          </div>
          <div className="grid gap-12 md:grid-cols-2 md:gap-0">
            <Kind
              className="md:pr-10"
              title="Etiqueta digital"
              summary="Cualquier forma y tamaño, en papel satinado o plástico resistente al agua."
              art={<HeroArt className="max-w-52" gradientId="home-digital" />}
              facts={digitalFacts(settings.digital.minSheets)}
              href="/etiquetas-digitales"
              cta="Crear etiqueta digital"
            />
            <Kind
              className="md:border-l md:pl-10"
              title="Etiqueta láser"
              summary="En hojas tamaño carta, a color o en blanco y negro."
              art={
                <SheetDiagram
                  format={laserFormats(settings.laser).find(
                    (f) => f.id === "30",
                  )!}
                  className="max-h-32 max-w-24"
                />
              }
              facts={LASER}
              href="/etiquetas-laser"
              cta="Crear etiqueta láser"
            />
          </div>
        </div>
      </section>

      {/* How it works: a real sequence, so it's numbered */}
      <section className={cn(section, "space-y-10 py-16")}>
        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Cómo funciona
        </h2>
        <ol className="grid gap-8 md:grid-cols-3 md:gap-10">
          {STEPS.map((step, i) => (
            <li key={step.title} className="space-y-2 border-t pt-5">
              <span
                aria-hidden
                className="text-brand-ink block text-5xl leading-none font-extrabold [font-stretch:125%]"
              >
                {i + 1}
              </span>
              <h3 className="pt-2 text-lg font-semibold">{step.title}</h3>
              <p className="text-muted-foreground text-pretty">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Shop (keeps the old #productos anchor working) */}
      <section
        id="productos"
        className="bg-muted/30 scroll-mt-(--header-h) border-y"
      >
        <div className={cn(section, "space-y-8 py-16")}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-3">
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Para imprimir tú mismo
              </h2>
              <p className="text-muted-foreground text-lg text-pretty">
                Impresoras, rollos y hojas para imprimir etiquetas en tu
                negocio.
              </p>
            </div>
            <Link
              href="/tienda"
              className={buttonVariants({ variant: "outline" })}
            >
              Ver tienda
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
      <section className={cn(section, "py-10")}>
        <h2 className="sr-only">Por qué EtiquetaYa</h2>
        <ul className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-3">
          {TRUST.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-2.5">
              <Icon className="text-brand-ink size-4 shrink-0" aria-hidden />
              {text}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
