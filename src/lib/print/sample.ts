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
import { SampleError, digitalSampleName } from "./sample-facts";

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
}: {
  config: LabelConfig;
  digital: DigitalSettings;
  design: SampleDesign | null;
}): Promise<SampleFile[]> {
  const placed = await placedDesign(design);
  const layout = printLayout(config, digital);
  if (layout.perSheet === 0) throw new Error("size does not fit the planilla");
  const name = digitalSampleName(config);
  const pdf = await buildPlanillaPdf({
    layout,
    config,
    bleedIn: digital.bleedMm / 25.4,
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
}: {
  format: LaserFormat;
  fit: FitMode;
  print: "bw" | "color";
  design: SampleDesign | null;
}): Promise<SampleFile[]> {
  const pdf = await buildLaserSheetPdf({
    format,
    fit,
    design: await placedDesign(design),
  });
  return [
    {
      label: "Hoja (PDF)",
      fileName: `Prueba ${format.perSheet} por hoja ${print === "bw" ? "BN" : "Color"}.pdf`,
      type: "application/pdf",
      data: pdf,
    },
  ];
}
