// The label flow end to end against Envia's sandbox and the staging DB:
// generate (once), book a pickup, cancel. Local only (needs the sandbox
// key); settings and the staff check are stubbed, so Ajustes stay as is.
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { order, orderShipment } from "@/lib/db/schema";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { nextBusinessDay } from "@/lib/shipping/label";

vi.mock("@/lib/admin/staff", () => ({
  requireStaff: async () => ({ userId: null, name: "Test", role: "staff" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/settings/server", () => ({
  getSettingsStrict: async () => ({
    settings: {
      ...DEFAULT_SETTINGS,
      envio: {
        ...DEFAULT_SETTINGS.envio,
        originPostalCode: "64000",
        origin: {
          name: "Prueba EtiquetaYa",
          company: "EtiquetaYa",
          phone: "8112345678",
          email: "",
          street: "Av. Constitución",
          number: "100",
          district: "Centro",
          reference: "",
        },
      },
    },
  }),
}));

const { generateShipmentLabel, scheduleLabelsPickup, cancelShipmentLabel } =
  await import("./shipment-actions");

const live = Boolean(process.env.DATABASE_URL && process.env.ENVIA_API_TOKEN);
const orderId = crypto.randomUUID();

describe.skipIf(!live)("shipping labels (Envia sandbox)", () => {
  beforeAll(async () => {
    await getDb()
      .insert(order)
      .values({
        id: orderId,
        status: "paid",
        stage: "new",
        fulfillment: "shipping",
        email: "cliente@example.com",
        name: "Cliente Prueba",
        phone: "+525512345678",
        totalCentavos: 120000,
        shippingCentavos: 20600,
        shippingPostalCode: "06700",
        shippingAddress: {
          name: "Cliente Prueba",
          line1: "Av. Insurgentes Sur 200",
          line2: "Roma Norte",
          city: "Ciudad de México",
          state: "CDMX",
          postalCode: "06700",
          country: "MX",
        },
        shippingQuote: {
          source: "envia",
          speed: "standard",
          mxn: 206,
          days: 5,
          carrier: "estafeta",
          carrierName: "Estafeta",
          service: "ground",
          serviceName: "Estafeta Terrestre",
          quoteMxn: 175.42,
          extraMxn: 30,
          parcels: [
            {
              box: "tabloid",
              lengthCm: 46,
              widthCm: 31,
              heightCm: 10,
              weightKg: 1.2,
            },
          ],
        },
      });
  });
  afterAll(async () => {
    await getDb().delete(order).where(eq(order.id, orderId));
  });

  const rows = () =>
    getDb()
      .select()
      .from(orderShipment)
      .where(eq(orderShipment.orderId, orderId));

  it("buys one label with the quoted carrier, and never a second", async () => {
    expect(await generateShipmentLabel(orderId)).toEqual({ ok: true });
    const [row] = await rows();
    expect(row).toMatchObject({ status: "created", carrier: "estafeta" });
    expect(row.trackingNumber).toBeTruthy();
    expect(row.labelUrl).toMatch(/^https:\/\//);
    expect(await generateShipmentLabel(orderId)).toEqual({
      ok: false,
      message: "Este pedido ya tiene una guía.",
    });
    expect(await rows()).toHaveLength(1);
  }, 60_000);

  it("books a pickup for it (or says why Envia couldn't)", async () => {
    const [row] = await rows();
    const r = await scheduleLabelsPickup([row.id], {
      date: nextBusinessDay(new Date()),
      timeFrom: 9,
      timeTo: 18,
    });
    if (r.ok) {
      const [after] = await rows();
      expect(after.pickup).toMatchObject({ timeFrom: 9, timeTo: 18 });
    } else {
      // The sandbox may refuse pickups for some carriers: the message is
      // Envia's, shown to staff.
      expect(r.message).toMatch(/^Envia no pudo programar: /);
      console.info("pickup refused by the sandbox:", r.message);
    }
  }, 60_000);

  it("cancels it and records Envia's refund", async () => {
    const [row] = await rows();
    expect(await cancelShipmentLabel(row.id)).toEqual({ ok: true });
    const [after] = await rows();
    expect(after.status).toBe("canceled");
    // What Envia refunded (it may be 0 once a pickup is booked).
    expect(after.refundedCentavos).not.toBeNull();
  }, 60_000);
});
