import { describe, expect, it, vi } from "vitest";
import { PICKUP_PLACE } from "@/lib/pickup";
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
      title: "Etiquetas <i>personalizadas</i>",
      details: ["Satín brillante", "2 in × 2 in"],
      quantity: 2,
      unitCentavos: 61700,
      designFileId: "f1",
    },
  ],
};
const contact = { email: "hola@etiquetaya.mx", whatsapp: "+52 81 1022 3215" };
const opts = { origin: "https://etiquetaya.example", contact };

describe("renderCustomerEmail", () => {
  it("has the exact subject for every stage", () => {
    expect(renderCustomerEmail(order, "new", opts).subject).toBe(
      "Recibimos tu pedido EY-1042",
    );
    expect(renderCustomerEmail(order, "in_production", opts).subject).toBe(
      "Tu pedido EY-1042 está en producción",
    );
    expect(renderCustomerEmail(order, "ready", opts).subject).toBe(
      "Tu pedido EY-1042 está listo para recoger",
    );
    expect(renderCustomerEmail(order, "delivered", opts).subject).toBe(
      "Tu pedido EY-1042 fue entregado",
    );
  });

  it("leads with the logo, from the public production site when known", () => {
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    expect(renderCustomerEmail(order, "new", opts).html).toContain(
      'src="https://etiquetaya.example/brand/etiquetaya-logo-email.png"',
    );
    // A preview's own address is behind Vercel's login: use production.
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "etiqueta-ya.vercel.app");
    const { html } = renderCustomerEmail(order, "new", opts);
    expect(html).toContain(
      'src="https://etiqueta-ya.vercel.app/brand/etiquetaya-logo-email.png"',
    );
    // Mail that blocks images still shows the name.
    expect(html).toContain('alt="EtiquetaYa"');
    vi.unstubAllEnvs();
  });

  it("links back to the order page in HTML and text", () => {
    const { html, text } = renderCustomerEmail(order, "ready", opts);
    const url = `https://etiquetaya.example/pedido/${order.id}`;
    expect(html).toContain(`href="${url}"`);
    expect(html).toContain("Ver mi pedido");
    expect(text).toContain(url);
  });

  it("shows a horizontal progress bar and its text twin", () => {
    const { html, text } = renderCustomerEmail(order, "ready", opts);
    for (const label of [
      "Recibido",
      "En producción",
      "Listo para recoger",
      "Entregado",
    ]) {
      expect(html).toContain(label);
    }
    expect(text).toContain(
      "✓ Recibido  →  ✓ En producción  →  ● Listo para recoger  →  ○ Entregado",
    );
  });

  it("greets by first name and says what's next", () => {
    const { html, text } = renderCustomerEmail(
      { ...order, name: "Andrea López" },
      "new",
      opts,
    );
    expect(html).toContain("¡Gracias, Andrea!");
    expect(html).toContain("¿Qué sigue?");
    expect(text).toContain("3 días hábiles");
    const shipped = renderCustomerEmail(
      { ...order, fulfillment: "shipping" },
      "new",
      opts,
    );
    expect(shipped.text).toContain("unos 2 días más");
  });

  it("falls back when there's no name", () => {
    expect(
      renderCustomerEmail({ ...order, name: null }, "new", opts).html,
    ).toContain("¡Gracias por tu pedido!");
  });

  it("shows design thumbnails on label lines only, with the order token", () => {
    const withCatalog = {
      ...order,
      lines: [
        ...order.lines,
        {
          ...order.lines[0],
          position: 1,
          kind: "catalog",
          designFileId: null,
          title: "Rollos",
        },
      ],
    };
    const { html } = renderCustomerEmail(withCatalog, "new", {
      ...opts,
      token: "tok",
      thumbs: { 0: { widthPx: 1600, heightPx: 400 } },
    });
    expect(html).toContain(`/api/pedidos/${order.id}/lineas/0/miniatura?t=tok`);
    expect(html).not.toContain("/lineas/1/miniatura");
    // Fitted inside 64 × 64 at the design's own proportion (4:1).
    expect(html).toContain('width="64" height="16"');
  });

  it("shows no image for a label line without a stored thumbnail", () => {
    const { html } = renderCustomerEmail(order, "new", {
      ...opts,
      token: "tok",
      thumbs: {},
    });
    expect(html).not.toContain("/miniatura");
  });

  it("doesn't promise labels to an order without them", () => {
    const catalogOnly = {
      ...order,
      lines: [{ ...order.lines[0], kind: "catalog", designFileId: null }],
    };
    const { text } = renderCustomerEmail(catalogOnly, "new", opts);
    expect(text).not.toContain("Tus etiquetas");
    expect(text).toContain("Preparamos tu pedido");
  });

  it("tells the customer about a refund", () => {
    const { subject, html, text } = renderCustomerEmail(
      order,
      "refunded",
      opts,
    );
    expect(subject).toBe("Reembolsamos tu pedido EY-1042");
    // Refunds can be partial: the amount is Stripe's receipt's job.
    expect(text).not.toContain("$1,234.00");
    expect(text).toContain("5 a 10 días hábiles");
    expect(html).not.toContain("Recibido");
    expect(html).toContain("Ver mi pedido");
  });

  it("ends with how to reach the shop", () => {
    const { html, text } = renderCustomerEmail(order, "in_production", opts);
    expect(html).toContain("mailto:hola@etiquetaya.mx");
    expect(html).toContain("https://wa.me/528110223215");
    expect(text).toContain("hola@etiquetaya.mx");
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
  const opts = { origin: "https://x.test", contact };

  it("says it is on its way, with carrier and tracking", () => {
    const mail = renderCustomerEmail(shipped, "ready", opts);
    expect(mail.subject).toContain("va en camino");
    expect(mail.text).toContain("Estafeta");
    expect(mail.text).toContain("ABC123");
    expect(mail.text).toContain("Enviado");
  });

  it("links the tracking page when there is one, only on its way", () => {
    const url = "https://envia.com/rastreo?label=ABC123&cntry_code=mx";
    const mail = renderCustomerEmail(shipped, "ready", {
      ...opts,
      trackUrl: url,
    });
    expect(mail.html).toContain("Rastrear envío");
    expect(mail.html).toContain("label=ABC123&amp;cntry_code=mx");
    expect(mail.text).toContain(`Rastrear envío: ${url}`);
    const later = renderCustomerEmail(shipped, "delivered", {
      ...opts,
      trackUrl: url,
    });
    expect(later.text).not.toContain("Rastrear envío");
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

  it("says where to pick it up, with directions, when it's ready", () => {
    const mail = renderCustomerEmail(order, "ready", opts);
    for (const part of [mail.html, mail.text]) {
      expect(part).toContain("C. Joaquín García 256");
      expect(part).toContain("64380 Monterrey, N.L.");
      expect(part).toContain(PICKUP_PLACE.mapsUrl);
    }
    expect(mail.html).toContain("Cómo llegar");
    expect(mail.text).toContain("Horario: Lunes a viernes, 8:30 a 18:00");
    expect(mail.text).toContain("Menciona tu número de pedido");
    // Shipping orders get no branch address.
    const sent = renderCustomerEmail(shipped, "ready", opts);
    expect(sent.text).not.toContain("Joaquín García");
  });

  it("leaves the branch out once it no longer matters", () => {
    for (const stage of ["in_production", "delivered", "refunded"] as const) {
      const mail = renderCustomerEmail({ ...order, stage }, stage, opts);
      expect(mail.text).not.toContain("Joaquín García");
      expect(mail.html).not.toContain(PICKUP_PLACE.mapsUrl);
    }
  });

  it("puts the branch and directions in the pickup confirmation", () => {
    const mail = renderCustomerEmail(order, "new", opts);
    expect(mail.text).toContain("Recoger en nuestra sucursal");
    expect(mail.text).toContain("Burócratas del Estado");
    expect(mail.text).toContain(`Cómo llegar: ${PICKUP_PLACE.mapsUrl}`);
    expect(mail.html).toContain(`href="${PICKUP_PLACE.mapsUrl}"`);
  });
});
