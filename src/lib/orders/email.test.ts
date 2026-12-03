import { describe, expect, it } from "vitest";
import { formatCentavos, renderShopEmail } from "./email";
import type { OrderRecord } from "./types";

const order: OrderRecord = {
  id: "o1",
  number: 1042,
  status: "paid",
  ownerUserId: null,
  ownerGuestId: "g1",
  email: "cliente@example.com",
  name: "Ana <b>López</b>",
  phone: "+528112345678",
  totalCentavos: 123400,
  stripePaymentIntentId: "pi_123",
  notifiedAt: null,
  createdAt: new Date("2026-12-02T18:00:00Z"),
  paidAt: new Date("2026-12-02T18:01:00Z"),
  lines: [
    {
      cartLineId: "l1",
      position: 0,
      kind: "digital-label",
      title: "Etiquetas personalizadas",
      details: ["Satín brillante", "2 in × 2 in"],
      quantity: 2,
      unitCentavos: 61700,
      designFileId: "f1",
    },
  ],
};

describe("formatCentavos", () => {
  it("formats MXN", () => {
    expect(formatCentavos(123400)).toBe("$1,234.00");
  });
});

describe("renderShopEmail", () => {
  const { subject, html } = renderShopEmail(order, {
    origin: "https://etiquetaya.com",
    stripeTestMode: true,
  });

  it("names the order and total in the subject", () => {
    expect(subject).toBe("Nuevo pedido EY-1042 · $1,234.00");
  });
  it("escapes customer text", () => {
    expect(html).toContain("Ana &lt;b&gt;López&lt;/b&gt;");
    expect(html).not.toContain("<b>López</b>");
  });
  it("links each design file and the Stripe payment", () => {
    expect(html).toContain('href="https://etiquetaya.com/api/design-files/f1"');
    expect(html).toContain(
      'href="https://dashboard.stripe.com/test/payments/pi_123"',
    );
  });
  it("lists lines and pickup", () => {
    expect(html).toContain("Etiquetas personalizadas");
    expect(html).toContain("Satín brillante · 2 in × 2 in");
    expect(html).toContain("Recoger en tienda");
    expect(html).toContain("$617.00");
  });
});
