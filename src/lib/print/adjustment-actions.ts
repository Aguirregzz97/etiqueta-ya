"use server";

// Staff: save a corrected version of a line's print file (a laser sheet, or
// a digital planilla).
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/staff";
import { addAdjustment } from "./adjustments";
import { getSettings } from "@/lib/settings/server";
import { printLayout } from "./line-layout";
import {
  MAX_GAP_MM,
  planillaAdjustSchema,
  withPlanilla,
} from "./planilla-adjust";
import { digitalForLine } from "./print-spec";
import { getLaserPrintSource, getPrintSource } from "./server";
import { MAX_ADJUST_NOTE, sheetAdjustSchema } from "./sheet-adjust";

export type SaveAdjustResult =
  { ok: true; version: number } | { ok: false; message: string };

const input = z.object({
  orderId: z.uuid(),
  position: z.number().int().min(0),
  adjust: sheetAdjustSchema,
  note: z.string().trim().max(MAX_ADJUST_NOTE).optional(),
});

export async function saveSheetAdjustment(
  raw: unknown,
): Promise<SaveAdjustResult> {
  const staff = await requireStaff();
  const parsed = input.safeParse(raw);
  if (!parsed.success)
    return {
      ok: false,
      message: `Revisa los valores: hasta 5 mm para mover y 2 mm de sangrado.`,
    };
  const { orderId, position, adjust, note } = parsed.data;
  try {
    // Only a paid order's laser-label line has a sheet to correct.
    if (!(await getLaserPrintSource(orderId, String(position))))
      return { ok: false, message: "Esta línea no tiene hoja para ajustar." };
    const version = await addAdjustment({
      orderId,
      position,
      adjust,
      note: note || null,
      createdByUserId: staff.userId,
    });
    revalidatePath(`/admin/pedidos/${orderId}`);
    return { ok: true, version };
  } catch (error) {
    console.error("print: saving the sheet adjustment failed:", error);
    return {
      ok: false,
      message: "No pudimos guardar el ajuste. Intenta de nuevo.",
    };
  }
}

const planillaInput = z.object({
  orderId: z.uuid(),
  position: z.number().int().min(0),
  adjust: planillaAdjustSchema,
  note: z.string().trim().max(MAX_ADJUST_NOTE).optional(),
});

/** Saves the next version of a digital line's planilla (space and bleed). */
export async function savePlanillaAdjustment(
  raw: unknown,
): Promise<SaveAdjustResult> {
  const staff = await requireStaff();
  const parsed = planillaInput.safeParse(raw);
  if (!parsed.success)
    return {
      ok: false,
      message: `Revisa los valores: separación de 0 a ${MAX_GAP_MM} mm y sangrado de hasta la mitad de la separación.`,
    };
  const { orderId, position, adjust, note } = parsed.data;
  try {
    const source = await getPrintSource(orderId, String(position));
    if (!source)
      return {
        ok: false,
        message: "Esta línea no tiene planilla para ajustar.",
      };
    // A version where no label fits would have no files to download.
    const { settings } = await getSettings();
    const { digital } = digitalForLine(settings.digital, source.printSpec);
    if (
      printLayout(source.config, withPlanilla(digital, adjust)).perSheet === 0
    )
      return {
        ok: false,
        message: "Con esta separación no cabe ninguna etiqueta en la planilla.",
      };
    const version = await addAdjustment({
      orderId,
      position,
      adjust,
      note: note || null,
      createdByUserId: staff.userId,
    });
    revalidatePath(`/admin/pedidos/${orderId}`);
    return { ok: true, version };
  } catch (error) {
    console.error("print: saving the planilla adjustment failed:", error);
    return {
      ok: false,
      message: "No pudimos guardar el ajuste. Intenta de nuevo.",
    };
  }
}
