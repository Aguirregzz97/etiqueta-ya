import { describe, expect, it } from "vitest";
import { formatCentavos, renderShopEmail } from "./email";
import type { PrintFacts } from "@/lib/print/facts";
import type { OrderRecord } from "./types";

const order: OrderRecord = {
  id: "o1",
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
  shippingQuote: null,
  shippingOffers: null,
  shippingIssue: null,
  shippingAddress: null,
  billing: null,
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
      title: "Etiquetas personalizadas",
      details: ["Satín brillante", "2 in × 2 in"],
      quantity: 2,
      unitCentavos: 61700,
      designFileId: "f1",
    },
  ],
};

const digitalFacts: PrintFacts = {
  kind: "digital",
  ok: true,
  sheets: 24,
  perSheet: 21,
  version: 0,
  quantity: 2,
  material: "BOPP blanco",
  laminate: "Laminado mate",
  files: [
    {
      label: "Planilla (PDF)",
      path: "/api/admin/pedidos/o1/lineas/0/planilla.pdf",
      primary: true,
    },
    {
      label: "Corte (PLT)",
      path: "/api/admin/pedidos/o1/lineas/0/corte.plt",
      primary: false,
    },
  ],
  notices: [
    { tone: "warn", text: "Este diseño (CDR) no se coloca solo: a mano." },
  ],
};
const contact = { email: "hola@etiquetaya.mx", whatsapp: null };
const extras = {
  token: "tok",
  facts: { 0: digitalFacts },
  thumbs: { 0: { widthPx: 300, heightPx: 600 } },
  contact,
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
    ...extras,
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

describe("renderShopEmail (layout)", () => {
  const opts = {
    origin: "https://etiquetaya.com",
    stripeTestMode: true,
    ...extras,
  };
  const full = renderShopEmail(order, opts);

  it("uses the brand color inline and no oklch", () => {
    expect(full.html).toContain("#2955d3");
    expect(full.html).not.toContain("oklch");
    expect(full.html).not.toContain("<style");
  });
  it("keeps every style attribute intact (no inner double quotes)", () => {
    expect(full.html).not.toContain('"Segoe');
    for (const m of full.html.matchAll(/style="([^"]*)"/g)) {
      expect(m[1]).not.toMatch(/[<>]/);
    }
    expect(full.html).not.toMatch(/style="[^"]*"[a-z]/);
    expect(full.html).toContain("'Segoe UI'");
  });
  it("has a plain-text version", () => {
    expect(full.text).toContain("EY-1042");
    expect(full.text).toContain("$1,234.00");
    expect(full.text).toContain("https://etiquetaya.com/api/design-files/f1");
  });
  it("escapes line titles and details", () => {
    const evil = renderShopEmail(
      {
        ...order,
        lines: [{ ...order.lines[0], title: "<i>X</i>", details: ['a"<b>'] }],
      },
      opts,
    );
    expect(evil.html).toContain("&lt;i&gt;X&lt;/i&gt;");
    expect(evil.html).toContain("a&quot;&lt;b&gt;");
    expect(evil.html).not.toContain("<i>X</i>");
  });
  it("omits the Stripe button without a payment intent", () => {
    const r = renderShopEmail({ ...order, stripePaymentIntentId: null }, opts);
    expect(r.html).not.toContain("Ver pago en Stripe");
    expect(r.text).not.toContain("stripe.com");
  });
  it("omits the design note when no line has a design", () => {
    const r = renderShopEmail(
      { ...order, lines: [{ ...order.lines[0], designFileId: null }] },
      { ...opts, facts: {} },
    );
    expect(r.html).not.toContain("Diseño original");
    expect(r.html).not.toContain("personal de la tienda");
    expect(full.html).toContain("personal de la tienda");
  });
});

it("shows shipping and the address for a shipping order", () => {
  const mail = renderShopEmail(
    {
      ...order,
      fulfillment: "shipping",
      shippingCentavos: 15000,
      shippingPostalCode: "64000",
      shippingAddress: {
        name: "Ana López",
        line1: "Av. Constitución 100",
        line2: null,
        city: "Monterrey",
        state: "NL",
        postalCode: "64000",
        country: "MX",
      },
    },
    { origin: "https://x.test", stripeTestMode: true, ...extras },
  );
  expect(mail.text).toContain("Entrega: Envío a domicilio");
  expect(mail.text).toContain("Av. Constitución 100");
  expect(mail.text).toContain("Envío: $150.00");
  expect(mail.html).not.toContain("Recoger en tienda");
});

describe("renderShopEmail (work order)", () => {
  const opts = {
    origin: "https://etiquetaya.example",
    stripeTestMode: false,
    ...extras,
  };

  it("is a work order: facts, print files and the design for each label line", () => {
    const { html, text } = renderShopEmail(order, opts);
    expect(html).toContain("Para imprimir");
    expect(html).toContain("48 planillas");
    expect(html).toContain("(2 × 24)");
    expect(html).toContain("21 por planilla");
    expect(html).toContain("A color");
    expect(html).toContain("BOPP blanco");
    expect(html).toContain(
      'href="https://etiquetaya.example/api/admin/pedidos/o1/lineas/0/planilla.pdf"',
    );
    expect(html).toContain("Corte (PLT)");
    expect(html).toContain("Diseño original");
    expect(html).toContain("/api/pedidos/o1/lineas/0/miniatura?t=tok");
    expect(html).toContain('width="32" height="64"');
    expect(html).toContain("(digital)");
    expect(html).toContain("no se coloca solo");
    expect(text).toContain(
      "Planilla (PDF): https://etiquetaya.example/api/admin/pedidos/o1/lineas/0/planilla.pdf",
    );
  });

  it("opens the order in the panel", () => {
    expect(renderShopEmail(order, opts).html).toContain(
      'href="https://etiquetaya.example/admin/pedidos/o1"',
    );
  });

  it("shows catalog lines as plain rows", () => {
    const withCatalog = {
      ...order,
      lines: [
        {
          ...order.lines[0],
          kind: "catalog",
          designFileId: null,
          title: "Rollos",
        },
      ],
    };
    const { html } = renderShopEmail(withCatalog, { ...opts, facts: {} });
    expect(html).toContain("Rollos");
    expect(html).not.toContain("Para imprimir");
  });
});

it("shows no thumbnail where the line has none stored", () => {
  const { html } = renderShopEmail(order, {
    origin: "https://x.test",
    stripeTestMode: true,
    ...extras,
    thumbs: {},
  });
  expect(html).not.toContain("/miniatura");
  expect(html).toContain("Para imprimir");
});
