// The "Etiquetas para …" pages (/etiquetas-para-salsas, …): one per use
// chip in label-kinds.ts, each saying which options suit that use and why,
// with tips and questions of its own, and a link that opens the designer
// with those options picked. Customer-facing words, so Spanish (Mexico);
// claims stay within what the materials page and the FAQ already promise.
// The photos are in src/lib/photos.ts (`PHOTOS.usos`). Pure.
import type { DigitalPreset } from "./configurator/preset";
import { digitalPresetQuery } from "./configurator/preset";
import type { LaserFormatId } from "./laser/formats";
import type { LaserPrint } from "./laser/pricing";
import type { FaqItem } from "./label-kinds";
import type { LabelKind } from "./site";

export type UseSlug =
  | "etiquetas-para-salsas"
  | "etiquetas-para-alimentos"
  | "etiquetas-para-congelador"
  | "etiquetas-para-cosmeticos"
  | "etiquetas-para-velas"
  | "etiquetas-para-botellas-y-frascos"
  | "etiquetas-para-codigos-de-barras"
  | "etiquetas-con-codigo-qr"
  | "etiquetas-para-regalos"
  | "etiquetas-para-oficina"
  | "etiquetas-de-precios"
  | "etiquetas-para-sobres";

interface UsePageBase {
  slug: UseSlug;
  /** The page's title and heading ("Etiquetas para salsas"). */
  name: string;
  /** Under the heading, and the search snippet (keep it under ~160 chars). */
  lead: string;
  /** What to keep in mind, in a few short sentences. */
  tips: string[];
  /** This use's own questions; the page adds the general ones after. */
  faq: FaqItem[];
}

export interface DigitalUsePage extends UsePageBase {
  kind: "digital";
  preset: Required<DigitalPreset>;
  /** Why each preset option suits this use. */
  why: { material: string; laminate: string; shape: string };
}

export interface LaserUsePage extends UsePageBase {
  kind: "laser";
  preset: { formatId: LaserFormatId; print: LaserPrint };
  why: { format: string; print: string };
}

export type UsePage = DigitalUsePage | LaserUsePage;

/** Every sheet carries the same design: what to do when each label differs. */
const SAME_DESIGN =
  "Todas las etiquetas de la hoja llevan el mismo diseño. Si cada una lleva un texto distinto, imprímelas tú: en la Tienda hay hojas en blanco del mismo tamaño, con su plantilla.";

export const USE_PAGES: readonly UsePage[] = [
  {
    slug: "etiquetas-para-salsas",
    kind: "digital",
    name: "Etiquetas para salsas",
    lead: "Etiquetas para salsas en BOPP con laminado: aguantan el aceite, el agua y el refri, en la forma y tamaño exactos de tu botella o frasco.",
    preset: { material: "bopp-white", laminate: "gloss", shape: "rounded" },
    why: {
      material:
        "Es plástico: aguanta el aceite y el agua. Si la salsa escurre, se limpia con un trapo húmedo.",
      laminate:
        "Protege la impresión del roce y hace que los colores se vean más vivos en el anaquel.",
      shape:
        "Las esquinas suaves se levantan menos al agarrar el frasco una y otra vez.",
    },
    tips: [
      "Mide la parte recta de tu botella o frasco: el alto sin la curva de arriba y el ancho que se ve de frente.",
      "Deja los ingredientes y el contenido neto a unos milímetros de la orilla: el corte puede variar un poco.",
      "Si la salsa va al refri después de abrirla, el BOPP con laminado lo aguanta.",
    ],
    faq: [
      {
        question: "¿La etiqueta aguanta si la salsa se derrama?",
        answer:
          "Sí, en BOPP blanco con laminado: aguanta el aceite y el agua, y se limpia con un trapo húmedo. El satín es papel, mejor para productos secos.",
      },
      {
        question: "¿Cuántas etiquetas puedo pedir?",
        answer:
          "Se imprimen por planilla. Al subir tu diseño ves cuántas caben en cada una y el precio de cada cantidad, antes de pagar.",
      },
    ],
  },
  {
    slug: "etiquetas-para-alimentos",
    kind: "digital",
    name: "Etiquetas para alimentos",
    lead: "Etiquetas para pan, galletas, café, dulces y conservas: en papel brillante para productos secos o en BOPP si se mojan o van al refri.",
    preset: { material: "satin-gloss", laminate: "none", shape: "rounded" },
    why: {
      material:
        "Papel con brillo, ideal para productos secos: bolsas, cajas, panadería y café. Si se moja o tiene grasa, elige BOPP blanco.",
      laminate:
        "Sin laminar es la opción más económica, y en productos secos no hace falta.",
      shape: "La forma más popular: se ve bien en bolsas, cajas y frascos.",
    },
    tips: [
      "Para algo que se moja, tiene grasa o va al refri, cambia a BOPP blanco con laminado al crear tu etiqueta.",
      "Para tapas y sellos de bolsa, un círculo de 1½ o 2 pulgadas.",
      "Si pones lote y caducidad a mano, usa una etiqueta aparte: abajo te decimos cuál.",
    ],
    faq: [
      {
        question: "¿Qué información debe llevar mi etiqueta?",
        answer:
          "Los alimentos empacados que se venden en México siguen la NOM-051 (denominación, contenido neto, ingredientes y, según el producto, sellos y tabla nutrimental). Nosotros imprimimos tu diseño tal como lo subes: revisa con tu asesor qué te aplica.",
      },
      {
        question: "¿Cómo pongo el lote y la caducidad?",
        answer:
          "Con las etiquetas en hoja carta y el diseño listo «Lote y caducidad»: son de papel y se llenan a mano con pluma.",
      },
    ],
  },
  {
    slug: "etiquetas-para-congelador",
    kind: "digital",
    name: "Etiquetas para refri y congelador",
    lead: "Etiquetas en BOPP con laminado que aguantan el refrigerador, el congelador y la humedad, para comida preparada, postres y productos fríos.",
    preset: { material: "bopp-white", laminate: "gloss", shape: "rectangle" },
    why: {
      material:
        "Es plástico: con la humedad del refri no se arruga ni se deshace como el papel.",
      laminate:
        "Protege la impresión de la humedad y del roce al sacar y meter el envase.",
      shape:
        "Aprovecha todo el espacio en tapas y costados de envases rectangulares.",
    },
    tips: [
      "Pega la etiqueta con el envase limpio, seco y a temperatura ambiente, antes de meterlo al refri: sobre un envase frío o húmedo no pega igual.",
      "En envases redondos, un círculo en la tapa se lee sin girar el envase.",
      "El satín es papel: para refri y congelador, BOPP con laminado.",
    ],
    faq: [
      {
        question: "¿Aguantan el congelador?",
        answer:
          "Sí: en BOPP blanco con laminado aguantan el refrigerador y el congelador. Pégalas antes de enfriar el envase, con la superficie limpia y seca.",
      },
      {
        question: "¿Sirve el satín brillante para el refri?",
        answer:
          "No te lo recomendamos: es papel, y la humedad lo maltrata. Para lo que va frío, BOPP con laminado.",
      },
    ],
  },
  {
    slug: "etiquetas-para-cosmeticos",
    kind: "digital",
    name: "Etiquetas para cosméticos",
    lead: "Etiquetas para cremas, aceites, jabones y maquillaje: en BOPP con laminado mate, que aguantan aceites y la humedad del baño.",
    preset: { material: "bopp-white", laminate: "matte", shape: "oval" },
    why: {
      material:
        "Es plástico: aguanta cremas, aceites y la humedad del baño sin despegarse ni mancharse.",
      laminate:
        "Sin brillo ni reflejos: un aspecto elegante, y protege la impresión del roce.",
      shape: "Una forma elegante para frascos, tarros y botellas.",
    },
    tips: [
      "Los ingredientes suelen ir en letra muy chica: no bajes de unos 6 puntos y sube tu diseño en PDF para que el texto salga nítido.",
      "Para tarros chicos, un círculo en la tapa y una etiqueta delgada al costado.",
      "Si tu frasco es de vidrio o plástico curvo, mide la parte recta para que la etiqueta no se arrugue.",
    ],
    faq: [
      {
        question: "¿Aguantan aceites y cremas?",
        answer:
          "Sí, en BOPP blanco: es plástico y aguanta aceites, cremas y agua. Con laminado, además, la impresión no se raya.",
      },
      {
        question: "¿Mate o brillante?",
        answer:
          "El laminado mate se ve elegante y sin reflejos; el brillante hace los colores más intensos. Los dos protegen igual: en el diseñador ves cómo queda cada uno.",
      },
      {
        question: "¿Qué información debe llevar?",
        answer:
          "Los cosméticos que se venden en México siguen la NOM-141 (nombre, contenido neto, ingredientes, modo de uso, entre otros). Imprimimos tu diseño tal como lo subes: revisa con tu asesor qué te aplica.",
      },
    ],
  },
  {
    slug: "etiquetas-para-velas",
    kind: "digital",
    name: "Etiquetas para velas",
    lead: "Etiquetas para velas aromáticas y veladoras: en BOPP con laminado mate, para el vaso o la tapa, en la forma que quieras.",
    preset: { material: "bopp-white", laminate: "matte", shape: "circle" },
    why: {
      material:
        "Las velas aromáticas sueltan aceites: el BOPP los aguanta sin mancharse.",
      laminate:
        "Sin brillo, combina con vasos de vidrio, ámbar o cerámica, y protege la impresión.",
      shape:
        "Un círculo para la tapa, o cámbialo a rectángulo u óvalo para el costado del vaso.",
    },
    tips: [
      "Pégala en el costado del vaso o en la tapa, lejos de la flama: nunca sobre la cera.",
      "Las advertencias de uso (no dejar encendida sin vigilar) caben en una segunda etiqueta chica en la base.",
      "En vasos curvos, mide la parte recta para que la etiqueta no se arrugue.",
    ],
    faq: [
      {
        question: "¿Aguantan el calor de la vela?",
        answer:
          "Pégalas lejos de la flama: en el costado del vaso, abajo, o en la tapa. Ninguna etiqueta adhesiva debe ir cerca del fuego.",
      },
      {
        question: "¿Puedo pedir la del frente y la de la tapa?",
        answer:
          "Sí: crea cada una por separado y las dos van en tu carrito, cada una con su forma y tamaño.",
      },
    ],
  },
  {
    slug: "etiquetas-para-botellas-y-frascos",
    kind: "digital",
    name: "Etiquetas para botellas y frascos",
    lead: "Etiquetas para botellas, frascos y tarros, del tamaño exacto que necesitas: al frente, en la tapa o alrededor de todo el envase.",
    preset: { material: "bopp-white", laminate: "gloss", shape: "rectangle" },
    why: {
      material:
        "Es plástico: aguanta agua, aceite y la humedad de la hielera o el refri.",
      laminate:
        "Colores más intensos y resistencia al roce, para envases que se agarran mucho.",
      shape:
        "Aprovecha todo el espacio, también en etiquetas que dan la vuelta al envase.",
    },
    tips: [
      "Para que dé la vuelta completa, mide el contorno con una cinta o un hilo y réstale unos 3 mm para que no se encime.",
      "El alto es el de la parte recta del envase, sin la curva de arriba ni la de abajo.",
      "Para la tapa, un círculo: créalo aparte y van las dos en tu carrito.",
    ],
    faq: [
      {
        question: "¿Pueden dar la vuelta completa a la botella?",
        answer:
          "Sí, mientras quepan en nuestra planilla de 11 × 17 pulgadas: hasta unas 9¾ × 15¾ pulgadas. Pon la medida en el diseñador y ves el precio al momento.",
      },
      {
        question: "¿Aguantan la hielera?",
        answer:
          "En BOPP blanco con laminado aguantan el agua, el refri y el congelador.",
      },
    ],
  },
  {
    slug: "etiquetas-para-codigos-de-barras",
    kind: "laser",
    name: "Etiquetas para códigos de barras",
    lead: "Etiquetas con tu código de barras, impresas en hojas carta precortadas. En blanco y negro, la opción más económica.",
    preset: { formatId: "30", print: "bw" },
    why: {
      format:
        "Cabe un código de barras con su número debajo y el nombre del producto.",
      print:
        "Los escáneres leen negro sobre blanco, y es la impresión más económica.",
    },
    tips: [
      "Sube el código en PDF o SVG: las barras salen nítidas a cualquier tamaño.",
      "Deja espacio en blanco a los lados del código: el escáner lo necesita para leerlo.",
      SAME_DESIGN,
    ],
    faq: [
      {
        question: "¿Ustedes hacen el código de barras?",
        answer:
          "No: el número te lo da GS1 México o tu sistema de punto de venta, y el código lo generas tú. Nosotros lo imprimimos tal como lo subes.",
      },
      {
        question: "¿Sirven para mi impresora de etiquetas?",
        answer:
          "Estas te llegan ya impresas en hoja carta. Si prefieres imprimirlas tú en rollo, en la Tienda hay impresoras de etiquetas y sus rollos.",
      },
    ],
  },
  {
    slug: "etiquetas-con-codigo-qr",
    kind: "laser",
    name: "Etiquetas con código QR",
    lead: "Etiquetas con tu código QR para menús, redes sociales, pagos o tu catálogo, impresas en hojas carta precortadas.",
    preset: { formatId: "50", print: "bw" },
    why: {
      format:
        "Cabe un QR de una pulgada (2.5 cm), fácil de leer con cualquier celular.",
      print:
        "Negro sobre blanco se lee mejor y es lo más económico; también puedes pedirlas a color.",
    },
    tips: [
      "Que el QR mida al menos 2 cm por lado.",
      "Oscuro sobre fondo claro, sin imágenes encima: así lo lee cualquier celular.",
      "Escanéalo con tu celular antes de subirlo. Si lo vas a pegar en muchos productos, usa un enlace que puedas cambiar después.",
    ],
    faq: [
      {
        question: "¿Qué tamaño debe tener el QR?",
        answer:
          "Al menos 2 cm por lado. En las de 1½ × 1 pulgadas cabe uno de 2.5 cm con espacio alrededor.",
      },
      {
        question: "¿Lo puedo poner a color?",
        answer:
          "Sí, mientras el QR sea oscuro sobre un fondo claro. Elige «A color» en el diseñador.",
      },
    ],
  },
  {
    slug: "etiquetas-para-regalos",
    kind: "laser",
    name: "Etiquetas para regalos",
    lead: "Etiquetas para regalos «De: / Para:», cumpleaños, Navidad, bodas y fiestas, con diseños listos o el tuyo, a todo color.",
    preset: { formatId: "30", print: "color" },
    why: {
      format:
        "Espacio para escribir «De:» y «Para:» a mano, y del tamaño justo para una bolsa de regalo.",
      print: "A todo color, para que luzcan en el regalo.",
    },
    tips: [
      "¿No tienes diseño? En el diseñador hay diseños listos: De / Para, Feliz cumpleaños, Feliz Navidad, Con cariño, Boda y más.",
      "Son de papel: escribe sobre ellas con pluma o plumón.",
      "Para cajas y bolsas grandes, la de 2 por hoja (8½ × 5½ pulgadas).",
    ],
    faq: [
      {
        question: "¿Puedo escribir sobre ellas?",
        answer: "Sí: son de papel, y se escribe bien con pluma o plumón.",
      },
      {
        question: "¿Tienen diseños de temporada?",
        answer:
          "Sí: Feliz Navidad, Feliz cumpleaños, Día de las madres, Boda, Bautizo y más, listos para usar. Elige uno y ves cómo queda en la hoja.",
      },
    ],
  },
  {
    slug: "etiquetas-para-oficina",
    kind: "laser",
    name: "Etiquetas para oficina y archivo",
    lead: "Etiquetas para carpetas, cajas de archivo, cajones y útiles escolares, impresas en hojas carta precortadas.",
    preset: { formatId: "80", print: "bw" },
    why: {
      format:
        "Delgada: justo para pestañas de carpetas, cajas de archivo y cajones.",
      print: "En blanco y negro, la opción más económica.",
    },
    tips: [
      "Con el diseño listo «Nombre» («Este es de:», nombre y grado) las llenas a mano: ideal para útiles escolares.",
      SAME_DESIGN,
      "Para cajas grandes, la de 2⅝ × 1 pulgadas (30 por hoja) deja más espacio para escribir.",
    ],
    faq: [
      {
        question: "¿Puedo imprimir un nombre distinto en cada una?",
        answer:
          "En una misma hoja todas llevan el mismo diseño. Para nombres distintos, deja un espacio para escribir a mano, o compra hojas en blanco en la Tienda e imprímelas tú con la plantilla.",
      },
      {
        question: "¿Se puede escribir sobre ellas?",
        answer: "Sí: son de papel, y se escribe bien con pluma o plumón.",
      },
    ],
  },
  {
    slug: "etiquetas-de-precios",
    kind: "laser",
    name: "Etiquetas de precios",
    lead: "Etiquetas chicas para precios, impresas o para llenar a mano, en hojas carta precortadas. En blanco y negro, la opción más económica.",
    preset: { formatId: "84", print: "bw" },
    why: {
      format:
        "Chica: se pega en el producto sin tapar su empaque. 84 por hoja.",
      print: "En blanco y negro, la opción más económica.",
    },
    tips: [
      "Con el diseño listo «Precio» escribes el precio a mano, y sirven para todos tus productos.",
      "Si quieres el precio impreso, crea una etiqueta por precio: cada una va en tu carrito por separado.",
      "Para precio y nombre del producto, la de 1½ × 1 pulgadas (50 por hoja).",
    ],
    faq: [
      {
        question: "¿Puedo poner precios distintos?",
        answer:
          "En una misma hoja todas llevan el mismo diseño. Usa el diseño «Precio» para escribirlo a mano, o crea una etiqueta por cada precio.",
      },
      {
        question: "¿Las puedo pedir a color?",
        answer:
          "Sí: elige «A color» en el diseñador. En blanco y negro salen más económicas.",
      },
    ],
  },
  {
    slug: "etiquetas-para-sobres",
    kind: "laser",
    name: "Etiquetas para sobres",
    lead: "Etiquetas con tu remitente para sobres, cajas y paquetes, con tu logo, en hojas carta precortadas.",
    preset: { formatId: "30", print: "color" },
    why: {
      format:
        "El tamaño clásico de etiqueta para sobre: cabe nombre, dirección y tu logo.",
      print: "A color, para que tu logo se vea como es.",
    },
    tips: [
      "Ideales para tu remitente: tu nombre o tu negocio y tu dirección, igual en todas.",
      "Para destinatarios distintos, compra hojas en blanco de 30 por hoja en la Tienda e imprímelas tú con la plantilla.",
      "En blanco y negro salen más económicas: cámbialo en el diseñador.",
    ],
    faq: [
      {
        question: "¿Puedo imprimir una dirección distinta en cada una?",
        answer:
          "En una misma hoja todas llevan el mismo diseño, ideal para tu remitente. Para destinatarios distintos, imprímelas tú con hojas en blanco de la Tienda.",
      },
      {
        question: "¿Sirven para paquetes?",
        answer:
          "Sí, para el remitente o tu logo. Para la guía de envío de la paquetería, la Tienda tiene una impresora de etiquetas.",
      },
    ],
  },
];

export function findUsePage(slug: string): UsePage | undefined {
  return USE_PAGES.find((p) => p.slug === slug);
}

export const usoHref = (slug: UseSlug) => `/${slug}`;

/** The designer, opened with the page's options. */
export function designerHrefFor(page: UsePage): string {
  if (page.kind === "digital")
    return `/etiquetas-para-productos?${digitalPresetQuery(page.preset)}`;
  const query = new URLSearchParams({
    formato: page.preset.formatId,
    impresion: page.preset.print === "color" ? "color" : "bn",
  });
  return `/etiquetas-en-hoja?${query}`;
}

export function pagesOfKind(kind: LabelKind): UsePage[] {
  return USE_PAGES.filter((p) => p.kind === kind);
}

/** The home FAQ's answers every use page repeats after its own. */
export const GENERAL_QUESTIONS = [
  "¿Qué archivo subo?",
  "¿Cuánto tardan?",
  "¿Hacen envíos?",
] as const;

/** A use page's questions: its own, then the general ones. */
export function pageFaq(page: UsePage, homeFaq: FaqItem[]): FaqItem[] {
  return [
    ...page.faq,
    ...homeFaq.filter((item) =>
      (GENERAL_QUESTIONS as readonly string[]).includes(item.question),
    ),
  ];
}
