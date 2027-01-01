// Catalog of ready-made products. Prices are MXN with IVA included; null
// means the owner has not set a price yet ("Precio por confirmar").
import {
  LASER_FORMATS,
  LETTER_IN,
  formatSize,
  type LaserFormat,
  type LaserFormatId,
} from "@/lib/laser/formats";
import { FX_BUFFER } from "@/lib/configurator/pricing-config";
import { round2, salePriceMxn, saleUsd } from "@/lib/pricing/list-price";
import { partsFromGross, type PriceParts } from "@/lib/pricing/parts";
import type { ProfitRates, TiendaSettings } from "@/lib/settings/schema";

export const PRODUCT_SLUGS = [
  "hojas-laser",
  "rollos-termicos",
  "ribbons",
  "impresoras",
  "software",
] as const;

export type ProductSlug = (typeof PRODUCT_SLUGS)[number];

export type ProductArtKind =
  "sheet" | "roll" | "ribbon" | "printer" | "software";

export interface Variant {
  /** Unique within its product; used in the URL. */
  id: string;
  /** Chip text. */
  label: string;
  specs: string[];
  sellingUnit: string;
  /** MXN, IVA included. null = "Precio por confirmar". */
  priceMxn: number | null;
  laserFormatId?: LaserFormatId;
  rollLabelIn?: { widthIn: number; heightIn: number };
}

export interface Product {
  slug: ProductSlug;
  name: string;
  tagline: string;
  description: string;
  highlights: string[];
  variants: Variant[];
  variantParam: "formato" | "variante";
  /** Heading above the variant chips. */
  variantTitle: string;
  art: ProductArtKind;
  brandNote?: string;
  /**
   * Bought on another site, not here: the product page shows this link
   * instead of the price and "Agregar al carrito", the Tienda cards say
   * where, and the cart refuses it (lines already in a cart show as
   * unavailable).
   */
  soldElsewhere?: { site: string; href: string };
}

/** The other site a product is bought on, or null when we sell it. */
export function soldElsewhere(slug: string): Product["soldElsewhere"] | null {
  return PRODUCTS.find((p) => p.slug === slug)?.soldElsewhere ?? null;
}

const NUMBER_WORDS = [
  "Cero",
  "Un",
  "Dos",
  "Tres",
  "Cuatro",
  "Cinco",
  "Seis",
  "Siete",
  "Ocho",
  "Nueve",
  "Diez",
];

/** "Seis formatos, de 1 a 84 etiquetas por hoja", from the format list. */
export function laserFormatsHighlight(
  formats: readonly LaserFormat[] = LASER_FORMATS,
): string {
  const counts = formats.map((f) => f.perSheet);
  const n = formats.length;
  return `${NUMBER_WORDS[n] ?? n} ${n === 1 ? "formato" : "formatos"}, de ${Math.min(...counts)} a ${Math.max(...counts)} etiquetas por hoja`;
}

/** Which formats match an Avery template, if any. */
export function averyHighlight(
  formats: readonly LaserFormat[] = LASER_FORMATS,
): string[] {
  const refs = formats.flatMap((f) => (f.reference ? [f.reference] : []));
  if (refs.length === 0) return [];
  return [
    refs.length === 1
      ? `Un formato equivalente a ${refs[0]}`
      : `Formatos equivalentes a ${refs.join(", ")}`,
  ];
}

const laserSheetVariants: Variant[] = LASER_FORMATS.map((f) => ({
  id: f.id,
  label: `${f.perSheet} por hoja`,
  specs: [
    `${f.perSheet} ${f.perSheet === 1 ? "etiqueta" : "etiquetas"} de ${formatSize(f.labelWidthIn, f.labelHeightIn)}`,
    `Hoja carta (${formatSize(LETTER_IN.width, LETTER_IN.height)})`,
    f.cornerRadiusIn > 0 ? "Esquinas redondeadas" : "Esquinas rectas",
    `Modelo ${f.model}`,
    ...(f.reference ? [`Equivalente a ${f.reference}`] : []),
  ],
  // The pack size and price come from the Tienda settings: see
  // sellingUnitOf and variantPriceMxn.
  sellingUnit: "Paquete de hojas",
  priceMxn: null,
  laserFormatId: f.id,
}));

const rollVariants: Variant[] = [6, 4, 2, 1].map((heightIn) => ({
  id: `4x${heightIn}`,
  label: `4 × ${heightIn} in`,
  specs: [
    `Etiqueta de 4 × ${heightIn} in`,
    "500 etiquetas por rollo",
    "Para impresoras térmicas de transferencia de hasta 4 in",
  ],
  sellingUnit: "Rollo de 500 etiquetas",
  priceMxn: null,
  rollLabelIn: { widthIn: 4, heightIn },
}));

export const PRODUCTS: readonly Product[] = [
  {
    slug: "hojas-laser",
    name: "Hojas de etiquetas para tu impresora",
    tagline:
      "Hojas carta en blanco, ya precortadas, para imprimir tus etiquetas en tu impresora láser o de tinta.",
    description:
      "Elige cuántas etiquetas quieres por hoja. Imprime desde Word, Canva o DinLabel en tu propia impresora.",
    highlights: [
      "Papel blanco autoadherible",
      "Para impresoras láser y de tinta",
      laserFormatsHighlight(),
      "Mismo precio por hoja en todos los formatos",
      ...averyHighlight(),
    ],
    variants: laserSheetVariants,
    variantParam: "formato",
    variantTitle: "Formato",
    art: "sheet",
  },
  {
    slug: "rollos-termicos",
    name: "Rollos para impresora de etiquetas",
    tagline:
      "Rollos en blanco para impresoras de etiquetas (térmicas de transferencia) de hasta 4 in.",
    description:
      "Etiquetas para envíos, inventario y códigos de barras. 500 etiquetas por rollo.",
    highlights: [
      "Cuatro tamaños: 4×6, 4×4, 4×2 y 4×1 in",
      "500 etiquetas por rollo",
      "Para impresión térmica de transferencia con ribbon",
    ],
    variants: rollVariants,
    variantParam: "variante",
    variantTitle: "Tamaño",
    art: "roll",
  },
  {
    slug: "ribbons",
    name: "Ribbons para impresora de etiquetas",
    tagline:
      "La cinta que usa la impresora de etiquetas (térmica) para imprimir en los rollos.",
    description:
      "El ribbon transfiere la tinta a la etiqueta en impresoras térmicas de transferencia. Pronto tendremos las medidas y tipos disponibles.",
    highlights: [
      "Para impresoras térmicas de transferencia",
      "Compatibles con nuestros rollos térmicos",
      "Medidas y tipo por confirmar",
    ],
    variants: [
      {
        id: "estandar",
        label: "Ribbon",
        specs: [
          "Ribbon de transferencia térmica",
          "Medidas y tipo por confirmar",
        ],
        sellingUnit: "Pieza",
        priceMxn: null,
      },
    ],
    variantParam: "variante",
    variantTitle: "Tipo",
    art: "ribbon",
  },
  {
    slug: "impresoras",
    name: "Impresoras de etiquetas",
    tagline:
      "Impresoras pequeñas (térmicas) que imprimen rollos de etiquetas de hasta 4 in de ancho.",
    description:
      "Imprime etiquetas de envío, inventario y códigos de barras en tu negocio, al momento.",
    highlights: [
      "Etiquetas de hasta 4 in de ancho",
      "Compatibles con nuestros rollos térmicos",
      "Funcionan con DinLabel",
    ],
    variants: [
      {
        id: "compacta",
        label: "Compacta 4 in",
        specs: [
          "Impresora térmica compacta",
          "Imprime etiquetas de hasta 4 in de ancho",
        ],
        sellingUnit: "Pieza",
        priceMxn: null,
      },
    ],
    variantParam: "variante",
    variantTitle: "Modelo",
    art: "printer",
  },
  {
    slug: "software",
    name: "DinLabel",
    tagline:
      "Software para diseñar e imprimir etiquetas con información variable.",
    description:
      "Diseña tus etiquetas una vez e imprime cientos con datos de Excel: códigos de barras, precios, lotes y más.",
    highlights: [
      "Códigos de barras EAN-13, EAN-8, UPC-E y Code 39",
      "Códigos 2D QR y DataMatrix",
      "Datos variables desde Excel, CSV o texto",
      "Impresoras láser y térmicas de transferencia",
      "Windows 7, 8, 10 y 11",
    ],
    variants: [
      {
        id: "licencia",
        label: "Licencia",
        specs: ["Licencia de DinLabel", "Para Windows 7 a 11"],
        sellingUnit: "Licencia",
        priceMxn: null,
      },
    ],
    variantParam: "variante",
    variantTitle: "Licencia",
    art: "software",
    brandNote: "Marca de terceros",
    soldElsewhere: { site: "dinlabel.com", href: "https://dinlabel.com" },
  },
];

export function getProduct(slug: ProductSlug): Product {
  const product = PRODUCTS.find((p) => p.slug === slug);
  if (!product) throw new Error(`Unknown product: ${slug}`);
  return product;
}

/** The variant with this id, or the first variant. */
export function findVariant(product: Product, id: string | undefined): Variant {
  return product.variants.find((v) => v.id === id) ?? product.variants[0];
}

/** Whether the price follows the exchange rate (a USD cost). */
export function pricedInUsd(variant: Variant): boolean {
  return variant.priceMxn === null && variant.laserFormatId !== undefined;
}

/** What one unit of the variant is ("Paquete de 100 hojas"). */
export function sellingUnitOf(
  variant: Variant,
  tienda: TiendaSettings,
): string {
  return variant.laserFormatId
    ? `Paquete de ${tienda.hojasLaser.packSheets.toLocaleString("es-MX")} hojas`
    : variant.sellingUnit;
}

/**
 * What a USD-priced variant costs and the rates its Tienda section sets:
 * today only blank laser sheets (sheet cost × pack, the sheets' utilidad and
 * comisión). A product that gets a USD price gets its own Tienda section
 * and a branch here. Null = no USD cost.
 */
export function variantCost(
  variant: Variant,
  tienda: TiendaSettings,
): {
  unitUsd: number;
  units: number;
  rates: ProfitRates;
  /** The sale price of all the units, USD before IVA. */
  soldUsd: number;
} | null {
  if (variant.priceMxn !== null || !variant.laserFormatId) return null;
  const { sheetUsd, packSheets } = tienda.hojasLaser;
  return {
    unitUsd: sheetUsd,
    units: packSheets,
    rates: tienda.hojasLaser,
    // The rates per sheet, then the pack: the browser gets the sheet's sale
    // price (publicSettingsOf), and the other order can round to another
    // centavo than checkout charges.
    soldUsd: saleUsd(sheetUsd, tienda.hojasLaser) * packSheets,
  };
}

/**
 * A variant's price in MXN with IVA at this exchange rate; null = "Precio por
 * confirmar". Blank laser sheets cost the same per sheet in every format.
 */
export function variantPriceMxn(
  variant: Variant,
  mxnPerUsd: number,
  tienda: TiendaSettings,
): number | null {
  if (variant.priceMxn !== null) return variant.priceMxn;
  const cost = variantCost(variant, tienda);
  return cost ? salePriceMxn(cost.soldUsd, mxnPerUsd) : null;
}

/**
 * The variant's price split for the customer: before IVA, then IVA, adding
 * up to variantPriceMxn exactly. Null = "Precio por confirmar".
 */
export function variantPriceParts(
  variant: Variant,
  mxnPerUsd: number,
  tienda: TiendaSettings,
): PriceParts | null {
  const total = variantPriceMxn(variant, mxnPerUsd, tienda);
  if (total === null) return null;
  const cost = variantCost(variant, tienda);
  if (!cost) return partsFromGross(total);
  // salePriceMxn rounds once, after IVA: the amount before IVA, rounded,
  // and IVA as the rest.
  const items = round2(cost.soldUsd * mxnPerUsd * (1 + FX_BUFFER));
  return { items, fixed: 0, shipping: 0, iva: round2(total - items), total };
}

/** Cheapest known price among the variants; null when none is known. */
export function fromPrice(
  product: Product,
  mxnPerUsd: number,
  tienda: TiendaSettings,
): number | null {
  // Not sold here: the cards say where instead of a price.
  if (product.soldElsewhere) return null;
  const known = product.variants
    .map((v) => variantPriceMxn(v, mxnPerUsd, tienda))
    .filter((p): p is number => p !== null);
  return known.length > 0 ? Math.min(...known) : null;
}

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

export function formatPrice(priceMxn: number | null): string {
  return priceMxn === null ? "Precio por confirmar" : mxn.format(priceMxn);
}
