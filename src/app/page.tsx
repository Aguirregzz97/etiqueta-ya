import {
  ArrowRightIcon,
  EyeIcon,
  LockIcon,
  MapPinIcon,
  MessageCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { ShopCard } from "@/components/catalog/shop-card";
import { CutSheet } from "@/components/site/cut-sheet";
import { Faq } from "@/components/site/faq";
import { KindCard } from "@/components/site/kind-card";
import { KindStepArt } from "@/components/site/kind-step-art";
import { SheetDiagram } from "@/components/site/sheet-diagram";
import { buttonVariants } from "@/components/ui/button";
import { getUsdMxnRate } from "@/lib/fx/banxico";
import { LABEL_KINDS, faqItems, type LabelKindInfo } from "@/lib/label-kinds";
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

const TRUST = [
  { icon: EyeIcon, text: "Ves tu etiqueta antes de pagar" },
  { icon: LockIcon, text: "Pago con tarjeta, procesado por Stripe" },
  { icon: MessageCircleIcon, text: "¿Dudas con tu diseño? Escríbenos" },
];

const section = "mx-auto max-w-7xl px-4 lg:px-8";

/** One kind's three steps, each with its small drawing. */
function KindSteps({ info }: { info: LabelKindInfo }) {
  return (
    <div className="space-y-4">
      <h3 className="text-xl font-semibold tracking-tight">{info.name}</h3>
      <ol className="grid gap-3 sm:grid-cols-3">
        {info.steps.map((step, i) => (
          // Phones: a compact numbered list; cards with drawings from sm.
          <li
            key={step.title}
            className="sm:bg-card text-sm sm:rounded-xl sm:border sm:p-3"
          >
            <KindStepArt art={step.art} className="hidden sm:block" />
            <p className="font-medium sm:mt-1">
              <span className="bg-brand text-background mr-1.5 inline-grid size-5 place-items-center rounded-full text-xs">
                {i + 1}
              </span>
              {step.title}
            </p>
            <p className="text-muted-foreground mt-0.5 pl-6.5 sm:pl-0">
              {step.text}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

export const dynamic = "force-dynamic";

export default async function Home() {
  const [fx, { settings }] = await Promise.all([
    getUsdMxnRate(),
    getSettings(),
  ]);
  const [productos, hoja] = LABEL_KINDS;
  const sheetFormat = laserFormats(settings.laser).find((f) => f.id === "30")!;
  const difference: [string, string, string][] = [
    [
      "¿Aguanta agua y refri?",
      "Sí, en BOPP con laminado (también congelador)",
      "No, para interiores",
    ],
    ["Forma", "La que quieras", "Tamaños fijos"],
    ["Material", "Papel brillante o plástico (BOPP)", "Papel"],
    [
      "Precio",
      `Desde ${settings.digital.minSheets} hojas grandes`,
      "La más económica",
    ],
  ];
  return (
    <main className="flex-1">
      {/* Hero: what is the label for? One door per kind. */}
      <section className={cn(section, "space-y-8 py-14 lg:py-20")}>
        <div className="max-w-3xl space-y-4">
          <h1 className="text-5xl leading-[1.02] font-extrabold tracking-tight text-balance [font-stretch:125%] sm:text-6xl">
            ¿Para qué es tu <span className="text-brand-ink">etiqueta</span>?
          </h1>
          <p className="text-muted-foreground max-w-xl text-lg text-pretty">
            Elige por lo que vas a etiquetar. Nosotros las imprimimos y te las
            enviamos.
          </p>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <KindCard info={productos} primary art={<CutSheet />} />
          <KindCard
            info={hoja}
            art={<SheetDiagram format={sheetFormat} className="max-h-36" />}
          />
        </div>
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <MapPinIcon className="text-brand-ink size-4" aria-hidden />
          Impresas en Monterrey. Recoge aquí o te lo enviamos a todo México.
        </p>
      </section>

      {/* The difference, for someone who has never bought labels */}
      <section className="bg-muted/30 border-y">
        <div className={cn(section, "space-y-10 py-16")}>
          <div className="max-w-2xl space-y-3">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              ¿Cuál es la diferencia?
            </h2>
            <p className="text-muted-foreground text-lg text-pretty">
              Las dos llevan tu diseño. Cambia cómo se hacen y dónde las usas.
            </p>
          </div>
          <div className="grid gap-10 lg:grid-cols-2">
            <KindSteps info={productos} />
            <KindSteps info={hoja} />
          </div>
          <div className="bg-card overflow-x-auto rounded-2xl border">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <td className="p-3" />
                  <th scope="col" className="p-3 font-semibold">
                    {productos.name}
                  </th>
                  <th scope="col" className="p-3 font-semibold">
                    {hoja.name}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {difference.map(([row, a, b]) => (
                  <tr key={row}>
                    <th
                      scope="row"
                      className="text-muted-foreground p-3 font-normal"
                    >
                      {row}
                    </th>
                    <td className="p-3">{a}</td>
                    <td className="p-3">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
                Hojas para tu impresora de casa u oficina, o una impresora de
                etiquetas con sus rollos.
              </p>
            </div>
            <Link
              href="/tienda"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "bg-card border-foreground/15 group",
              )}
            >
              Ver tienda
              <ArrowRightIcon
                aria-hidden
                className="transition-transform group-hover:translate-x-0.5"
              />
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

      <div className={cn(section, "py-16")}>
        <Faq items={faqItems()} />
      </div>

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
