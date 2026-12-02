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

// Grouped by family: warm (A–C), blue (D–F), green (G–H), red (I–K), then
// the shipped theme for comparison.
export const PALETTES: readonly Palette[] = [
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
      id: "terracota",
      name: "B · Terracota",
      description:
        "Barro cocido con grises arena. Más sobrio y artesanal que el coral.",
      swatch: ["oklch(0.6 0.14 38)", "oklch(0.25 0.02 60)"],
    },
    neutrals(70, 0.014),
    {
      primary: "oklch(0.3 0.03 50)",
      ring: "oklch(0.66 0.1 38)",
      brand: "oklch(0.6 0.14 38)",
      "brand-2": "oklch(0.8 0.08 75)",
      "brand-ink": "oklch(0.5 0.13 36)",
    },
    {
      ring: "oklch(0.62 0.11 38)",
      brand: "oklch(0.68 0.13 40)",
      "brand-2": "oklch(0.8 0.08 75)",
      "brand-ink": "oklch(0.76 0.11 42)",
    },
  ),
  palette(
    {
      id: "miel",
      name: "C · Miel",
      description: "Ámbar dorado con grises cálidos. Luminoso y amigable.",
      swatch: ["oklch(0.72 0.15 65)", "oklch(0.24 0.02 60)"],
    },
    neutrals(65, 0.01),
    {
      ring: "oklch(0.74 0.12 65)",
      brand: "oklch(0.7 0.15 62)",
      "brand-2": "oklch(0.86 0.12 95)",
      "brand-ink": "oklch(0.5 0.12 55)",
    },
    {
      ring: "oklch(0.66 0.12 65)",
      brand: "oklch(0.76 0.15 68)",
      "brand-2": "oklch(0.86 0.11 95)",
      "brand-ink": "oklch(0.8 0.13 70)",
    },
  ),
  palette(
    {
      id: "confianza",
      name: "D · Confianza",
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
      id: "marino",
      name: "E1 · Marino + cielo",
      description:
        "Botones azul marino con acento azul cielo. Sobrio y profesional.",
      swatch: ["oklch(0.62 0.15 245)", "oklch(0.32 0.09 262)"],
    },
    neutrals(255, 0.012),
    {
      primary: "oklch(0.32 0.09 262)",
      "primary-foreground": "oklch(0.99 0 0)",
      ring: "oklch(0.55 0.12 262)",
      brand: "oklch(0.62 0.15 245)",
      "brand-2": "oklch(0.82 0.1 215)",
      "brand-ink": "oklch(0.47 0.14 250)",
    },
    {
      primary: "oklch(0.72 0.12 255)",
      "primary-foreground": "oklch(0.18 0.03 262)",
      ring: "oklch(0.6 0.12 255)",
      brand: "oklch(0.7 0.13 240)",
      "brand-2": "oklch(0.82 0.09 215)",
      "brand-ink": "oklch(0.8 0.1 235)",
    },
  ),
  palette(
    {
      id: "marino-oro",
      name: "E2 · Marino + oro",
      description:
        "Botones azul marino con acento dorado suave. Elegante y clásico.",
      swatch: ["oklch(0.74 0.11 82)", "oklch(0.32 0.09 262)"],
    },
    neutrals(255, 0.012),
    {
      primary: "oklch(0.32 0.09 262)",
      "primary-foreground": "oklch(0.99 0 0)",
      ring: "oklch(0.55 0.12 262)",
      brand: "oklch(0.72 0.11 80)",
      "brand-2": "oklch(0.86 0.08 90)",
      "brand-ink": "oklch(0.5 0.09 75)",
    },
    {
      primary: "oklch(0.72 0.12 255)",
      "primary-foreground": "oklch(0.18 0.03 262)",
      ring: "oklch(0.6 0.12 255)",
      brand: "oklch(0.8 0.11 85)",
      "brand-2": "oklch(0.86 0.07 95)",
      "brand-ink": "oklch(0.84 0.1 88)",
    },
  ),
  palette(
    {
      id: "petroleo",
      name: "F · Petróleo",
      description: "Azul verdoso (teal) con grises fríos. Técnico y tranquilo.",
      swatch: ["oklch(0.56 0.1 205)", "oklch(0.24 0.02 220)"],
    },
    neutrals(220, 0.012),
    {
      primary: "oklch(0.45 0.09 210)",
      "primary-foreground": "oklch(0.99 0 0)",
      ring: "oklch(0.6 0.09 205)",
      brand: "oklch(0.58 0.11 200)",
      "brand-2": "oklch(0.82 0.11 170)",
      "brand-ink": "oklch(0.47 0.09 205)",
    },
    {
      primary: "oklch(0.72 0.1 200)",
      "primary-foreground": "oklch(0.18 0.02 215)",
      ring: "oklch(0.6 0.09 200)",
      brand: "oklch(0.7 0.11 198)",
      "brand-2": "oklch(0.82 0.1 170)",
      "brand-ink": "oklch(0.8 0.1 195)",
    },
  ),
  palette(
    {
      id: "fresco",
      name: "G · Fresco",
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
      id: "bosque",
      name: "H · Bosque",
      description:
        "Botones verde bosque sobre grises arena. Natural, ideal para productos artesanales.",
      swatch: ["oklch(0.58 0.13 150)", "oklch(0.33 0.06 155)"],
    },
    neutrals(85, 0.012),
    {
      primary: "oklch(0.36 0.07 155)",
      "primary-foreground": "oklch(0.99 0 0)",
      ring: "oklch(0.58 0.1 150)",
      brand: "oklch(0.58 0.13 150)",
      "brand-2": "oklch(0.84 0.12 100)",
      "brand-ink": "oklch(0.45 0.11 150)",
    },
    {
      primary: "oklch(0.74 0.12 150)",
      "primary-foreground": "oklch(0.18 0.03 155)",
      ring: "oklch(0.6 0.1 150)",
      brand: "oklch(0.7 0.13 150)",
      "brand-2": "oklch(0.84 0.11 100)",
      "brand-ink": "oklch(0.78 0.12 150)",
    },
  ),
  palette(
    {
      id: "carmin",
      name: "I · Carmín",
      description: "Rojo carmín con grises cálidos. Intenso pero elegante.",
      swatch: ["oklch(0.56 0.2 22)", "oklch(0.25 0.015 40)"],
    },
    neutrals(40, 0.008),
    {
      ring: "oklch(0.62 0.15 22)",
      brand: "oklch(0.56 0.2 22)",
      "brand-2": "oklch(0.8 0.1 40)",
      "brand-ink": "oklch(0.5 0.19 22)",
    },
    {
      ring: "oklch(0.6 0.15 22)",
      brand: "oklch(0.66 0.19 22)",
      "brand-2": "oklch(0.8 0.09 40)",
      "brand-ink": "oklch(0.76 0.14 22)",
    },
  ),
  palette(
    {
      id: "borgona",
      name: "J · Borgoña",
      description:
        "Botones color vino con acento rosado y grises arena. Cálido y premium.",
      swatch: ["oklch(0.62 0.14 10)", "oklch(0.36 0.11 12)"],
    },
    neutrals(60, 0.012),
    {
      primary: "oklch(0.36 0.11 12)",
      "primary-foreground": "oklch(0.99 0 0)",
      ring: "oklch(0.55 0.12 12)",
      brand: "oklch(0.6 0.15 10)",
      "brand-2": "oklch(0.84 0.07 20)",
      "brand-ink": "oklch(0.46 0.14 12)",
    },
    {
      primary: "oklch(0.74 0.11 12)",
      "primary-foreground": "oklch(0.18 0.03 12)",
      ring: "oklch(0.6 0.11 12)",
      brand: "oklch(0.7 0.13 12)",
      "brand-2": "oklch(0.84 0.06 20)",
      "brand-ink": "oklch(0.8 0.1 12)",
    },
  ),
  palette(
    {
      id: "senal",
      name: "K · Señal",
      description:
        "Rojo vivo con botones grafito y grises neutros (zinc). Directo y moderno.",
      swatch: ["oklch(0.6 0.22 28)", "oklch(0.25 0.005 260)"],
    },
    neutrals(260, 0.004),
    {
      primary: "oklch(0.25 0.005 260)",
      ring: "oklch(0.64 0.16 28)",
      brand: "oklch(0.6 0.22 28)",
      "brand-2": "oklch(0.8 0.12 55)",
      "brand-ink": "oklch(0.52 0.2 27)",
    },
    {
      ring: "oklch(0.62 0.16 28)",
      brand: "oklch(0.67 0.2 28)",
      "brand-2": "oklch(0.8 0.11 55)",
      "brand-ink": "oklch(0.76 0.15 30)",
    },
  ),
  {
    id: "actual",
    name: "Tema actual (sin paleta)",
    description: "El tema que hoy ve el sitio publicado, para comparar.",
    swatch: ["oklch(0.72 0.18 42)", "oklch(0.145 0 0)"],
    light: {},
    dark: {},
  },
];

/** The shipped theme: no overrides, so <html> carries no data-palette. */
export const BASELINE_ID = "actual";

const decls = (tokens: Tokens) =>
  Object.entries(tokens)
    .map(([k, v]) => `--${k}: ${v};`)
    .join(" ");

/** CSS for every palette, scoped to <html data-palette="…">. */
export function paletteCss(): string {
  return PALETTES.filter((p) => p.id !== BASELINE_ID)
    .map(
      (p) =>
        `html[data-palette="${p.id}"]:not(.dark) { ${decls(p.light)} }\n` +
        `html.dark[data-palette="${p.id}"] { ${decls(p.dark)} }`,
    )
    .join("\n");
}
