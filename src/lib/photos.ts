// Every photograph slot on the home page and the Tienda, in one place: the
// shop's own photos (public/photos/planilla/, from the Dec 2026 shoot of
// real planillas) and the shots still missing. A missing shot shows a
// labeled placeholder in previews and local development
// (`showPhotoPlaceholders`), so the team sees what to photograph, and the
// slot's own drawing (or nothing) in production: never stock photos of
// other people's labels next to our real ones. To fill a slot: add the
// file, give it an entry here, and point the slot at it.

import type { ProductSlug } from "./catalog/products";
import type { UseSlug } from "./label-uses";

export interface Photo {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** CSS object-position, to keep the subject in view when cropped. */
  focus?: string;
}

/** A shot we don't have yet, described for the placeholder. */
export interface MissingPhoto {
  /** The shot to take ("Etiqueta en un frasco…"). */
  shot: string;
}

export type PhotoSlot = Photo | MissingPhoto;

export const isPhoto = (slot: PhotoSlot): slot is Photo => "src" in slot;

const planilla = (name: string, alt: string, focus?: string): Photo => ({
  src: `/photos/planilla/${name}.webp`,
  alt,
  width: 1800,
  height: 1200,
  focus,
});

export const PHOTOS = {
  /** Home hero: a label lifted whole off its planilla. */
  hero: planilla(
    "piquense-tira",
    "Mano despegando una etiqueta de salsa de una planilla recién cortada",
    "30% 55%",
  ),
  /** "Etiquetas para productos" card: a whole planilla, cut. */
  productos: planilla(
    "ashwagandha-planilla",
    "Planilla de etiquetas verdes recortadas, lista para despegar",
    "50% 55%",
  ),
  /** "Etiquetas en hoja carta" card: no laser photos yet (its drawing shows). */
  hoja: {
    shot: "Una hoja carta de etiquetas impresas, con una despegándose",
  } as PhotoSlot,
  /** Home gallery: real planillas, each with what it shows. */
  planillas: [
    {
      photo: planilla(
        "ashwagandha-brillo",
        "Etiqueta verde con acabado brillante despegándose de la planilla",
        "45% 50%",
      ),
      caption:
        "Colores vivos y acabado brillante, tal cual salen de la planilla.",
    },
    {
      photo: planilla(
        "piquense-planilla",
        "Planilla con decenas de etiquetas de salsa acomodadas en filas",
        "50% 60%",
      ),
      caption: "Acomodamos tu etiqueta para aprovechar cada planilla.",
    },
    {
      photo: planilla(
        "etiopia-marca",
        "Planilla con la marca de registro negra en la esquina",
        "70% 35%",
      ),
      caption:
        "El punto negro de la esquina es la marca que lee la cortadora para recortar cada etiqueta a su forma.",
    },
    {
      photo: planilla(
        "etiopia-despegar",
        "Etiqueta en blanco y negro despegándose de su planilla",
        "50% 45%",
      ),
      caption: "Cortadas a la forma de tu diseño, listas para despegar.",
    },
  ],
  /** Home: our labels on finished products. None yet (production hides the row). */
  enProducto: [
    { shot: "Etiqueta para productos puesta en un frasco o una botella" },
    { shot: "Etiqueta para productos en un cosmético o una vela" },
    { shot: "Etiquetas en hoja carta en uso: códigos, precios o regalos" },
  ] as PhotoSlot[],
  /**
   * Each Tienda product (by slug): its own page shows the slot under the
   * drawing, and its tiles mark the drawing "Foto pendiente" until then.
   */
  producto: {
    "hojas-laser": {
      shot: "Hojas de etiquetas en blanco: el paquete y una hoja junto a la impresora",
    },
    "rollos-termicos": {
      shot: "Un rollo de etiquetas en blanco, de frente y de lado",
    },
    ribbons: { shot: "El ribbon en su caja y puesto en la impresora" },
    impresoras: {
      shot: "La impresora de etiquetas imprimiendo una etiqueta de envío",
    },
    software: { shot: "La pantalla de DinLabel con una etiqueta en diseño" },
  } satisfies Record<ProductSlug, PhotoSlot> as Record<ProductSlug, PhotoSlot>,
  /**
   * Each "Etiquetas para …" page (src/lib/label-uses.ts): the label on that
   * kind of product. Until a shot exists the page shows its drawing.
   */
  usos: {
    "etiquetas-para-salsas": planilla(
      "piquense-tira",
      "Mano despegando una etiqueta de salsa de una planilla recién cortada",
      "30% 55%",
    ),
    "etiquetas-para-alimentos": {
      shot: "Etiquetas en bolsas de café, pan o galletas",
    },
    "etiquetas-para-congelador": {
      shot: "Envases con etiqueta en el refri o con escarcha del congelador",
    },
    "etiquetas-para-cosmeticos": {
      shot: "Tarros y frascos de crema con etiqueta ovalada mate",
    },
    "etiquetas-para-velas": {
      shot: "Una vela en vaso con su etiqueta, y otra en la tapa",
    },
    "etiquetas-para-botellas-y-frascos": {
      shot: "Botellas y frascos con etiqueta al frente y alrededor",
    },
    "etiquetas-para-codigos-de-barras": {
      shot: "Una hoja de etiquetas con códigos de barras, y un producto con la suya",
    },
    "etiquetas-con-codigo-qr": {
      shot: "Una etiqueta con QR pegada en un menú o un empaque, y un celular leyéndola",
    },
    "etiquetas-para-regalos": {
      shot: "Bolsas de regalo con etiquetas «De: / Para:» escritas a mano",
    },
    "etiquetas-para-oficina": {
      shot: "Carpetas y cajas de archivo con sus etiquetas",
    },
    "etiquetas-de-precios": {
      shot: "Productos en un anaquel con su etiqueta de precio",
    },
    "etiquetas-para-sobres": {
      shot: "Sobres y paquetes con la etiqueta del remitente",
    },
  } satisfies Record<UseSlug, PhotoSlot> as Record<UseSlug, PhotoSlot>,
  /** Tienda: each printer group (by `SHOP_GROUPS` id), its products in use. */
  tienda: {
    laser: {
      shot: "Hojas de etiquetas en blanco junto a una impresora de casa u oficina",
    },
    termica: {
      shot: "La impresora de etiquetas con un rollo y su ribbon",
    },
  } as Record<string, PhotoSlot | undefined>,
};

/**
 * Placeholders for missing photos show only where it's clearly not the live
 * site: Vercel previews and local development. Production, and any build
 * whose environment is unknown (a plain `pnpm start`), never shows
 * "Foto pendiente".
 */
export function showPhotoPlaceholders(): boolean {
  const vercel = process.env.VERCEL_ENV;
  if (vercel) return vercel === "preview" || vercel === "development";
  return process.env.NODE_ENV === "development";
}
