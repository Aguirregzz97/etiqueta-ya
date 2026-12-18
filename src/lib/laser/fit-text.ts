import type { FitMode } from "./fit";

/** The designer's choice, as an option to pick. */
export const FIT_MODES_TEXT: Record<FitMode, string> = {
  contain: "Que se vea completo",
  cover: "Que llene la etiqueta",
};

/** The same choice described on a cart line, email or the admin panel. */
export const FIT_LINE_TEXT: Record<FitMode, string> = {
  contain: "Completo, con bordes",
  cover: "Llenar y recortar",
};

/** A design with the label's shape, fitted without asking (`fitAuto`). */
export const FIT_AUTO_TEXT = "Ajustada a la etiqueta";

/** What each choice does, for a design wider or taller than the label. */
export function fitOptionNote(
  mode: FitMode,
  direction: "wider" | "taller",
): string {
  if (mode === "contain") {
    return direction === "wider"
      ? "Queda espacio en blanco arriba y abajo."
      : "Queda espacio en blanco a los lados.";
  }
  return direction === "wider"
    ? "Se recorta un poco a los lados."
    : "Se recorta un poco arriba y abajo.";
}
