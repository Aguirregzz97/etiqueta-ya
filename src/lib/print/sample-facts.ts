// What the staff test print files will hold, for the designers' confirm
// step (sample.ts builds them). Pure and light: no pdf-lib.
import { bleedInOf, originalPlanilla } from "./planilla-adjust";
import { SHAPES } from "@/lib/configurator/options";
import type { LabelConfig } from "@/lib/configurator/types";
import type { DesignFormat } from "@/lib/design-file/types";
import type { DigitalSettings } from "@/lib/settings/schema";
import type { PrintNotice } from "./facts";
import { marksClear, printLayout, type PrintLayout } from "./line-layout";
import { placeable } from "./placeable";

const num = (n: number) => Number(n.toFixed(2));

/** "Prueba 3x2 in Redondeada", "Prueba 2 in Círculo": the files' base name. */
export function digitalSampleName(
  config: Pick<LabelConfig, "shape" | "widthIn" | "heightIn">,
): string {
  const shape = SHAPES.find((s) => s.id === config.shape)?.label ?? "";
  const size =
    config.shape === "circle"
      ? `${num(config.widthIn)} in`
      : `${num(config.widthIn)}x${num(config.heightIn)} in`;
  return `Prueba ${size} ${shape}`.trim();
}

/** Thrown by sample.ts when a design the preview read can't be embedded. */
export class SampleError extends Error {}

/**
 * Warnings about the design itself. `readable`: the preview could draw it
 * (a placeholder preview means the files can't place it either).
 */
function designNotices(
  format: DesignFormat,
  readable: boolean,
  where: string,
): PrintNotice[] {
  if (!placeable(format))
    return [
      {
        tone: "warn",
        text: `Este diseño (${format.toUpperCase()}) no se coloca solo: ${where} trae el lugar de cada etiqueta para colocarlo a mano.`,
      },
    ];
  if (!readable)
    return [
      {
        tone: "warn",
        text: `No pudimos leer este diseño: ${where} trae el lugar de cada etiqueta para colocarlo a mano.`,
      },
    ];
  return [];
}

/** What the digital files will hold, for the confirm step. */
export function digitalSampleFacts(
  config: LabelConfig,
  digital: DigitalSettings,
  design: { format: DesignFormat; readable: boolean },
): { layout: PrintLayout; notices: PrintNotice[] } {
  const layout = printLayout(config, digital);
  const notices: PrintNotice[] = [];
  if (layout.perSheet === 0) {
    notices.push({
      tone: "error",
      text: "Esta medida no cabe en la planilla.",
    });
    return { layout, notices };
  }
  notices.push(...designNotices(design.format, design.readable, "la planilla"));
  // The bleed the planilla uses: today's, at most half the space.
  if (!marksClear(layout, bleedInOf(originalPlanilla(digital))))
    notices.push({
      tone: "error",
      text: "Los márgenes de la planilla tocan las marcas de registro: revisa Ajustes.",
    });
  return { layout, notices };
}

/** Warnings for a laser sample, for the confirm step. */
export function laserSampleNotices(design: {
  format: DesignFormat;
  readable: boolean;
}): PrintNotice[] {
  return designNotices(design.format, design.readable, "la hoja");
}
