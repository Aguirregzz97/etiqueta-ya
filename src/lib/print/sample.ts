// Test print files straight from the designers (staff only): the same
// planilla PDF, cut file and laser sheet an order line gets, built in the
// browser from the form's values and the local design file, with today's
// settings. Nothing is stored. Loaded on demand (pdf-lib); what the confirm
// step shows is in sample-facts.ts.
import type { LabelConfig } from "@/lib/configurator/types";
import type { DesignFormat } from "@/lib/design-file/types";
import type { FitMode } from "@/lib/laser/fit";
import type { LaserFormat } from "@/lib/laser/formats";
import type { DigitalSettings } from "@/lib/settings/schema";
import { buildCutFile } from "./cut-file";
import { buildLaserSheetPdf } from "./laser-sheet-pdf";
import { printLayout } from "./line-layout";
import { placeable } from "./placeable";
import { buildPlanillaPdf } from "./planilla-pdf";
import { PDFDocument } from "pdf-lib";
import { designArt } from "./design-art";
import {
  bleedInOf,
  originalPlanilla,
  planillaAdjustName,
  samePlanilla,
  withPlanilla,
  type PlanillaAdjust,
} from "./planilla-adjust";
import { SampleError, digitalSampleName } from "./sample-facts";
import { NO_ADJUST, isNoAdjust, type SheetAdjust } from "./sheet-adjust";

export interface SampleFile {
  label: "Planilla (PDF)" | "Corte (PLT)" | "Hoja (PDF)";
  fileName: string;
  type: string;
  data: Uint8Array | string;
}

export interface SampleDesign {
  format: DesignFormat;
  bytes: Uint8Array;
}

/**
 * The design to place, or null for placeholders (not placeable, or the
 * preview couldn't read it: the confirm step said so). A placeable design
 * that pdf-lib can't embed is an error, not a sheet of placeholders.
 */
async function placedDesign(
  design: SampleDesign | null,
): Promise<SampleDesign | null> {
  if (!design || !placeable(design.format)) return null;
  if (!(await designArt(await PDFDocument.create(), design)))
    throw new SampleError(
      "No pudimos colocar este diseño en el archivo. Revisa que el PDF o AI se pueda abrir (en AI, guárdalo con compatibilidad PDF).",
    );
  return design;
}

/** The planilla PDF and the cut file, as an order line would get them. */
export async function buildDigitalSampleFiles({
  config,
  digital,
  design,
  adjust = originalPlanilla(digital),
}: {
  config: LabelConfig;
  digital: DigitalSettings;
  design: SampleDesign | null;
  /** A planilla correction to try (space between labels and bleed). */
  adjust?: PlanillaAdjust;
}): Promise<SampleFile[]> {
  const placed = await placedDesign(design);
  const layout = printLayout(config, withPlanilla(digital, adjust));
  if (layout.perSheet === 0) throw new Error("size does not fit the planilla");
  const name = `${digitalSampleName(config)}${
    samePlanilla(adjust, originalPlanilla(digital))
      ? ""
      : planillaAdjustName(adjust)
  }`;
  const pdf = await buildPlanillaPdf({
    layout,
    config,
    bleedIn: bleedInOf(adjust),
    design: placed,
  });
  return [
    {
      label: "Planilla (PDF)",
      fileName: `${name}.pdf`,
      type: "application/pdf",
      data: pdf,
    },
    {
      label: "Corte (PLT)",
      fileName: `${name}.plt`,
      type: "application/octet-stream",
      data: buildCutFile(name, layout, config),
    },
  ];
}

/** The laser sheet PDF, as an order line would get it. */
export async function buildLaserSampleFiles({
  format,
  fit,
  print,
  design,
  adjust = NO_ADJUST,
}: {
  format: LaserFormat;
  fit: FitMode;
  print: "bw" | "color";
  design: SampleDesign | null;
  /** A printer correction to try (move and bleed). */
  adjust?: SheetAdjust;
}): Promise<SampleFile[]> {
  const pdf = await buildLaserSheetPdf({
    format,
    fit,
    design: await placedDesign(design),
    adjust,
  });
  return [
    {
      label: "Hoja (PDF)",
      fileName: `Prueba ${format.perSheet} por hoja ${print === "bw" ? "BN" : "Color"}${adjustName(adjust)}.pdf`,
      type: "application/pdf",
      data: pdf,
    },
  ];
}

const signed = (v: number) => `${v > 0 ? "+" : ""}${v}`;

/** " ajuste X+0.5 Y-0.25 S0.75" for a corrected sheet, "" for the original. */
export function adjustName(a: SheetAdjust): string {
  if (isNoAdjust(a)) return "";
  const parts = [
    a.offsetXMm ? `X${signed(a.offsetXMm)}` : "",
    a.offsetYMm ? `Y${signed(a.offsetYMm)}` : "",
    a.bleedMm ? `S${a.bleedMm}` : "",
  ].filter(Boolean);
  return ` ajuste ${parts.join(" ")}`;
}
