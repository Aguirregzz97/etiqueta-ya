"use server";

// Staff: buy, cancel and book the pickup of an order's shipping label
// through Envia, from the admin order page.
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/staff";
import { getSettingsStrict } from "@/lib/settings/server";
import type { ShippingSettings } from "@/lib/settings/schema";
import {
  EnviaError,
  cancelLabel,
  createLabel,
  place,
  schedulePickup,
  type LabelAddress,
  type Place,
} from "@/lib/shipping/envia";
import {
  LABEL_PRINT,
  STUCK_AFTER_MS,
  pickupDays,
  pickupDayText,
  mtyToday,
  mxPhone,
  originMissing,
  pickupOverdue,
  splitStreet,
} from "@/lib/shipping/label";
import {
  claimShipment,
  completeShipment,
  getShipment,
  markShipmentCanceled,
  discardStuckShipment,
  getShipments,
  releaseShipment,
  setPickupFor,
} from "@/lib/shipping/shipments";
import { toCentavos } from "./build";
import { getOrder } from "./server";
import { orderLabel } from "./types";

export type ShipmentActionResult =
  { ok: true } | { ok: false; message: string };

const fail = (message: string): ShipmentActionResult => ({
  ok: false,
  message,
});

function revalidate(orderId: string) {
  revalidatePath(`/admin/pedidos/${orderId}`);
  revalidatePath("/admin/pedidos");
}

/** The shop as the label's sender (city and state from its postal code). */
async function originAddress(env: ShippingSettings): Promise<LabelAddress> {
  const at = await place(env.originPostalCode);
  if (!at) throw new EnviaError("El código postal de origen no existe.");
  const o = env.origin;
  return {
    name: o.name,
    company: o.company || undefined,
    email: o.email || undefined,
    phone: o.phone,
    street: o.street,
    number: o.number,
    district: o.district,
    reference: o.reference || undefined,
    city: at.city,
    state: at.state,
    postalCode: env.originPostalCode,
  };
}

const ENVIA_FAILED = (message: string) => `Envia no pudo hacerlo: ${message}`;
const UNKNOWN =
  "No pudimos comunicarnos con Envia. Revisa en su panel si se hizo antes de intentar de nuevo.";

export async function generateShipmentLabel(
  orderIdRaw: unknown,
): Promise<ShipmentActionResult> {
  const staff = await requireStaff();
  const orderId = z.uuid().safeParse(orderIdRaw);
  if (!orderId.success) return fail("Pedido no válido.");
  const order = await getOrder(orderId.data);
  if (!order) return fail("No encontramos el pedido.");
  if (order.status !== "paid" || order.fulfillment !== "shipping")
    return fail("Solo los pedidos pagados con envío llevan guía.");
  if (order.stage === "refunded" || order.stage === "delivered")
    return fail("Este pedido ya no se envía.");
  const quote = order.shippingQuote;
  if (!quote?.carrier || !quote.service || quote.parcels.length === 0)
    return fail(
      "Este pedido no tiene una cotización de Envia: genera la guía en el panel de Envia.",
    );
  const a = order.shippingAddress;
  if (!a?.line1 || !a.postalCode)
    return fail("Falta la dirección del cliente: revisa el pago en Stripe.");

  const { settings } = await getSettingsStrict();
  const missing = originMissing(settings.envio);
  if (missing.length > 0)
    return fail(
      `Completa la dirección de origen en Ajustes → Envío (${missing.join(", ")}).`,
    );

  // Both places first: a failed lookup here buys nothing, so it mustn't
  // leave the order looking like a label may exist.
  let origin: LabelAddress;
  let at: Place | null;
  try {
    [origin, at] = await Promise.all([
      originAddress(settings.envio),
      place(a.postalCode),
    ]);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof EnviaError) return fail(ENVIA_FAILED(error.message));
    console.error("shipping: postal code lookup failed:", error);
    return fail(
      "No pudimos consultar los códigos postales en Envia. Intenta de nuevo en un momento.",
    );
  }

  const id = crypto.randomUUID();
  if (
    !(await claimShipment({
      id,
      orderId: order.id,
      carrier: quote.carrier,
      service: quote.service,
      parcels: quote.parcels as never,
      createdByUserId: staff.userId,
    }))
  )
    return fail("Este pedido ya tiene una guía.");

  try {
    const { street, number } = splitStreet(a.line1);
    const label = await createLabel({
      origin,
      destination: {
        name: a.name || order.name || "Cliente",
        email: order.email ?? undefined,
        phone: mxPhone(order.phone) || origin.phone,
        street,
        number,
        district: a.line2 ?? undefined,
        city: at?.city ?? a.city ?? "",
        state: at?.state ?? a.state ?? "",
        postalCode: a.postalCode,
      },
      parcels: quote.parcels as never,
      carrier: quote.carrier,
      service: quote.service,
      reference: orderLabel(order.number),
      print: LABEL_PRINT,
    });
    const recorded = await completeShipment(id, {
      trackingNumber: label.trackingNumber,
      labelUrl: label.label,
      trackUrl: label.trackUrl ?? null,
      enviaShipmentId: label.shipmentId ?? null,
      costCentavos:
        typeof label.totalPrice === "number"
          ? toCentavos(label.totalPrice)
          : null,
    });
    revalidate(order.id);
    if (!recorded) {
      // Its record was discarded while Envia was buying it: the label
      // exists and was charged, but nothing here points to it.
      console.error(
        `shipping: label ${label.trackingNumber} bought for order ${order.id} after its record was discarded; cancel it in Envia`,
      );
      return fail(
        `Envia sí compró la guía ${label.trackingNumber}, pero aquí se había descartado. Cancélala en el panel de Envia para que te la reembolsen.`,
      );
    }
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof EnviaError) {
      // Envia refused: nothing was bought, the slot is free again.
      await releaseShipment(id);
      revalidate(order.id);
      return fail(ENVIA_FAILED(error.message));
    }
    // No answer: it may or may not exist in Envia. The row stays
    // "creating" so nobody buys a second one blindly.
    console.error("shipping: label request failed:", error);
    revalidate(order.id);
    return fail(UNKNOWN);
  }
}

const shipmentId = z.uuid();

export async function cancelShipmentLabel(
  idRaw: unknown,
): Promise<ShipmentActionResult> {
  await requireStaff();
  const id = shipmentId.safeParse(idRaw);
  if (!id.success) return fail("Guía no válida.");
  const row = await getShipment(id.data);
  if (!row || row.status !== "created" || !row.trackingNumber)
    return fail("Esta guía ya no se puede cancelar.");
  try {
    const done = await cancelLabel({
      carrier: row.carrier,
      trackingNumber: row.trackingNumber,
    });
    await markShipmentCanceled(
      row.id,
      typeof done.refundedAmount === "number"
        ? toCentavos(done.refundedAmount)
        : null,
    );
    revalidate(row.orderId);
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof EnviaError) return fail(ENVIA_FAILED(error.message));
    console.error("shipping: cancel failed:", error);
    return fail(UNKNOWN);
  }
}

/** Released "creating" rows: staff confirmed in Envia nothing was bought. */
export async function discardStuckLabel(
  idRaw: unknown,
): Promise<ShipmentActionResult> {
  await requireStaff();
  const id = shipmentId.safeParse(idRaw);
  if (!id.success) return fail("Guía no válida.");
  const row = await getShipment(id.data);
  if (!row || row.status !== "creating") return fail("Nada que descartar.");
  // A label being bought right now (Envia takes up to 30 s) is never
  // dropped: only one that got no answer.
  if (
    !(await discardStuckShipment(row.id, new Date(Date.now() - STUCK_AFTER_MS)))
  )
    return fail("La guía se está generando todavía. Espera un minuto.");
  revalidate(row.orderId);
  return { ok: true };
}

const pickupInput = z
  .object({
    date: z.iso.date(),
    timeFrom: z.number().int().min(7).max(20),
    timeTo: z.number().int().min(8).max(21),
  })
  .refine(
    (p) => p.timeTo - p.timeFrom >= 2,
    "La ventana debe ser de 2 horas o más.",
  );

const labelIds = z.array(z.uuid()).min(1).max(100);

/**
 * Books one carrier pickup for several labels (from the Recolecciones
 * page): one per carrier, with all its tracking numbers, so one truck
 * comes for all the boxes.
 */
export async function scheduleLabelsPickup(
  idsRaw: unknown,
  pickupRaw: unknown,
): Promise<ShipmentActionResult> {
  await requireStaff();
  const ids = labelIds.safeParse(idsRaw);
  const pickup = pickupInput.safeParse(pickupRaw);
  if (!ids.success) return fail("Elige al menos una guía.");
  if (!pickup.success)
    return fail(
      pickup.error.issues[0]?.message ?? "Revisa el día y el horario.",
    );
  // Only the next two business days (no weekends or holidays).
  const days = pickupDays(new Date());
  if (!days.includes(pickup.data.date))
    return fail(
      `Estafeta recoge en los próximos dos días hábiles: ${days.map(pickupDayText).join(" o ")}. Elige uno.`,
    );
  const today = mtyToday(new Date());
  const rows = (await getShipments(ids.data)).filter(
    (r) =>
      r.status === "created" &&
      r.trackingNumber &&
      (!r.pickup || pickupOverdue(r.pickup, today)),
  );
  if (rows.length === 0)
    return fail("Esas guías ya tienen recolección o ya no están activas.");

  const byCarrier = new Map<string, typeof rows>();
  for (const r of rows)
    byCarrier.set(r.carrier, [...(byCarrier.get(r.carrier) ?? []), r]);
  const { settings } = await getSettingsStrict();
  let origin: LabelAddress;
  try {
    origin = await originAddress(settings.envio);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof EnviaError) return fail(ENVIA_FAILED(error.message));
    console.error("shipping: pickup origin failed:", error);
    return fail(UNKNOWN);
  }
  const problems: string[] = [];
  for (const [carrier, group] of byCarrier) {
    const parcels = group.flatMap((r) => r.parcels);
    try {
      const booked = await schedulePickup({
        origin,
        carrier,
        ...pickup.data,
        trackingNumbers: group.map((r) => r.trackingNumber!),
        totalPackages: parcels.length,
        totalWeightKg:
          Math.round(parcels.reduce((kg, p) => kg + p.weightKg, 0) * 10) / 10,
      });
      await setPickupFor(
        group.map((r) => r.id),
        { ...pickup.data, confirmation: booked.confirmation ?? null },
        today,
      );
    } catch (error) {
      unstable_rethrow(error);
      if (error instanceof EnviaError)
        problems.push(`${carrier}: ${error.message}`);
      else {
        console.error("shipping: pickup failed:", error);
        problems.push(`${carrier}: sin respuesta de Envia`);
      }
    }
  }
  revalidatePath("/admin/recolecciones");
  for (const r of rows) revalidate(r.orderId);
  return problems.length === 0
    ? { ok: true }
    : fail(`Envia no pudo programar: ${problems.join("; ")}`);
}
