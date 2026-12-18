// Every customer-facing word about the two custom labels, named by what
// they're for. The menu, home, both label pages and the FAQ read from here.
import {
  BarcodeIcon,
  CookingPotIcon,
  FlameIcon,
  FolderOpenIcon,
  GiftIcon,
  MailIcon,
  QrCodeIcon,
  SnowflakeIcon,
  SoupIcon,
  SparklesIcon,
  TagIcon,
  WineIcon,
  type LucideIcon,
} from "lucide-react";
import { PICKUP_PLACE } from "./pickup";
import type { LabelKind } from "./site";

export type StepArt =
  "upload" | "big-sheet" | "cutter" | "per-sheet" | "letter-sheet";

export interface LabelUse {
  label: string;
  icon: LucideIcon;
}

export interface LabelStep {
  title: string;
  text: string;
  art: StepArt;
}

export interface LabelKindInfo {
  kind: LabelKind;
  name: string;
  /** "Para productos": tabs and other tight spots. */
  shortName: string;
  href: string;
  cta: string;
  tag: string;
  /** One line on the home card and in the menu. */
  summary: string;
  /** One sentence under the page title. */
  promise: string;
  uses: LabelUse[];
  /** How it's made, in one line. */
  how: string;
  steps: [LabelStep, LabelStep, LabelStep];
  /** The dashed link to the other kind. */
  other: { question: string; link: string };
  /** Staff hint after the name in admin and Ajustes. */
  staffHint: string;
}

const UPLOAD: LabelStep = {
  title: "Sube tu diseño",
  text: "De Canva, Illustrator o una foto.",
  art: "upload",
};

export const LABEL_KINDS: readonly LabelKindInfo[] = [
  {
    kind: "digital",
    name: "Etiquetas para productos",
    shortName: "Para productos",
    href: "/etiquetas-para-productos",
    cta: "Crear etiqueta para producto",
    tag: "En BOPP con laminado: aguanta refri y congelador",
    summary:
      "Para lo que vendes: en la forma y tamaño exactos de tu frasco o botella.",
    promise:
      "En la forma y tamaño exactos de tu producto. En BOPP con laminado resisten agua, aceite, refrigerador y congelador.",
    uses: [
      { label: "Salsas", icon: SoupIcon },
      { label: "Alimentos", icon: CookingPotIcon },
      { label: "Refri y congelador", icon: SnowflakeIcon },
      { label: "Cosméticos", icon: SparklesIcon },
      { label: "Velas", icon: FlameIcon },
      { label: "Botellas y frascos", icon: WineIcon },
    ],
    how: "Se imprimen en una hoja grande y una cortadora recorta cada una a tu forma.",
    steps: [
      UPLOAD,
      {
        title: "Lo imprimimos en hoja grande",
        text: "Muchas etiquetas por hoja, a todo color.",
        art: "big-sheet",
      },
      {
        title: "Una cortadora las recorta",
        text: "A tu forma exacta, listas para despegar.",
        art: "cutter",
      },
    ],
    other: {
      question: "¿Son para códigos de barras, regalos u oficina?",
      link: "/etiquetas-en-hoja",
    },
    staffHint: "digital",
  },
  {
    kind: "laser",
    name: "Etiquetas en hoja carta",
    shortName: "En hoja carta",
    href: "/etiquetas-en-hoja",
    cta: "Crear etiqueta en hoja",
    tag: "La más económica",
    summary:
      "Para el día a día: la misma hoja que usa la impresora de tu casa u oficina.",
    promise:
      "La más económica: hojas tamaño carta ya precortadas, como las que usa la impresora de tu oficina.",
    uses: [
      { label: "Códigos de barras", icon: BarcodeIcon },
      { label: "QR", icon: QrCodeIcon },
      { label: "Regalos “De: / Para:”", icon: GiftIcon },
      { label: "Oficina y archivo", icon: FolderOpenIcon },
      { label: "Precios", icon: TagIcon },
      { label: "Sobres", icon: MailIcon },
    ],
    how: "Hojas tamaño carta ya precortadas, impresas en una impresora láser como la de tu oficina.",
    steps: [
      UPLOAD,
      {
        title: "Elige cuántas por hoja",
        text: "De 1 a 84 etiquetas por hoja.",
        art: "per-sheet",
      },
      {
        title: "Las imprimimos en hoja carta",
        text: "A color o en blanco y negro.",
        art: "letter-sheet",
      },
    ],
    other: {
      question: "¿Va en un producto que vendes, o al refri?",
      link: "/etiquetas-para-productos",
    },
    staffHint: "láser",
  },
];

export function labelKind(kind: LabelKind): LabelKindInfo {
  return LABEL_KINDS.find((k) => k.kind === kind)!;
}

/** "Para productos (digital)": the customer name plus how staff call it. */
export function staffLabel(kind: LabelKind): string {
  const k = labelKind(kind);
  return `${k.shortName} (${k.staffHint})`;
}

/** The custom label kind of a cart/order line kind, if it is one. */
export function labelKindOfItem(itemKind: string): LabelKind | null {
  return itemKind === "digital-label"
    ? "digital"
    : itemKind === "laser-label"
      ? "laser"
      : null;
}

export interface FaqItem {
  question: string;
  answer: string;
}

/** The home page's questions. */
export function faqItems(): FaqItem[] {
  const [productos, hoja] = LABEL_KINDS;
  return [
    {
      question: "¿Cuál etiqueta necesito?",
      answer: `Si va en algo que vendes, o se moja o va al refri: ${productos.name}. Si es para códigos de barras, QR, regalos, la oficina o precios: ${hoja.name}, la más económica.`,
    },
    {
      question: "¿Sirven para el refrigerador o el congelador?",
      answer: `Sí: las ${productos.name.toLowerCase()} en BOPP con laminado aguantan refrigerador y congelador. Las ${hoja.name.toLowerCase()} son de papel, para interiores.`,
    },
    {
      question: "¿Puedo imprimirlas yo?",
      answer:
        "Sí. En la Tienda hay hojas de etiquetas para tu impresora de casa u oficina (láser o de tinta) y una impresora de etiquetas con sus rollos.",
    },
    {
      question: "¿Qué archivo subo?",
      answer:
        "PDF, PNG, JPG, SVG o AI. Si lo hiciste en Canva, Illustrator o CorelDRAW, expórtalo en PDF.",
    },
    {
      question: "¿Cuánto tardan?",
      answer:
        "Listas en 3 días hábiles. Con envío, unos 2 días hábiles más (alrededor de 5 en total).",
    },
    {
      question: "¿Hacen envíos?",
      answer: `Sí, a todo México por paquetería. Al pagar, con tu dirección, calculamos el envío: estándar o, si quieres, express. También puedes recogerlas gratis en nuestra sucursal en Monterrey (${PICKUP_PLACE.colonia}; la dirección está al pie de la página).`,
    },
    {
      question: "¿Es seguro pagar en línea?",
      answer:
        "Sí. El pago lo procesa Stripe, una de las plataformas de pago más usadas del mundo. Los datos de tu tarjeta van directo a Stripe: EtiquetaYa nunca los ve ni los guarda.",
    },
  ];
}
