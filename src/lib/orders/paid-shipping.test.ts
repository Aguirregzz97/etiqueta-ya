import { describe, expect, it } from "vitest";
import type { ShippingChoice, ShippingOffer } from "@/lib/shipping/choices";
import { paidShipping } from "./paid-shipping";

const parcels = [
  { box: "tabloid", lengthCm: 46, widthCm: 31, heightCm: 10, weightKg: 1.3 },
];
const live = (speed: "standard" | "express", mxn: number): ShippingChoice => ({
  speed,
  mxn,
  days: speed === "express" ? 1 : 5,
  carrier: "estafeta",
  carrierName: "Estafeta",
  service: speed === "express" ? "express" : "ground",
  serviceName: speed === "express" ? "Siguiente Día" : "Terrestre",
  quoteMxn: mxn - 30,
});
let n = 0;
const offer = (
  over: Partial<ShippingOffer> & Pick<ShippingOffer, "choices">,
): ShippingOffer => ({
  id: `offer-${++n}`,
  source: "envia",
  postalCode: "06700",
  extraMxn: 30,
  parcels,
  at: "2026-12-10T00:00:00Z",
  ...over,
});

// Products $500, created with no shipping yet.
const order = (offers: ShippingOffer[] | null) => ({
  fulfillment: "shipping" as const,
  totalCentavos: 50000,
  shippingCentavos: 0,
  shippingOffers: offers,
});
const session = (shipping: number, postalCode: string | null = "06700") => ({
  amount_total: 50000 + shipping,
  currency: "mxn",
  shipping_cost: { amount_total: shipping },
  collected_information: postalCode
    ? { shipping_details: { address: { postal_code: postalCode } } }
    : null,
});

describe("paidShipping", () => {
  const offers = [
    offer({ postalCode: "64000", choices: [live("standard", 150)] }),
    offer({ choices: [live("standard", 206), live("express", 222)] }),
  ];

  it("records the quoted choice the customer paid for, at their address", () => {
    expect(paidShipping(order(offers), session(22200))).toEqual({
      ok: true,
      fields: {
        shippingCentavos: 22200,
        totalCentavos: 72200,
        shippingPostalCode: "06700",
        shippingIssue: null,
        shippingQuote: {
          ...live("express", 222),
          source: "envia",
          extraMxn: 30,
          parcels,
        },
      },
    });
  });

  it("prefers the newest quote for that address", () => {
    const again = [
      ...offers,
      offer({ choices: [live("standard", 206)], extraMxn: 40 }),
    ];
    const r = paidShipping(order(again), session(20600));
    expect(r.ok && r.fields?.shippingQuote?.extraMxn).toBe(40);
  });

  it("never uses another address's quote: paid, with a staff warning", () => {
    // $150 was only quoted for 64000; the customer's address is 06700.
    const r = paidShipping(order(offers), session(15000));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.fields).toMatchObject({
      shippingCentavos: 15000,
      totalCentavos: 65000,
      shippingQuote: null,
      shippingPostalCode: "06700",
    });
    expect(r.fields?.shippingIssue).toMatch(
      /sin una cotización para el CP 06700/,
    );
  });

  it("flags a shipping order paid before any quote (no shipping charged)", () => {
    const r = paidShipping(order([]), session(0));
    expect(r.ok && r.fields?.shippingIssue).toMatch(/\$0\.00 de envío/);
  });

  it("refuses a payment whose products don't add up", () => {
    expect(
      paidShipping(order(offers), { ...session(20600), amount_total: 1 }).ok,
    ).toBe(false);
    expect(
      paidShipping(order(offers), { ...session(20600), currency: "usd" }).ok,
    ).toBe(false);
  });

  it("keeps older orders (no offers) to the shipping they were created with", () => {
    const older = {
      ...order(null),
      totalCentavos: 65000,
      shippingCentavos: 15000,
    };
    expect(paidShipping(older, session(15000))).toEqual({
      ok: true,
      fields: null,
    });
    expect(paidShipping(older, session(20600)).ok).toBe(false);
  });

  it("checks pickup orders against their total", () => {
    const pickup = {
      fulfillment: "pickup" as const,
      totalCentavos: 50000,
      shippingCentavos: 0,
      shippingOffers: null,
    };
    expect(paidShipping(pickup, session(0)).ok).toBe(true);
    expect(paidShipping(pickup, session(100)).ok).toBe(false);
  });
});
