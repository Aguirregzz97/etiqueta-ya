"use server";

// Staff: save a corrected version of a laser line's print sheet.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/staff";
import { addAdjustment } from "./adjustments";
import { getLaserPrintSource } from "./server";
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
