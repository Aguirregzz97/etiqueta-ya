// "Etiquetas para salsas", "… para velas", "… de precios": one page per use
// (src/lib/label-uses.ts), built ahead of time. Any other single-segment
// address is a 404 (`dynamicParams`), and every real page of the site
// (/tienda, /carrito, …) is its own folder, which wins over this one.
import { ArrowRightIcon, CheckIcon, ClockIcon, MapPinIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CutSheet } from "@/components/site/cut-sheet";
import { Faq } from "@/components/site/faq";
import { KindSteps } from "@/components/site/kind-steps";
import { PhotoFrame } from "@/components/site/photo-frame";
import { SECONDARY_BUTTON } from "@/components/site/secondary-button";
import { SheetDiagram } from "@/components/site/sheet-diagram";
import { buttonVariants } from "@/components/ui/button";
import { LASER_PRINT_TEXT } from "@/lib/cart/kinds/laser-label";
import { LAMINATES, MATERIALS, SHAPES } from "@/lib/configurator/options";
import { LASER_FORMATS, formatSize } from "@/lib/laser/formats";
import { faqItems, labelKind } from "@/lib/label-kinds";
import {
  USE_PAGES,
  findUsePage,
  designerHrefFor,
  pageFaq,
  usoHref,
  pagesOfKind,
  type UsePage,
} from "@/lib/label-uses";
import { PHOTOS } from "@/lib/photos";
import { siteUrl } from "@/lib/site-url";
import { cn } from "@/lib/utils";

export const dynamicParams = false;

export function generateStaticParams() {
  return USE_PAGES.map((p) => ({ uso: p.slug }));
}

type Params = Promise<{ uso: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const page = findUsePage((await params).uso);
  if (!page) return {};
  return {
    title: page.name,
    description: page.lead,
    alternates: { canonical: usoHref(page.slug) },
  };
}

const section = "mx-auto max-w-7xl px-4 lg:px-8";

/** What the designer opens with, and why: the page's core. */
function picksOf(
  page: UsePage,
): { label: string; value: string; why: string }[] {
  if (page.kind === "digital") {
    const { material, laminate, shape } = page.preset;
    return [
      {
        label: "Material",
        value: MATERIALS.find((m) => m.id === material)!.label,
        why: page.why.material,
      },
      {
        label: "Acabado",
        value: LAMINATES.find((l) => l.id === laminate)!.label,
        why: page.why.laminate,
      },
      {
        label: "Forma",
        value: SHAPES.find((s) => s.id === shape)!.label,
        why: page.why.shape,
      },
    ];
  }
  const format = LASER_FORMATS.find((f) => f.id === page.preset.formatId)!;
  return [
    {
      label: "Tamaño",
      value: `${formatSize(format.labelWidthIn, format.labelHeightIn)}, ${format.perSheet} por hoja`,
      why: page.why.format,
    },
    {
      label: "Impresión",
      value: LASER_PRINT_TEXT[page.preset.print],
      why: page.why.print,
    },
  ];
}

export default async function UsePageRoute({ params }: { params: Params }) {
  const page = findUsePage((await params).uso);
  if (!page) notFound();
  const kind = labelKind(page.kind);
  const other = labelKind(page.kind === "digital" ? "laser" : "digital");
  const designerHref = designerHrefFor(page);
  const picks = picksOf(page);
  const siblings = pagesOfKind(page.kind).filter((p) => p.slug !== page.slug);
  const format =
    page.kind === "laser"
      ? LASER_FORMATS.find((f) => f.id === page.preset.formatId)!
      : null;
  // Inicio › Etiquetas para productos › Etiquetas para salsas, for search.
  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { name: "Inicio", path: "" },
      { name: kind.name, path: kind.href },
      { name: page.name, path: usoHref(page.slug) },
    ].map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: `${siteUrl()}${item.path}`,
    })),
  };

  return (
    <main className="flex-1" data-testid="use-page">
      <script
        type="application/ld+json"
        // Our own constants, serialized: nothing from the request.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />

      {/* What it's for, the promise and the one action. */}
      <section className={cn(section, "py-12 lg:py-16")}>
        <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
          <div className="space-y-5">
            <Link
              href={kind.href}
              className="text-brand-ink text-sm font-medium hover:underline"
            >
              {kind.name}
            </Link>
            <h1 className="text-4xl leading-[1.05] font-extrabold tracking-tight text-balance sm:text-5xl">
              {page.name}
            </h1>
            <p className="text-muted-foreground max-w-xl text-lg text-pretty">
              {page.lead}
            </p>
            <ul className="flex flex-col gap-2 text-sm font-medium">
              <li className="flex items-center gap-2">
                <ClockIcon className="text-brand-ink size-4" aria-hidden />
                Listas en 3 días hábiles
              </li>
              <li className="flex items-center gap-2">
                <MapPinIcon className="text-brand-ink size-4" aria-hidden />
                Recoge en Monterrey o te las enviamos a todo México
              </li>
            </ul>
            <div className="flex flex-col items-start gap-2 pt-1">
              <Link
                href={designerHref}
                data-testid="use-page-cta"
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "group h-11 px-5 text-base",
                )}
              >
                Crear mi etiqueta
                <ArrowRightIcon
                  aria-hidden
                  className="transition-transform group-hover:translate-x-0.5"
                />
              </Link>
              <p className="text-muted-foreground text-sm">
                Sube tu diseño y ve el precio al momento, antes de pagar.
              </p>
            </div>
          </div>
          <figure className="relative">
            <PhotoFrame
              slot={PHOTOS.usos[page.slug]}
              priority
              sizes="(min-width: 1280px) 600px, (min-width: 1024px) 50vw, 100vw"
              className="aspect-[4/3] rounded-3xl shadow-sm"
            >
              <div className="bg-muted/40 grid aspect-[4/3] place-items-center rounded-3xl border p-6">
                {format ? (
                  <SheetDiagram format={format} className="max-h-80" />
                ) : (
                  <CutSheet className="max-h-80 w-full" />
                )}
              </div>
            </PhotoFrame>
          </figure>
        </div>
      </section>

      {/* The options the designer opens with, each with its reason. */}
      <section className="bg-muted/30 border-y">
        <div className={cn(section, "space-y-6 py-14")}>
          <div className="max-w-2xl space-y-2">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Lo que te recomendamos
            </h2>
            <p className="text-muted-foreground text-pretty">
              Ya viene elegido al crear tu etiqueta; puedes cambiar cualquier
              opción.
            </p>
          </div>
          <dl
            className={cn(
              "bg-card grid divide-y rounded-2xl border md:divide-x md:divide-y-0",
              picks.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2",
            )}
            data-testid="use-page-picks"
          >
            {picks.map((pick) => (
              <div key={pick.label} className="space-y-1.5 p-5">
                <dt className="text-muted-foreground text-sm">{pick.label}</dt>
                <dd className="space-y-1.5">
                  <p className="text-xl font-semibold tracking-tight">
                    {pick.value}
                  </p>
                  <p className="text-muted-foreground text-sm text-pretty">
                    {pick.why}
                  </p>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Tips, then how they're made. */}
      <section className={cn(section, "grid gap-12 py-14 lg:grid-cols-2")}>
        <div className="space-y-5">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Antes de diseñarla
          </h2>
          <ul className="space-y-3">
            {page.tips.map((tip) => (
              <li key={tip} className="flex gap-3 text-pretty">
                <CheckIcon
                  className="text-brand-ink mt-1 size-4 shrink-0"
                  aria-hidden
                />
                {tip}
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-5">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Cómo se hacen
          </h2>
          <p className="text-muted-foreground text-pretty">{kind.how}</p>
          <KindSteps info={kind} title={null} />
        </div>
      </section>

      <div className={cn(section, "pb-14")}>
        <Faq items={pageFaq(page, faqItems())} />
      </div>

      {/* Close on the action, then the neighbors. */}
      <section className="bg-muted/30 border-t">
        <div className={cn(section, "space-y-10 py-14")}>
          <div className="flex flex-col items-start gap-5 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl space-y-2">
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Crea tu etiqueta
              </h2>
              <p className="text-muted-foreground text-lg text-pretty">
                Sube tu diseño: ves cómo queda y cuánto cuesta antes de pagar.
              </p>
            </div>
            <Link
              href={designerHref}
              className={cn(
                buttonVariants({ size: "lg" }),
                "h-11 px-5 text-base",
              )}
            >
              Crear mi etiqueta
            </Link>
          </div>
          <nav aria-labelledby="otros-usos" className="space-y-3">
            <h2 id="otros-usos" className="text-lg font-semibold">
              Más {kind.name.toLowerCase()}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {siblings.map((p) => (
                <li key={p.slug}>
                  <Link
                    href={usoHref(p.slug)}
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      SECONDARY_BUTTON,
                    )}
                  >
                    {p.name}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="text-muted-foreground text-sm">
              {kind.other.question}{" "}
              <Link
                href={kind.other.link}
                className="text-brand-ink font-medium hover:underline"
              >
                Mira las {other.name.toLowerCase()}
              </Link>
            </p>
          </nav>
        </div>
      </section>
    </main>
  );
}
