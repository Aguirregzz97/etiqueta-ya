// Envia's tracking webhook (type 3, `tracking.simple`): Estafeta's scans
// move shipping orders to "Enviado" and "Entregado" (src/lib/shipping/
// tracking.ts). Only calls signed with ENVIA_WEBHOOK_SECRET count (401
// otherwise). Envia waits 8 s and retries non-2xx answers, so the scan and
// the move are saved first, the answer goes out, and emails and the
// invoice follow in `after()`. Repeats (stored and applied once), other
// events and labels we don't know are answered 200: nothing to retry.
import { after } from "next/server";
import { afterAdvance } from "@/lib/orders/after-advance";
import { enviaTime } from "@/lib/shipping/tracking";
import { verifyEnviaSignature } from "@/lib/shipping/tracking-signature";
import {
  applyScan,
  findShipment,
  recordScan,
} from "@/lib/shipping/tracking-server";
import { siteOrigin } from "@/lib/stripe/server";

const ok = () => new Response(null, { status: 200 });

interface TrackingBody {
  type?: string;
  created_at?: string;
  data?: {
    shipment_id?: number | string;
    trackingNumber?: string;
    status?: string;
    status_description?: string;
    location?: string;
  };
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.ENVIA_WEBHOOK_SECRET;
  if (!secret) {
    console.error("envia webhook: ENVIA_WEBHOOK_SECRET is not set");
    return new Response(null, { status: 503 });
  }
  const body = await request.text();
  const event = request.headers.get("x-webhook-event");
  if (
    !verifyEnviaSignature({
      secret,
      signature: request.headers.get("x-webhook-signature"),
      timestamp: request.headers.get("x-webhook-timestamp"),
      event,
      body,
      now: Date.now(),
    })
  )
    return new Response(null, { status: 401 });
  if (event !== "tracking.simple") return ok();

  let parsed: TrackingBody;
  try {
    parsed = JSON.parse(body) as TrackingBody;
  } catch {
    return ok();
  }
  const data = parsed.data;
  const status = data?.status?.trim();
  if (!data || !status) return ok();

  try {
    const shipmentId = Number(data.shipment_id);
    const shipment = await findShipment(
      Number.isSafeInteger(shipmentId) ? shipmentId : null,
      data.trackingNumber ?? null,
    );
    if (!shipment) return ok();
    // Envia repeats X-Webhook-Id for the same status (another hub's
    // "Shipped"); with its timestamp (the same on retries) each scan is
    // one row and a retry is a repeat.
    const timestamp = request.headers.get("x-webhook-timestamp");
    const scanId = `${request.headers.get("x-webhook-id") || `shu-${shipment.id}-${status}`}:${timestamp}`;
    const at = enviaTime(parsed.created_at) ?? new Date();
    // Stored first; applied (the move and its mark in one statement) only
    // if it never was: a repeat moves nothing, even after staff moved the
    // order back, and a failure in between is applied on the retry.
    const state = await recordScan({
      id: scanId,
      shipmentId: shipment.id,
      status,
      description: data.status_description ?? null,
      location: data.location ?? null,
      at,
    });
    if (state === "done") return ok();
    const moved = await applyScan(shipment, status, scanId);
    if (moved) {
      const origin = await siteOrigin();
      after(() =>
        afterAdvance({
          ...moved,
          origin,
          byUserId: null,
          invoiceAfterMs: 0,
          inline: true,
        }).catch((error) =>
          console.error("envia webhook: follow-up failed:", error),
        ),
      );
    }
    return ok();
  } catch (error) {
    // Envia retries: a database hiccup gets another chance.
    console.error("envia webhook: failed:", error);
    return new Response(null, { status: 500 });
  }
}
