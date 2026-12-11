import Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";
import type { OrderRecord, OrderStatus } from "./types";
import {
  EMAIL_IN_FLIGHT_MS,
  WEBHOOK_GRACE_MS,
  eventForSession,
  handleCheckoutEvent,
  verifyStripeEvent,
  webhookMissing,
  type WebhookDeps,
} from "./webhook";

function makeOrder(status: OrderStatus, extra: Partial<OrderRecord> = {}) {
  return {
    id: "o1",
    number: 1001,
    status,
    stage: "new",
    ownerUserId: "u1",
    ownerGuestId: null,
    email: null,
    name: null,
    phone: null,
    totalCentavos: 50000,
    fulfillment: "pickup",
    shippingCentavos: 0,
    shippingPostalCode: null,
    shippingQuote: null,
    shippingOffers: null,
    shippingIssue: null,
    shippingAddress: null,
    billing: null,
    carrier: null,
    trackingNumber: null,
    stripePaymentIntentId: null,
    notifiedAt: null,
    createdAt: new Date(),
    paidAt: null,
    lines: [],
    ...extra,
  } satisfies OrderRecord;
}

function event(
  type: string,
  session: Partial<Stripe.Checkout.Session>,
): Stripe.Event {
  return {
    type,
    data: {
      object: {
        object: "checkout.session",
        metadata: { orderId: "o1" },
        amount_total: 50000,
        currency: "mxn",
        payment_status: "paid",
        customer_details: {
          email: "a@example.com",
          name: "Ana",
          phone: "+528100000000",
        },
        payment_intent: "pi_1",
        ...session,
      },
    },
  } as unknown as Stripe.Event;
}

/** An in-memory order store that applies transitions like the SQL does. */
function deps(initial: OrderRecord) {
  let current = initial;
  const d = {
    getOrder: vi.fn<WebhookDeps["getOrder"]>(async () => current),
    transition: vi.fn<WebhookDeps["transition"]>(
      async (_id, from, to, fields) => {
        if (current.status !== from) return false;
        current = { ...current, ...fields, status: to };
        return true;
      },
    ),
    // Like the real onPaid, a successful run records that the email went out.
    onPaid: vi.fn<WebhookDeps["onPaid"]>(async () => {
      current = { ...current, notifiedAt: new Date() };
    }),
    log: vi.fn<WebhookDeps["log"]>(),
  } satisfies WebhookDeps;
  return { d, now: () => current };
}

describe("handleCheckoutEvent", () => {
  it("marks a card payment paid once, even if delivered twice", async () => {
    const { d, now } = deps(makeOrder("pending"));
    const e = event("checkout.session.completed", {});
    await handleCheckoutEvent(e, d);
    await handleCheckoutEvent(e, d);
    expect(now().status).toBe("paid");
    expect(now().email).toBe("a@example.com");
    expect(now().stripePaymentIntentId).toBe("pi_1");
    expect(d.onPaid).toHaveBeenCalledTimes(1);
  });

  it("retries the paid side effects while the email hasn't gone out", async () => {
    const { d } = deps(makeOrder("paid", { notifiedAt: null }));
    await handleCheckoutEvent(event("checkout.session.completed", {}), d);
    expect(d.transition).toHaveBeenCalled();
    expect(d.onPaid).toHaveBeenCalledTimes(1);
  });

  it("lets Stripe redeliver while a just-paid order's emails may be sending", async () => {
    const paidAt = new Date("2026-12-07T12:00:00Z");
    const { d } = deps(makeOrder("paid", { paidAt, notifiedAt: null }));
    const at = (ms: number) => () => new Date(paidAt.getTime() + ms);
    await expect(
      handleCheckoutEvent(event("checkout.session.completed", {}), {
        ...d,
        now: at(EMAIL_IN_FLIGHT_MS - 1),
      }),
    ).rejects.toThrow(/may still be sending/);
    expect(d.onPaid).not.toHaveBeenCalled();
    // The redelivery minutes later retries the email.
    await handleCheckoutEvent(event("checkout.session.completed", {}), {
      ...d,
      now: at(EMAIL_IN_FLIGHT_MS + 1),
    });
    expect(d.onPaid).toHaveBeenCalledTimes(1);
  });

  it("stays quiet when the other side confirmed the payment first", async () => {
    const { d, now } = deps(makeOrder("pending"));
    // Read as pending, but paid by the order page before our update.
    d.transition.mockImplementationOnce(async () => false);
    d.getOrder
      .mockImplementationOnce(async () => now())
      .mockImplementationOnce(async () => ({ ...now(), status: "paid" }));
    await handleCheckoutEvent(event("checkout.session.completed", {}), d);
    expect(d.onPaid).not.toHaveBeenCalled();
    expect(d.log).not.toHaveBeenCalled();
  });

  it("saves the address Stripe collected for a shipping order", async () => {
    const { d, now } = deps(
      makeOrder("pending", {
        fulfillment: "shipping",
        shippingCentavos: 15000,
        shippingPostalCode: "64000",
        totalCentavos: 65000,
      }),
    );
    await handleCheckoutEvent(
      event("checkout.session.completed", {
        amount_total: 65000,
        shipping_cost: {
          amount_total: 15000,
        } as Stripe.Checkout.Session["shipping_cost"],
        collected_information: {
          shipping_details: {
            name: "Ana López",
            address: {
              line1: "Av. Constitución 100",
              line2: "Col. Centro",
              city: "Monterrey",
              state: "NL",
              postal_code: "64000",
              country: "MX",
            },
          },
        } as Stripe.Checkout.Session["collected_information"],
      }),
      d,
    );
    expect(now().status).toBe("paid");
    expect(now().shippingAddress).toMatchObject({
      postalCode: "64000",
      city: "Monterrey",
    });
  });

  it("records the shipping the customer picked in the payment form", async () => {
    const choice = {
      speed: "express" as const,
      mxn: 222,
      days: 1,
      carrier: "estafeta",
      carrierName: "Estafeta",
      service: "express",
      serviceName: "Estafeta Siguiente Día",
      quoteMxn: 191.72,
    };
    const { d, now } = deps(
      makeOrder("pending", {
        fulfillment: "shipping",
        shippingCentavos: 15000,
        totalCentavos: 65000,
        shippingOffers: [
          {
            id: "offer-1",
            source: "envia",
            postalCode: "06700",
            extraMxn: 30,
            parcels: [],
            at: "2026-12-10T00:00:00Z",
            choices: [choice],
          },
        ],
      }),
    );
    await handleCheckoutEvent(
      event("checkout.session.completed", {
        amount_total: 72200,
        shipping_cost: {
          amount_total: 22200,
        } as Stripe.Checkout.Session["shipping_cost"],
        collected_information: {
          shipping_details: {
            name: "Ana",
            address: { postal_code: "06700", country: "MX" },
          },
        } as Stripe.Checkout.Session["collected_information"],
      }),
      d,
    );
    expect(now()).toMatchObject({
      status: "paid",
      shippingCentavos: 22200,
      totalCentavos: 72200,
      shippingPostalCode: "06700",
      shippingQuote: { speed: "express", carrierName: "Estafeta" },
    });
  });

  it("pays an order with unquoted shipping, but flags it for staff", async () => {
    const { d, now } = deps(
      makeOrder("pending", {
        fulfillment: "shipping",
        shippingCentavos: 0,
        totalCentavos: 50000,
        shippingOffers: [],
      }),
    );
    await handleCheckoutEvent(
      event("checkout.session.completed", {
        amount_total: 50100,
        shipping_cost: {
          amount_total: 100,
        } as Stripe.Checkout.Session["shipping_cost"],
      }),
      d,
    );
    // The money was taken: the order is paid, never left pending.
    expect(now().status).toBe("paid");
    expect(now().shippingIssue).toMatch(/sin una cotización/);
    expect(d.onPaid).toHaveBeenCalled();
    expect(d.log).toHaveBeenCalledWith(
      expect.stringContaining("unquoted shipping"),
    );
  });

  it("still refuses a payment whose products don't add up", async () => {
    const { d, now } = deps(
      makeOrder("pending", {
        fulfillment: "shipping",
        shippingCentavos: 0,
        totalCentavos: 50000,
        shippingOffers: [],
      }),
    );
    await handleCheckoutEvent(
      event("checkout.session.completed", {
        amount_total: 100,
        shipping_cost: {
          amount_total: 100,
        } as Stripe.Checkout.Session["shipping_cost"],
      }),
      d,
    );
    expect(now().status).toBe("pending");
    expect(d.log).toHaveBeenCalledWith(
      expect.stringContaining("amount mismatch"),
    );
  });

  it("does not repeat side effects once notified", async () => {
    const { d } = deps(makeOrder("paid", { notifiedAt: new Date() }));
    await handleCheckoutEvent(event("checkout.session.completed", {}), d);
    expect(d.onPaid).not.toHaveBeenCalled();
  });

  it("waits for a delayed method, then settles", async () => {
    const { d, now } = deps(makeOrder("pending"));
    await handleCheckoutEvent(
      event("checkout.session.completed", { payment_status: "unpaid" }),
      d,
    );
    expect(now().status).toBe("awaiting_payment");
    expect(d.onPaid).not.toHaveBeenCalled();
    await handleCheckoutEvent(
      event("checkout.session.async_payment_succeeded", {}),
      d,
    );
    expect(now().status).toBe("paid");
    expect(d.onPaid).toHaveBeenCalledTimes(1);
  });

  it("logs a paid session for an order that is not payable", async () => {
    const { d, now } = deps(makeOrder("canceled"));
    await handleCheckoutEvent(event("checkout.session.completed", {}), d);
    expect(now().status).toBe("canceled");
    expect(d.onPaid).not.toHaveBeenCalled();
    expect(d.log).toHaveBeenCalledWith(
      expect.stringContaining("checkout.session.completed"),
    );
    expect(d.log).toHaveBeenCalledWith(expect.stringContaining("canceled"));
  });

  it("refuses an amount that doesn't match the order", async () => {
    const { d, now } = deps(makeOrder("pending"));
    await handleCheckoutEvent(
      event("checkout.session.completed", { amount_total: 49999 }),
      d,
    );
    expect(now().status).toBe("pending");
    expect(d.log).toHaveBeenCalled();
  });

  it("refuses another currency", async () => {
    const { d, now } = deps(makeOrder("pending"));
    await handleCheckoutEvent(
      event("checkout.session.completed", { currency: "usd" }),
      d,
    );
    expect(now().status).toBe("pending");
  });

  it("cancels an expired session", async () => {
    const { d, now } = deps(makeOrder("pending"));
    await handleCheckoutEvent(
      event("checkout.session.expired", { payment_status: "unpaid" }),
      d,
    );
    expect(now().status).toBe("canceled");
  });

  it("ignores unknown orders and other events", async () => {
    const { d } = deps(makeOrder("pending"));
    d.getOrder.mockResolvedValueOnce(null);
    await handleCheckoutEvent(event("checkout.session.completed", {}), d);
    await handleCheckoutEvent(event("customer.created", {}), d);
    expect(d.transition).not.toHaveBeenCalled();
  });
});

describe("verifyStripeEvent", () => {
  const stripe = new Stripe("sk_test_unit");
  const secret = "whsec_unit";
  const payload = JSON.stringify({
    id: "evt_1",
    object: "event",
    type: "checkout.session.expired",
    data: { object: {} },
  });

  it("accepts a correctly signed body", () => {
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret,
    });
    expect(verifyStripeEvent(stripe, payload, signature, secret)?.id).toBe(
      "evt_1",
    );
  });

  it("rejects a bad or missing signature", () => {
    expect(verifyStripeEvent(stripe, payload, "t=1,v1=bad", secret)).toBeNull();
    expect(verifyStripeEvent(stripe, payload, null, secret)).toBeNull();
  });
});

describe("eventForSession", () => {
  const session = (status: Stripe.Checkout.Session.Status) =>
    ({
      object: "checkout.session",
      status,
      metadata: { orderId: "o1" },
    }) as unknown as Stripe.Checkout.Session;

  it("maps a complete session to checkout.session.completed", () => {
    const e = eventForSession(session("complete"));
    expect(e?.type).toBe("checkout.session.completed");
    expect(e?.data.object).toMatchObject({ metadata: { orderId: "o1" } });
  });

  it("maps an expired session to checkout.session.expired", () => {
    expect(eventForSession(session("expired"))?.type).toBe(
      "checkout.session.expired",
    );
  });

  it("does nothing while the session is still open", () => {
    expect(eventForSession(session("open"))).toBeNull();
  });

  it("marks the order paid through the same handler as the webhook", async () => {
    const { d, now } = deps(makeOrder("pending"));
    const e = eventForSession({
      ...(event("checkout.session.completed", {}).data
        .object as Stripe.Checkout.Session),
      status: "complete",
    });
    await handleCheckoutEvent(e!, d);
    expect(now().status).toBe("paid");
    expect(d.onPaid).toHaveBeenCalledTimes(1);
    // The webhook arriving afterwards changes nothing.
    await handleCheckoutEvent(event("checkout.session.completed", {}), d);
    expect(d.onPaid).toHaveBeenCalledTimes(1);
  });
});

describe("webhookMissing", () => {
  const paidAt = new Date("2026-12-07T12:00:00Z");
  const later = (ms: number) => new Date(paidAt.getTime() + ms);

  it("warns once a paid order has gone the grace period without a webhook", () => {
    const order = { status: "paid" as const, paidAt };
    expect(webhookMissing(order, null, later(WEBHOOK_GRACE_MS + 1))).toBe(true);
    expect(webhookMissing(order, null, later(WEBHOOK_GRACE_MS - 1))).toBe(
      false,
    );
  });

  it("is quiet when a webhook arrived, or the order isn't paid", () => {
    const now = later(WEBHOOK_GRACE_MS * 10);
    expect(webhookMissing({ status: "paid", paidAt }, paidAt, now)).toBe(false);
    expect(webhookMissing({ status: "pending", paidAt: null }, null, now)).toBe(
      false,
    );
  });
});
