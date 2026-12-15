"use server";

// "Sincronizar con Estafeta" (admin order page, staff): asks Envia for the
// live label's status and scans and applies them like the webhook would.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/staff";
import { afterAdvance } from "@/lib/orders/after-advance";
import { stageLabel } from "@/lib/orders/stages";
import { siteOrigin } from "@/lib/stripe/server";
import { EnviaError } from "./envia";
import { listShipments } from "./shipments";
import {
  SIMULATED_SCANS,
  canSimulateScans,
  trackingStatusText,
} from "./tracking";
import { applyScan, recordScan, syncShipment } from "./tracking-server";

export type SyncResult =
  { ok: true; message: string } | { ok: false; message: string };

export async function syncTracking(orderIdRaw: unknown): Promise<SyncResult> {
  const staff = await requireStaff();
  const orderId = z.uuid().safeParse(orderIdRaw);
  if (!orderId.success) return { ok: false, message: "Pedido no válido." };
  const label = (await listShipments(orderId.data)).find(
    (s) => s.status === "created" && s.trackingNumber,
  );
  if (!label)
    return { ok: false, message: "Este pedido no tiene guía activa." };
  try {
    const { status, moved } = await syncShipment(label);
    if (moved)
      await afterAdvance({
        ...moved,
        origin: await siteOrigin(),
        byUserId: staff.userId,
        invoiceAfterMs: 0,
      });
    revalidatePath(`/admin/pedidos/${orderId.data}`);
    revalidatePath("/admin/pedidos");
    return {
      ok: true,
      message: moved
        ? `Estafeta: ${trackingStatusText(status)}. El pedido pasó a ${stageLabel(moved.to, "shipping")}.`
        : `Estafeta: ${trackingStatusText(status)}. Sin cambios en el pedido.`,
    };
  } catch (error) {
    if (error instanceof EnviaError)
      return {
        ok: false,
        message: /no shipments found/i.test(error.message)
          ? "Envia aún no tiene información de esta guía."
          : `Envia no pudo consultar la guía: ${error.message}`,
      };
    console.error("tracking: sync failed:", error);
    return {
      ok: false,
      message:
        "No pudimos consultar a Estafeta. Intenta de nuevo en un momento.",
    };
  }
}

/**
 * "Simular escaneo" (staging and local only): a scan as if Estafeta had
 * sent it, through the same rules, move, emails and invoice as the
 * webhook; only the signature check is skipped. Refused in production.
 */
export async function simulateScan(
  orderIdRaw: unknown,
  statusRaw: unknown,
): Promise<SyncResult> {
  const staff = await requireStaff();
  if (!canSimulateScans(process.env.VERCEL_ENV))
    return { ok: false, message: "No disponible en producción." };
  const orderId = z.uuid().safeParse(orderIdRaw);
  const status = z.enum(SIMULATED_SCANS).safeParse(statusRaw);
  if (!orderId.success || !status.success)
    return { ok: false, message: "Escaneo no válido." };
  const label = (await listShipments(orderId.data)).find(
    (s) => s.status === "created" && s.trackingNumber,
  );
  if (!label)
    return { ok: false, message: "Este pedido no tiene guía activa." };
  const scanId = `sim-${crypto.randomUUID()}`;
  await recordScan({
    id: scanId,
    shipmentId: label.id,
    status: status.data,
    description: "Simulado en pruebas",
    location: "Prueba",
    at: new Date(),
  });
  const moved = await applyScan(label, status.data, scanId);
  if (moved)
    await afterAdvance({
      ...moved,
      origin: await siteOrigin(),
      byUserId: staff.userId,
      invoiceAfterMs: 0,
    });
  revalidatePath(`/admin/pedidos/${orderId.data}`);
  revalidatePath("/admin/pedidos");
  return {
    ok: true,
    message: moved
      ? `Simulado: ${trackingStatusText(status.data)}. El pedido pasó a ${stageLabel(moved.to, "shipping")}.`
      : `Simulado: ${trackingStatusText(status.data)}. Sin cambios en el pedido.`,
  };
}
