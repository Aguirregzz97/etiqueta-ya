// Candidate site palettes for the dev-only theme lab. Each overrides the
// shadcn tokens in globals.css (plus our brand tokens) for light and dark.
// Once the owner picks one, its values move into globals.css and this file
// and <ThemeLab> are deleted.

type Tokens = Record<string, string>;

export interface Palette {
  id: string;
  name: string;
  description: string;
  /** Swatch colours for the picker (accent, neutral). */
  swatch: [string, string];
  light: Tokens;
  dark: Tokens;
}

/** Shared shape: tinted neutrals + accent. `h` = neutral hue, `c` = neutral chroma. */
function neutrals(h: number, c: number): { light: Tokens; dark: Tokens } {
  const n = (l: number, k = 1) => `oklch(${l} ${(c * k).toFixed(4)} ${h})`;
  return {
    light: {
      background: n(0.99, 0.5),
      foreground: n(0.2, 2),
      card: "oklch(1 0 0)",
      "card-foreground": n(0.2, 2),
      popover: "oklch(1 0 0)",
      "popover-foreground": n(0.2, 2),
      primary: n(0.24, 2),
      "primary-foreground": n(0.985, 0.5),
      secondary: n(0.96),
      "secondary-foreground": n(0.24, 2),
      muted: n(0.96),
      "muted-foreground": n(0.52, 2),
      accent: n(0.95, 1.5),
      "accent-foreground": n(0.24, 2),
      border: n(0.91),
      input: n(0.91),
    },
    dark: {
      // Charcoal, not black: background ~0.2, cards one step lighter.
      background: n(0.2, 1.5),
      foreground: n(0.96, 0.5),
      card: n(0.24, 1.5),
      "card-foreground": n(0.96, 0.5),
      popover: n(0.25, 1.5),
      "popover-foreground": n(0.96, 0.5),
      primary: n(0.94, 0.5),
      "primary-foreground": n(0.22, 1.5),
      secondary: n(0.29, 1.5),
      "secondary-foreground": n(0.96, 0.5),
      muted: n(0.29, 1.5),
      "muted-foreground": n(0.72, 1.5),
      accent: n(0.31, 2),
      "accent-foreground": n(0.96, 0.5),
      border: "oklch(1 0 0 / 11%)",
      input: "oklch(1 0 0 / 15%)",
    },
  };
}

function palette(
  base: Omit<Palette, "light" | "dark">,
  neutral: { light: Tokens; dark: Tokens },
  light: Tokens,
  dark: Tokens,
): Palette {
  return {
    ...base,
    light: { ...neutral.light, ...light },
    dark: { ...neutral.dark, ...dark },
  };
}

export const PALETTES: readonly Palette[] = [
  {
    id: "actual",
    name: "Actual",
    description: "Lo que hay hoy: grises neutros, acento naranja.",
    swatch: ["oklch(0.72 0.18 42)", "oklch(0.145 0 0)"],
    light: {},
    dark: {},
  },
  palette(
    {
      id: "calido",
      name: "A · Cálido",
      description: "Naranja coral con grises cálidos (stone).",
      swatch: ["oklch(0.7 0.18 42)", "oklch(0.24 0.02 55)"],
    },
    neutrals(60, 0.01),
    {
      ring: "oklch(0.72 0.12 45)",
      brand: "oklch(0.7 0.18 42)",
      "brand-2": "oklch(0.84 0.14 80)",
      "brand-ink": "oklch(0.53 0.17 40)",
    },
    {
      ring: "oklch(0.65 0.14 45)",
      brand: "oklch(0.74 0.16 45)",
      "brand-2": "oklch(0.83 0.13 80)",
      "brand-ink": "oklch(0.78 0.14 50)",
    },
  ),
  palette(
    {
      id: "confianza",
      name: "B · Confianza",
      description: "Azul índigo con grises fríos (slate). Botones en azul.",
      swatch: ["oklch(0.55 0.2 265)", "oklch(0.24 0.03 260)"],
    },
    neutrals(258, 0.012),
    {
      primary: "oklch(0.5 0.2 265)",
      "primary-foreground": "oklch(0.99 0 0)",
      ring: "oklch(0.6 0.16 265)",
      brand: "oklch(0.58 0.2 265)",
      "brand-2": "oklch(0.74 0.13 225)",
      "brand-ink": "oklch(0.48 0.2 265)",
    },
    {
      primary: "oklch(0.66 0.17 265)",
      "primary-foreground": "oklch(0.99 0 0)",
      ring: "oklch(0.62 0.15 265)",
      brand: "oklch(0.7 0.15 265)",
      "brand-2": "oklch(0.78 0.11 225)",
      "brand-ink": "oklch(0.78 0.12 265)",
    },
  ),
  palette(
    {
      id: "fresco",
      name: "C · Fresco",
      description: "Verde esmeralda con grises neutros (zinc).",
      swatch: ["oklch(0.62 0.15 160)", "oklch(0.24 0.01 170)"],
    },
    neutrals(170, 0.006),
    {
      ring: "oklch(0.65 0.12 160)",
      brand: "oklch(0.63 0.15 160)",
      "brand-2": "oklch(0.84 0.14 125)",
      "brand-ink": "oklch(0.47 0.12 160)",
    },
    {
      ring: "oklch(0.62 0.12 160)",
      brand: "oklch(0.72 0.15 160)",
      "brand-2": "oklch(0.85 0.13 125)",
      "brand-ink": "oklch(0.8 0.13 160)",
    },
  ),
  palette(
    {
      id: "imprenta",
      name: "D · Imprenta",
      description: "Magenta y cian, guiño a las tintas CMYK.",
      swatch: ["oklch(0.6 0.24 350)", "oklch(0.24 0.01 330)"],
    },
    neutrals(330, 0.006),
    {
      ring: "oklch(0.62 0.18 350)",
      brand: "oklch(0.6 0.24 350)",
      "brand-2": "oklch(0.78 0.13 215)",
      "brand-ink": "oklch(0.5 0.22 350)",
    },
    {
      ring: "oklch(0.62 0.18 350)",
      brand: "oklch(0.7 0.2 350)",
      "brand-2": "oklch(0.8 0.12 215)",
      "brand-ink": "oklch(0.78 0.16 350)",
    },
  ),
];

const decls = (tokens: Tokens) =>
  Object.entries(tokens)
    .map(([k, v]) => `--${k}: ${v};`)
    .join(" ");

/** CSS for every palette, scoped to <html data-palette="…">. */
export function paletteCss(): string {
  return PALETTES.filter((p) => Object.keys(p.light).length > 0)
    .map(
      (p) =>
        `html[data-palette="${p.id}"]:not(.dark) { ${decls(p.light)} }\n` +
        `html.dark[data-palette="${p.id}"] { ${decls(p.dark)} }`,
    )
    .join("\n");
}
