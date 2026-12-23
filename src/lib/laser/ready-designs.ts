// Ready-made designs for laser labels ("Usa un diseño listo"): gift tags,
// thank-you labels, school name labels… Each is a list of simple shapes
// (text, lines to write on, small icons) laid out for the label's own size,
// drawn as an SVG thumbnail in the picker (ready-design-svg.ts) and as a
// PDF at the exact label size when picked (ready-design-pdf.ts). The PDF
// goes through the designer like any uploaded design. Pure.
import { LASER_FORMATS, type LaserFormatId } from "./formats";

/** Inches, origin top-left, y down. */
export type ReadyFont = "sans" | "sansBold" | "serifItalic";

export type ReadyElement =
  | {
      kind: "text";
      text: string;
      /** Left, center or right edge at x; y is the baseline. */
      x: number;
      y: number;
      align: "left" | "center" | "right";
      size: number;
      font: ReadyFont;
      color: string;
      /** Never wider than this (the PDF shrinks it if a font runs wide). */
      maxWidth: number;
    }
  | {
      kind: "line";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      width: number;
      color: string;
      /** Dashed: dash and gap length, inches. */
      dash?: number;
    }
  | {
      /** An icon path drawn in a 1 × 1 box, scaled to `size` at x, y. */
      kind: "icon";
      d: string;
      x: number;
      y: number;
      size: number;
      fill?: string;
      stroke?: string;
      /** In the icon's 1 × 1 units. */
      strokeWidth?: number;
    };

export interface ReadyDrawing {
  widthIn: number;
  heightIn: number;
  elements: ReadyElement[];
}

export interface ReadyDesign {
  id: string;
  name: string;
  /** The formats its layout suits, best first. */
  formats: readonly LaserFormatId[];
  draw: (widthIn: number, heightIn: number) => ReadyDrawing;
}

// Colors: the brand's navy and blue, plus a few festive ones. All read in
// black and white too (they're mid to dark).
const NAVY = "#1d438c";
const INK = "#101621";
const RED = "#c8372d";
const GREEN = "#2e7d4f";
const GOLD = "#c98a12";
const PINK = "#c74a86";
const LINE = "#5c6471";

/**
 * A safe estimate of a text's width in ems (wider than the real font, so a
 * fitted text never overflows; ready-designs.test.ts checks with the real
 * metrics).
 */
const EM: Record<Exclude<ReadyFont, "serifItalic">, number> = {
  sans: 0.56,
  sansBold: 0.62,
};

/**
 * Times Italic varies too much for one average ("m" is 0.72 em, "l" 0.28):
 * each letter at or above its real width, so wide words ("mamá") fit and
 * narrow ones ("Con cariño") aren't shrunk for nothing.
 */
function serifItalicEms(text: string): number {
  let ems = 0;
  for (const ch of text) {
    if (ch === "m") ems += 0.73;
    else if (ch === "w") ems += 0.68;
    else if ("fijlt ,.:;'".includes(ch)) ems += 0.3;
    else if ("rs".includes(ch)) ems += 0.4;
    else if (ch !== ch.toLowerCase())
      ems += 0.84; // capitals (M, W: 0.83)
    else ems += 0.51; // other letters, accents, ¡!
  }
  return ems;
}

/** The text's width in ems, never less than the real font's. */
const ems = (text: string, font: ReadyFont) =>
  font === "serifItalic" ? serifItalicEms(text) : text.length * EM[font];

export const estimateWidth = (text: string, size: number, font: ReadyFont) =>
  ems(text, font) * size;

/** The largest size up to `max` at which `text` fits `width`. */
const fit = (text: string, max: number, width: number, font: ReadyFont) =>
  Math.min(max, width / ems(text, font));

// Icons in a 1 × 1 box, y down.
/** A circle as a path (center x, y and radius, in the 1 × 1 box). */
const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y} A${r} ${r} 0 1 0 ${x + r} ${y} A${r} ${r} 0 1 0 ${x - r} ${y} Z`;

export const ICONS = {
  // Five petals around a center (the center drawn on top as icon2).
  flower: [0, 72, 144, 216, 288]
    .map((deg) => {
      const a = ((deg - 90) * Math.PI) / 180;
      return circle(0.5 + 0.27 * Math.cos(a), 0.5 + 0.27 * Math.sin(a), 0.21);
    })
    .join(" "),
  flowerCenter: circle(0.5, 0.5, 0.14),
  rings: `${circle(0.36, 0.55, 0.26)} ${circle(0.64, 0.55, 0.26)}`,
  ringStone: "M0.64 0.14 L0.72 0.22 L0.64 0.3 L0.56 0.22 Z",
  cross:
    "M0.42 0.04 H0.58 V0.3 H0.84 V0.46 H0.58 V0.96 H0.42 V0.46 H0.16 V0.3 H0.42 Z",
  priceTag: "M0.04 0.5 L0.5 0.04 H0.96 V0.5 L0.5 0.96 Z",
  priceTagHole: circle(0.76, 0.24, 0.08),
  calendar: "M0.08 0.16 H0.92 V0.94 H0.08 Z",
  calendarTop:
    "M0.08 0.16 H0.92 V0.36 H0.08 Z M0.26 0.06 H0.36 V0.24 H0.26 Z M0.64 0.06 H0.74 V0.24 H0.64 Z",
  heart:
    "M0.5 0.92 C0.2 0.72 0 0.52 0 0.3 C0 0.12 0.14 0 0.3 0 C0.4 0 0.47 0.06 0.5 0.14 C0.53 0.06 0.6 0 0.7 0 C0.86 0 1 0.12 1 0.3 C1 0.52 0.8 0.72 0.5 0.92 Z",
  gift: "M0.1 0.42 H0.9 V0.96 H0.1 Z M0.04 0.26 H0.96 V0.42 H0.04 Z",
  giftRibbon:
    "M0.44 0.26 H0.56 V0.96 H0.44 Z M0.5 0.26 C0.35 0.02 0.12 0.08 0.2 0.2 C0.26 0.28 0.42 0.27 0.5 0.26 Z M0.5 0.26 C0.65 0.02 0.88 0.08 0.8 0.2 C0.74 0.28 0.58 0.27 0.5 0.26 Z",
  star: "M0.5 0 L0.62 0.36 L1 0.36 L0.69 0.58 L0.81 0.95 L0.5 0.72 L0.19 0.95 L0.31 0.58 L0 0.36 L0.38 0.36 Z",
  balloon:
    "M0.5 0 C0.76 0 0.92 0.2 0.92 0.42 C0.92 0.64 0.7 0.8 0.5 0.8 C0.3 0.8 0.08 0.64 0.08 0.42 C0.08 0.2 0.24 0 0.5 0 Z M0.44 0.8 H0.56 L0.5 0.86 Z",
  balloonString: "M0.5 0.86 C0.42 0.92 0.58 0.95 0.5 1",
  snowflake:
    "M0.5 0.02 V0.98 M0.08 0.26 L0.92 0.74 M0.08 0.74 L0.92 0.26 M0.4 0.08 L0.5 0.18 L0.6 0.08 M0.4 0.92 L0.5 0.82 L0.6 0.92",
  glass:
    "M0.27 0.02 H0.73 C0.75 0.34 0.63 0.5 0.54 0.52 V0.84 H0.7 V0.96 H0.3 V0.84 H0.46 V0.52 C0.37 0.5 0.25 0.34 0.27 0.02 Z",
  glassCrack: "M0.5 0.06 L0.42 0.2 L0.55 0.27 L0.46 0.4",
  arrowUp: "M0.5 0 L0.92 0.42 H0.66 V1 H0.34 V0.42 H0.08 Z",
  pencil:
    "M0.08 0.78 L0.62 0.24 L0.78 0.4 L0.24 0.94 L0.04 0.98 Z M0.67 0.19 L0.76 0.1 C0.8 0.06 0.86 0.06 0.9 0.1 C0.94 0.14 0.94 0.2 0.9 0.24 L0.83 0.33 Z",
} as const;

interface Ink {
  color: string;
  icon: string;
  iconFill: string;
  /** A second icon layer (ribbons, cracks, strings). */
  icon2?: { d: string; fill?: string; stroke?: string; strokeWidth?: number };
}

/** Space kept clear of the label's edge (the printer can shift ~1 mm). */
const inset = (w: number, h: number) => Math.max(0.09, Math.min(w, h) * 0.07);

function iconAt(ink: Ink, x: number, y: number, size: number): ReadyElement[] {
  const els: ReadyElement[] = [
    { kind: "icon", d: ink.icon, x, y, size, fill: ink.iconFill },
  ];
  if (ink.icon2) els.push({ kind: "icon", x, y, size, ...ink.icon2 });
  return els;
}

/** "Para:" followed by a line to write on, from x to right, baseline y. */
function writeLine(
  label: string,
  x: number,
  right: number,
  y: number,
  size: number,
): ReadyElement[] {
  const labelW = estimateWidth(label, size, "sans");
  return [
    {
      kind: "text",
      text: label,
      x,
      y,
      align: "left",
      size,
      font: "sans",
      color: INK,
      maxWidth: labelW,
    },
    {
      kind: "line",
      x1: x + labelW + size * 0.25,
      y1: y + size * 0.08,
      x2: right,
      y2: y + size * 0.08,
      width: Math.max(0.006, size * 0.05),
      color: LINE,
    },
  ];
}

/** A dashed "stitched" border, inset `at` from the edge. */
function stitches(w: number, h: number, at: number): ReadyElement[] {
  const width = Math.max(0.01, Math.min(w, h) * 0.02);
  const dash = Math.max(0.04, Math.min(w, h) * 0.05);
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    ({ kind: "line", x1, y1, x2, y2, width, color: GOLD, dash }) as const;
  return [
    line(at, at, w - at, at),
    line(w - at, at, w - at, h - at),
    line(w - at, h - at, at, h - at),
    line(at, h - at, at, at),
  ];
}

/**
 * The shared layout: an icon, a title (one or two lines), an optional
 * subtitle and lines to write on, centered as one group. Wide labels put
 * the icon at the left; the rest stack it on top.
 */
function compose(
  w: number,
  h: number,
  opts: {
    /** The title in one or two lines. */
    title: string[];
    /** The title on one line, for very wide labels (1.75 × 0.5). */
    titleOneLine?: string;
    titleFont?: ReadyFont;
    ink: Ink;
    /** Lines to write on ("De:", "Para:"), dropped on short labels. */
    lines?: string[];
    /** On short labels instead (no title then): ["Nombre:"]. */
    shortLines?: string[];
    /** Text under the title ("Manéjese con cuidado"), dropped on short labels. */
    subtitle?: string;
    /** A dashed border, like stitches. */
    stitched?: boolean;
  },
): ReadyDrawing {
  const edge = inset(w, h);
  const els: ReadyElement[] = opts.stitched ? stitches(w, h, edge) : [];
  const m = opts.stitched ? edge * 1.9 : edge;
  const titleFont = opts.titleFont ?? "sansBold";
  const ratio = w / h;
  const wide = ratio >= 2.2;
  // Short labels (under 0.9 in) have no room for lines to write on, unless
  // the design has a short form; very short ones (0.5 in) drop the icon.
  const short = h < 0.9;
  const lines = short ? (opts.shortLines ?? []) : (opts.lines ?? []);
  const title =
    short && opts.shortLines
      ? []
      : ratio >= 3 && opts.titleOneLine
        ? [opts.titleOneLine]
        : opts.title;
  const subtitle = short ? undefined : opts.subtitle;
  const showIcon = h >= 0.6;

  const top = m;
  const bottom = h - m;
  const availH = bottom - top;
  let left = m;
  const right = w - m;
  let iconSize = 0;
  if (wide && showIcon) {
    iconSize = availH * 0.72;
    els.push(
      ...iconAt(opts.ink, left, top + (availH - iconSize) / 2, iconSize),
    );
    left += iconSize + edge * 1.2;
  } else if (showIcon) {
    // On top: a share of the height, smaller when a title and lines both
    // need room.
    iconSize = availH * (lines.length && title.length ? 0.22 : 0.3);
  }
  const stacked = !wide && iconSize > 0;
  const gap = stacked ? availH * 0.06 : 0;
  // Beside an icon the text starts after it; with no icon it's centered
  // (very short labels like 1.75 × 0.5 drop the icon).
  const besideIcon = wide && showIcon;
  const centerX = besideIcon ? left : w / 2;
  const align = besideIcon ? "left" : "center";
  const width = right - left;

  // Vertical budget: title lines weigh 1.4, subtitle 0.75, writing lines
  // 1.15, in what's left under a stacked icon.
  const textH = availH - (stacked ? iconSize + gap : 0);
  const rows = title.length * 1.4 + (subtitle ? 0.75 : 0) + lines.length * 1.15;
  const unit = textH / rows;
  const titleSize = title.length
    ? Math.min(...title.map((t) => fit(t, unit * 1.05, width, titleFont)))
    : 0;
  // Writing lines share one text size (the longest label decides); with no
  // title they're the whole design, so they get more room. Each row is as
  // tall as its text needs, so a single line doesn't sink to the bottom.
  const lineSize = lines.length
    ? Math.min(
        ...lines.map((l) =>
          title.length
            ? fit(l, unit * 0.5, width * 0.35, "sans")
            : fit(l, unit * 0.62, width * 0.5, "sans"),
        ),
      )
    : 0;
  const lineRow = Math.min(unit * 1.15, lineSize * 2.4);
  const blockH =
    title.length * titleSize * 1.25 +
    (subtitle ? unit * 0.75 : 0) +
    lines.length * lineRow;
  // The icon and the text as one group, centered: no gap opens between
  // them when the title is narrower than the room for it.
  const groupH = (stacked ? iconSize + gap : 0) + blockH;
  let y = top + Math.max(0, (availH - groupH) / 2);
  if (stacked) {
    els.push(...iconAt(opts.ink, (w - iconSize) / 2, y, iconSize));
    y += iconSize + gap;
  }
  for (const t of title) {
    y += titleSize * 1.05;
    els.push({
      kind: "text",
      text: t,
      x: centerX,
      y,
      align,
      size: titleSize,
      font: titleFont,
      color: opts.ink.color,
      maxWidth: width,
    });
    y += titleSize * 0.2;
  }
  if (subtitle) {
    const size = fit(subtitle, unit * 0.5, width, "sans");
    y += unit * 0.62;
    els.push({
      kind: "text",
      text: subtitle,
      x: centerX,
      y,
      align,
      size,
      font: "sans",
      color: INK,
      maxWidth: width,
    });
  }
  for (const label of lines) {
    y += lineRow;
    els.push(...writeLine(label, left, right, y - lineRow * 0.2, lineSize));
  }
  return { widthIn: w, heightIn: h, elements: els };
}

export const READY_DESIGNS: readonly ReadyDesign[] = [
  {
    id: "para-de",
    name: "De / Para",
    // 84 (0.75 in) is too short for the lines.
    formats: ["30", "50"],
    draw: (w, h) =>
      compose(w, h, {
        // Just the gift and the lines to write on.
        title: [],
        ink: {
          color: NAVY,
          icon: ICONS.gift,
          iconFill: NAVY,
          icon2: { d: ICONS.giftRibbon, fill: RED },
        },
        lines: ["De:", "Para:"],
      }),
  },
  {
    id: "feliz-cumpleanos",
    name: "Feliz cumpleaños",
    formats: ["30", "50", "84", "2"],
    draw: (w, h) =>
      compose(w, h, {
        title: ["¡Feliz", "cumpleaños!"],
        ink: {
          color: PINK,
          icon: ICONS.balloon,
          iconFill: PINK,
          icon2: { d: ICONS.balloonString, stroke: INK, strokeWidth: 0.03 },
        },
        lines: h >= 2 ? ["De:", "Para:"] : [],
      }),
  },
  {
    id: "feliz-navidad",
    name: "Feliz Navidad",
    formats: ["30", "50", "84", "2"],
    draw: (w, h) =>
      compose(w, h, {
        title: ["Feliz Navidad"],
        ink: {
          color: RED,
          icon: ICONS.snowflake,
          iconFill: "none",
          icon2: { d: ICONS.snowflake, stroke: GREEN, strokeWidth: 0.07 },
        },
        lines: ["De:", "Para:"],
      }),
  },
  {
    id: "gracias",
    name: "Gracias por tu compra",
    formats: ["30", "50", "80", "84"],
    draw: (w, h) =>
      compose(w, h, {
        title: ["¡Gracias por", "tu compra!"],
        titleOneLine: "¡Gracias por tu compra!",
        ink: { color: NAVY, icon: ICONS.heart, iconFill: RED },
      }),
  },
  {
    id: "hecho-a-mano",
    name: "Hecho a mano",
    formats: ["30", "50", "80", "84"],
    draw: (w, h) =>
      compose(w, h, {
        title: ["Hecho a mano"],
        subtitle: "con mucho cariño",
        stitched: true,
        ink: {
          color: INK,
          icon: ICONS.heart,
          iconFill: "none",
          icon2: { d: ICONS.heart, stroke: GOLD, strokeWidth: 0.09 },
        },
      }),
  },
  {
    id: "fragil",
    name: "Frágil",
    formats: ["30", "2", "1"],
    draw: (w, h) =>
      compose(w, h, {
        title: ["FRÁGIL"],
        subtitle: "Manéjese con cuidado",
        ink: {
          color: RED,
          icon: ICONS.glass,
          iconFill: RED,
          icon2: { d: ICONS.glassCrack, stroke: "#ffffff", strokeWidth: 0.04 },
        },
      }),
  },
  {
    id: "nombre-escolar",
    name: "Nombre (útiles escolares)",
    formats: ["30", "50", "80"],
    draw: (w, h) =>
      compose(w, h, {
        title: ["Este es de:"],
        titleFont: "sansBold",
        ink: { color: NAVY, icon: ICONS.pencil, iconFill: GOLD },
        lines: ["Nombre:", "Grado:"],
        // Pencil-size labels (1.75 × 0.5): just the name.
        shortLines: ["Nombre:"],
      }),
  },
  {
    id: "con-carino",
    name: "Con cariño",
    formats: ["30", "50", "84"],
    draw: (w, h) =>
      compose(w, h, {
        title: ["Con cariño"],
        titleFont: "serifItalic",
        ink: { color: PINK, icon: ICONS.heart, iconFill: PINK },
        lines: ["De:"],
      }),
  },
  {
    id: "dia-de-las-madres",
    name: "Día de las madres",
    formats: ["30", "50", "84", "2"],
    draw: (w, h) =>
      compose(w, h, {
        title: ["Feliz día", "mamá"],
        titleOneLine: "Feliz día, mamá",
        titleFont: "serifItalic",
        ink: {
          color: PINK,
          icon: ICONS.flower,
          iconFill: PINK,
          icon2: { d: ICONS.flowerCenter, fill: GOLD },
        },
        lines: ["De:"],
      }),
  },
  {
    id: "boda",
    name: "Boda",
    formats: ["30", "50", "84", "2"],
    draw: (w, h) =>
      compose(w, h, {
        title: ["¡Gracias por", "acompañarnos!"],
        titleFont: "serifItalic",
        ink: {
          color: INK,
          icon: ICONS.rings,
          iconFill: "none",
          icon2: { d: ICONS.rings, stroke: GOLD, strokeWidth: 0.07 },
        },
      }),
  },
  {
    id: "bautizo",
    name: "Bautizo",
    formats: ["30", "50", "2"],
    draw: (w, h) =>
      compose(w, h, {
        title: ["Mi bautizo"],
        titleFont: "serifItalic",
        ink: { color: NAVY, icon: ICONS.cross, iconFill: GOLD },
        lines: ["Nombre:", "Fecha:"],
      }),
  },
  {
    id: "precio",
    name: "Precio",
    formats: ["30", "50", "80", "84"],
    draw: (w, h) =>
      compose(w, h, {
        // Just the price to write; the tag says what it is.
        title: [],
        ink: {
          color: NAVY,
          icon: ICONS.priceTag,
          iconFill: NAVY,
          icon2: { d: ICONS.priceTagHole, fill: "#ffffff" },
        },
        lines: ["Precio: $"],
        shortLines: ["Precio: $"],
      }),
  },
  {
    id: "lote-caducidad",
    name: "Lote y caducidad",
    formats: ["30", "50", "80"],
    draw: (w, h) =>
      compose(w, h, {
        title: [],
        ink: {
          color: INK,
          // The filled header and rings, then the page outlined.
          icon: ICONS.calendarTop,
          iconFill: NAVY,
          icon2: { d: ICONS.calendar, stroke: NAVY, strokeWidth: 0.07 },
        },
        lines: ["Lote:", "Caducidad:"],
        // Pencil-size labels: one line for both.
        shortLines: ["Lote / Cad.:"],
      }),
  },
];

/** The label size of a format (the base sizes; Ajustes only moves them). */
export function formatSize(id: LaserFormatId): { w: number; h: number } {
  const f = LASER_FORMATS.find((x) => x.id === id);
  if (!f) throw new Error(`Unknown laser format: ${id}`);
  return { w: f.labelWidthIn, h: f.labelHeightIn };
}

export function readyDesign(id: string): ReadyDesign | undefined {
  return READY_DESIGNS.find((d) => d.id === id);
}

/** A design drawn for a format (its own size). */
export function drawReady(design: ReadyDesign, formatId: LaserFormatId) {
  const { w, h } = formatSize(formatId);
  return design.draw(w, h);
}

/** The format a design is drawn in: the current one if it suits, else its first. */
export const readyFormatFor = (
  design: ReadyDesign,
  current: LaserFormatId,
): LaserFormatId =>
  design.formats.includes(current) ? current : design.formats[0];

/** "Feliz Navidad (EtiquetaYa).pdf": the file name the cart shows. */
export const readyFileName = (design: ReadyDesign) =>
  `${design.name.replace(/[/\\]/g, "-")} (EtiquetaYa).pdf`;
