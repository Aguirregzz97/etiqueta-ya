// Words and numbers for the laser size guide: what shape a label is, the
// exact size to design at, and how to fix a design that doesn't match. Pure.
import { matchesRatio } from "./fit";
import { prettyInches } from "./formats";

const DPI = 300;
const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));

/** "Una etiqueta de 2⅝ × 1″ es 2.6 veces más ancha que alta." */
export function shapeSentence(widthIn: number, heightIn: number): string {
  const size = `${prettyInches(widthIn)} × ${prettyInches(heightIn)}″`;
  const r = widthIn / heightIn;
  // Within the fit tolerance a label is square (never "1 veces más ancha").
  if (matchesRatio(r, 1)) return `Una etiqueta de ${size} es cuadrada.`;
  return r > 1
    ? `Una etiqueta de ${size} es ${trim(r, 1)} veces más ancha que alta.`
    : `Una etiqueta de ${size} es ${trim(1 / r, 1)} veces más alta que ancha.`;
}

/** The size to design at, in inches, centimeters and pixels at 300 dpi. */
export function exactSizes(
  widthIn: number,
  heightIn: number,
): { inches: string; cm: string; px: string } {
  return {
    inches: `${prettyInches(widthIn)} × ${prettyInches(heightIn)} in`,
    cm: `${trim(widthIn * 2.54, 2)} × ${trim(heightIn * 2.54, 2)} cm`,
    px: `${Math.round(widthIn * DPI)} × ${Math.round(heightIn * DPI)} px`,
  };
}

/** What to change, for a design wider or taller than the label (null: it fits). */
export function fixAdvice(direction: "wider" | "taller" | null): string {
  if (direction === "wider")
    return "Tu diseño es más ancho que la etiqueta: hazlo más alto o recorta los lados.";
  if (direction === "taller")
    return "Tu diseño es más alto que la etiqueta: hazlo más ancho o recorta arriba y abajo.";
  return "✓ Tu diseño ya tiene la forma de esta etiqueta.";
}

/** The proportion, "2.63 : 1" or "1 : 1.29" (the guide's fine print only). */
export function ratioLabel(widthIn: number, heightIn: number): string {
  const r = widthIn / heightIn;
  return r >= 1 ? `${trim(r, 2)} : 1` : `1 : ${trim(1 / r, 2)}`;
}
