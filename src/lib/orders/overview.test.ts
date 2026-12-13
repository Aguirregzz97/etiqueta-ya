import { describe, expect, it } from "vitest";
import type { ShipmentView } from "@/components/admin/shipment-label";
import { orderOverview, pickupDay, type OverviewInput } from "./overview";

const base: OverviewInput = {
  order: {
    stage: "in_production",
    fulfillment: "pickup",
    shippingPostalCode: null,
    shippingAddress: null,
    shippingIssue: null,
    notifiedAt: new Date(),
  },
  webhookMissing: false,
  printLines: [],
  shipments: [],
  refundEmail: null,
  invoicing: null,
};

const address = {
  name: "Ana",
  line1: "Calle 1",
  line2: null,
  city: "Monterrey",
  state: "NL",
  postalCode: "64000",
  country: "MX",
} as unknown as NonNullable<OverviewInput["order"]["shippingAddress"]>;

const shipped = (o: Partial<OverviewInput["order"]> = {}): OverviewInput => ({
  ...base,
  order: {
    ...base.order,
    fulfillment: "shipping",
    shippingPostalCode: "64000",
    shippingAddress: address,
    ...o,
  },
});

const label = (s: Partial<ShipmentView> = {}): ShipmentView => ({
  id: "s",
  status: "created",
  carrierName: "Estafeta",
  service: "ground",
  trackingNumber: "123",
  labelUrl: null,
  trackUrl: null,
  costCentavos: null,
  refundedCentavos: null,
  pickup: null,
  pickupOverdue: false,
  stuck: false,
  ...s,
});

const digitalFacts = (
  sheets: number,
  notices = [] as { tone: "info" | "warn" | "error"; text: string }[],
) => ({
  kind: "digital" as const,
  ok: true as const,
  sheets,
  perSheet: 10,
  version: 0,
  quantity: 1,
  material: "Satín",
  laminate: "Mate",
  files: [],
  notices,
});

describe("order overview", () => {
  it("a quiet pickup order has no alerts", () => {
    const o = orderOverview(base);
    expect(o.alerts).toEqual([]);
    expect(o.delivery.text).toBe("Recoger en tienda");
    expect(o.shipping).toBeNull();
    expect(o.print).toBeNull();
    expect(o.invoice).toBeNull();
    expect(o.stage.text).toBe("En producción");
  });

  it("adds up planillas and hojas, and lists print warnings", () => {
    const o = orderOverview({
      ...base,
      printLines: [
        {
          title: "Etiquetas",
          facts: digitalFacts(12, [
            { tone: "warn", text: "Colócalo a mano." },
            { tone: "info", text: "Pedido anterior." },
          ]),
        },
        {
          title: "Hoja",
          facts: {
            kind: "laser",
            ok: true,
            sheets: 3,
            perSheet: 30,
            quantity: 2,
            print: "bw",
            files: [],
            notices: [],
          },
        },
      ],
    });
    expect(o.print?.text).toBe("12 planillas · 6 hojas");
    expect(o.alerts).toEqual([
      {
        tone: "warn",
        text: "Etiquetas: Colócalo a mano.",
        section: "imprimir",
      },
    ]);
  });

  it("flags a line whose print can't be laid out", () => {
    const o = orderOverview({
      ...base,
      printLines: [
        {
          title: "Etiquetas",
          facts: {
            kind: "digital",
            ok: false,
            notices: [{ tone: "error", text: "No cabe." }],
          },
        },
      ],
    });
    expect(o.print).toMatchObject({
      text: "Revisa la impresión",
      tone: "error",
    });
    expect(o.alerts[0]).toMatchObject({
      tone: "error",
      text: "Etiquetas: No cabe.",
    });
  });

  it("puts shipping problems first, errors before warnings", () => {
    const o = orderOverview({
      ...shipped({
        shippingAddress: { ...address, postalCode: "66000" },
        shippingIssue: "Envío cobrado sin cotización.",
        notifiedAt: null,
      }),
      webhookMissing: true,
    });
    expect(o.alerts.map((a) => a.tone)).toEqual([
      "error",
      "error",
      "error",
      "warn",
    ]);
    expect(o.alerts.map((a) => a.section)).toEqual([
      "pago",
      "enviar",
      "enviar",
      "estado",
    ]);
    expect(o.alerts[2].text).toContain("66000");
    expect(o.delivery.text).toBe("Envío · CP 64000");
    expect(o.shipping?.text).toBe("Guía pendiente");
  });

  it("follows the guía: ready, pickup booked, pickup missed, stuck", () => {
    expect(
      orderOverview({ ...shipped(), shipments: [label()] }).shipping?.text,
    ).toBe("Guía lista");
    const booked = orderOverview({
      ...shipped(),
      shipments: [
        label({
          pickup: {
            date: "2026-12-17",
            timeFrom: 9,
            timeTo: 18,
            confirmation: null,
          },
        }),
      ],
    });
    expect(booked.shipping).toMatchObject({
      text: "Recolección jue 17 de dic",
      tone: "ok",
    });
    const missed = orderOverview({
      ...shipped(),
      shipments: [
        label({
          pickup: {
            date: "2026-12-10",
            timeFrom: 9,
            timeTo: 18,
            confirmation: null,
          },
          pickupOverdue: true,
        }),
      ],
    });
    expect(missed.shipping?.text).toBe("Recolección vencida");
    expect(missed.alerts[0].text).toContain("jue 10 de dic");
    const stuck = orderOverview({
      ...shipped(),
      shipments: [label({ status: "creating", stuck: true })],
    });
    expect(stuck.shipping?.tone).toBe("error");
    expect(stuck.alerts[0].section).toBe("enviar");
    expect(
      orderOverview({ ...shipped({ stage: "delivered" }) }).shipping?.text,
    ).toBe("Sin guía");
  });

  it("follows the invoice", () => {
    const inv = (i: Partial<NonNullable<OverviewInput["invoicing"]>>) =>
      orderOverview({
        ...base,
        invoicing: {
          billing: null,
          delivered: false,
          refunded: false,
          invoices: [],
          global: null,
          globalIssued: null,
          ...i,
        },
      });
    const billing = {} as never;
    const item = (status: "valid" | "failed" | "creating", extra = {}) => ({
      id: "i",
      status,
      folio: null,
      uuid: null,
      error: "RFC inválido",
      cancellationStatus: null,
      emailedAt: null,
      emailError: null,
      createdAt: "",
      stuck: false,
      ...extra,
    });
    expect(inv({}).invoice?.text).toBe("Sin datos: va a la global");
    expect(inv({ billing }).invoice?.text).toBe("Se factura al entregar");
    const missing = inv({ billing, delivered: true });
    expect(missing.invoice?.tone).toBe("warn");
    expect(missing.alerts).toHaveLength(1);
    expect(
      inv({ billing, delivered: true, invoices: [item("valid")] }).invoice
        ?.text,
    ).toBe("Factura emitida");
    const failed = inv({
      billing,
      delivered: true,
      invoices: [item("failed")],
    });
    expect(failed.invoice?.tone).toBe("error");
    expect(failed.alerts[0].text).toBe("La factura falló: RFC inválido");
    expect(inv({ global: { monthText: "noviembre 2026" } }).invoice?.text).toBe(
      "En la global de noviembre 2026",
    );
    expect(
      inv({ invoices: [item("creating", { stuck: true })] }).alerts[0].tone,
    ).toBe("error");
  });

  it("names pickup days in Spanish", () => {
    expect(pickupDay("2026-12-14")).toBe("lun 14 de dic");
  });

  it("names lines that share a title by their place in the order", () => {
    const warn = [{ tone: "warn" as const, text: "Colócalo a mano." }];
    const o = orderOverview({
      ...base,
      printLines: [
        { title: "Etiquetas", facts: digitalFacts(1, warn) },
        { title: "Etiquetas", facts: digitalFacts(1, warn) },
      ],
    });
    expect(o.alerts.map((a) => a.text)).toEqual([
      "Etiquetas (producto 1): Colócalo a mano.",
      "Etiquetas (producto 2): Colócalo a mano.",
    ]);
  });
});
