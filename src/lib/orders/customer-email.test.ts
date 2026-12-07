import { describe, expect, it } from "vitest";
import { renderCustomerEmail } from "./customer-email";
import type { OrderRecord } from "./types";

const order: OrderRecord = {
  id: "0b6f7c1e-0000-4000-8000-000000000001",
  number: 1042,
  status: "paid",
  stage: "new",
  ownerUserId: null,
  ownerGuestId: "g1",
  email: "cliente@example.com",
  name: "Ana <b>López</b>",
  phone: "+528112345678",
  totalCentavos: 123400,
  fulfillment: "pickup",
  shippingCentavos: 0,
  shippingPostalCode: null,
  shippingAddress: null,
  carrier: null,
  trackingNumber: null,
  stripePaymentIntentId: "pi_123",
  notifiedAt: null,
  createdAt: new Date("2026-12-02T18:00:00Z"),
  paidAt: new Date("2026-12-02T18:01:00Z"),
  lines: [
    {
      cartLineId: "l1",
      position: 0,
      kind: "digital-label",
      title: "Etiquetas <i>personalizadas</i>",
      details: ["Satín brillante", "2 in × 2 in"],
      quantity: 2,
      unitCentavos: 61700,
      designFileId: "f1",
    },
  ],
};
const opts = { origin: "https://etiquetaya.example" };

describe("renderCustomerEmail", () => {
  it("has the exact subject for every stage", () => {
    expect(renderCustomerEmail(order, "new", opts).subject).toBe(
      "Recibimos tu pedido EY-1042",
    );
    expect(renderCustomerEmail(order, "in_production", opts).subject).toBe(
      "Tu pedido EY-1042 está en producción",
    );
    expect(renderCustomerEmail(order, "ready", opts).subject).toBe(
      "Tu pedido EY-1042 está listo",
    );
    expect(renderCustomerEmail(order, "delivered", opts).subject).toBe(
      "Tu pedido EY-1042 fue entregado",
    );
  });

  it("links back to the order page in HTML and text", () => {
    const { html, text } = renderCustomerEmail(order, "ready", opts);
    const url = `https://etiquetaya.example/pedido/${order.id}`;
    expect(html).toContain(`href="${url}"`);
    expect(html).toContain("Ver mi pedido");
    expect(text).toContain(url);
  });

  it("shows the order's progress like the admin status card", () => {
    const { html, text } = renderCustomerEmail(order, "ready", opts);
    for (const label of [
      "Nuevo",
      "En producción",
      "Listo para recoger",
      "Entregado",
    ]) {
      expect(html).toContain(label);
    }
    expect(text).toContain(
      "✓ Nuevo  →  ✓ En producción  →  ● Listo para recoger  →  ○ Entregado",
    );
  });

  it("signs the order link when given a token", () => {
    const { html, text } = renderCustomerEmail(order, "ready", {
      ...opts,
      token: "abc_123-XYZ",
    });
    const url = `https://etiquetaya.example/pedido/${order.id}?t=abc_123-XYZ`;
    expect(html).toContain(`href="${url}"`);
    expect(text).toContain(url);
  });

  it("lists the lines and total only in the confirmation", () => {
    const confirmation = renderCustomerEmail(order, "new", opts);
    expect(confirmation.html).toContain("$1,234.00");
    expect(confirmation.text).toContain("$1,234.00");
    const later = renderCustomerEmail(order, "in_production", opts);
    expect(later.html).not.toContain("$1,234.00");
  });

  it("escapes customer-provided text", () => {
    const { html } = renderCustomerEmail(order, "new", opts);
    expect(html).not.toContain("<i>personalizadas</i>");
    expect(html).toContain("&lt;i&gt;personalizadas&lt;/i&gt;");
  });

  it("never breaks a style attribute with double quotes", () => {
    const { html } = renderCustomerEmail(order, "new", opts);
    for (const [, style] of html.matchAll(/style="([^"]*)"/g)) {
      expect(style).not.toContain('"');
    }
    expect(html).toContain("'Segoe UI'");
  });

  it("does not link staff-only design downloads", () => {
    const { html, text } = renderCustomerEmail(order, "new", opts);
    expect(html).not.toContain("/api/design-files/");
    expect(text).not.toContain("/api/design-files/");
  });
});

describe("shipping orders", () => {
  const shipped = {
    ...order,
    fulfillment: "shipping" as const,
    shippingCentavos: 15000,
    shippingPostalCode: "64000",
    shippingAddress: {
      name: "Ana López",
      line1: "Av. Constitución 100",
      line2: "Col. Centro",
      city: "Monterrey",
      state: "NL",
      postalCode: "64000",
      country: "MX",
    },
    carrier: "Estafeta",
    trackingNumber: "ABC123",
  };
  const opts = { origin: "https://x.test" };

  it("says it is on its way, with carrier and tracking", () => {
    const mail = renderCustomerEmail(shipped, "ready", opts);
    expect(mail.subject).toContain("va en camino");
    expect(mail.text).toContain("Estafeta");
    expect(mail.text).toContain("ABC123");
    expect(mail.text).toContain("Enviado");
  });

  it("shows the address and shipping in the confirmation", () => {
    const mail = renderCustomerEmail(shipped, "new", opts);
    expect(mail.text).toContain("Envío a domicilio");
    expect(mail.text).toContain("64000 Monterrey, NL");
    expect(mail.text).toContain("Envío: $150.00");
  });

  it("keeps the pickup copy for pickup orders", () => {
    const mail = renderCustomerEmail(order, "ready", opts);
    expect(mail.subject).toContain("está listo");
    expect(mail.text).toContain("Listo para recoger");
  });
});
