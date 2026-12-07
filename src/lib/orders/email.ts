// The "new order" email to the shop. Pure: returns subject, HTML and text.
import { C, FONT, button, escapeHtml } from "./email-parts";
import { addressLines } from "@/lib/shipping/delivery";
import { orderLabel, type OrderRecord } from "./types";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

export function formatCentavos(centavos: number): string {
  return mxn.format(centavos / 100);
}

export function renderShopEmail(
  order: OrderRecord,
  opts: { origin: string; stripeTestMode: boolean },
): { subject: string; html: string; text: string } {
  const label = orderLabel(order.number);
  const total = formatCentavos(order.totalCentavos);
  const e = (value: string | null) => escapeHtml(value ?? "—");
  const designUrl = (id: string) =>
    `${opts.origin}/api/design-files/${encodeURIComponent(id)}`;
  const stripeUrl = order.stripePaymentIntentId
    ? `https://dashboard.stripe.com/${opts.stripeTestMode ? "test/" : ""}payments/${encodeURIComponent(order.stripePaymentIntentId)}`
    : null;
  const anyDesign = order.lines.some((l) => l.designFileId);
  const deliveryText =
    order.fulfillment === "shipping"
      ? "Envío a domicilio"
      : "Recoger en tienda";
  const address =
    order.fulfillment === "shipping" && order.shippingAddress
      ? addressLines(order.shippingAddress)
      : [];
  const shippingTotal =
    order.shippingCentavos > 0 ? formatCentavos(order.shippingCentavos) : null;

  const secondary = `font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted}`;
  const body = `font-family:${FONT};font-size:15px;line-height:22px;color:${C.text}`;

  const contact = (name: string, value: string | null, link: string | null) =>
    `<tr><td style="${secondary};padding:2px 12px 2px 0;white-space:nowrap">${name}</td><td style="${body};padding:2px 0">${
      value && link
        ? `<a href="${link}" style="color:${C.primary};text-decoration:none">${escapeHtml(value)}</a>`
        : e(value)
    }</td></tr>`;

  const lineRows = order.lines
    .map((line) => {
      const download = line.designFileId
        ? button(designUrl(line.designFileId), "Descargar diseño")
        : "";
      return `<tr><td style="padding:14px 0;border-top:1px solid ${C.border};vertical-align:top"><div style="${body};font-weight:700">${e(line.title)}</div><div style="${secondary}">${e(line.details.join(" · "))}</div><div style="${secondary}">Cantidad: ${line.quantity}</div>${download}</td><td align="right" style="padding:14px 0 14px 12px;border-top:1px solid ${C.border};vertical-align:top;white-space:nowrap"><div style="${body};font-weight:600">${formatCentavos(line.unitCentavos * line.quantity)}</div><div style="${secondary}">${formatCentavos(line.unitCentavos)} c/u</div></td></tr>`;
    })
    .join("");

  const designNote = anyDesign
    ? `<p style="${secondary};font-size:12px;margin:0 0 16px">Requiere iniciar sesión como personal de la tienda.</p>`
    : "";
  const payment = stripeUrl ? button(stripeUrl, "Ver pago en Stripe") : "";
  const phoneLink = order.phone
    ? `tel:${encodeURIComponent(order.phone)}`
    : null;
  const mailLink = order.email
    ? `mailto:${encodeURIComponent(order.email)}`
    : null;

  const html = `<!doctype html>
<html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Pedido ${label}</title></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page}">Pedido ${label} · ${total} · ${escapeHtml(deliveryText)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
<tr><td style="background:${C.primary};border-radius:12px 12px 0 0;padding:20px 24px;border-bottom:3px solid ${C.accent}"><div style="font-family:${FONT};font-size:22px;font-weight:700;color:#ffffff">EtiquetaYa</div><div style="font-family:${FONT};font-size:14px;color:#ffffff">Nuevo pedido ${label}</div></td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.border};border-top:0;border-radius:0 0 12px 12px;padding:24px">
<div style="${secondary};font-weight:700;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px">Cliente</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0">${contact("Nombre", order.name, null)}${contact("Correo", order.email, mailLink)}${contact("Teléfono", order.phone, phoneLink)}${contact("Entrega", deliveryText, null)}</table>${address.length ? `<div style="${body};margin-top:6px">${address.map(escapeHtml).join("<br>")}</div>` : ""}
<div style="height:20px;line-height:20px">&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${lineRows}</table>
${designNote}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${shippingTotal ? `<tr><td style="padding:8px 0;${secondary}">Envío</td><td align="right" style="padding:8px 0;${body}">${shippingTotal}</td></tr>` : ""}<tr><td style="padding-top:14px;border-top:2px solid ${C.border};${body}">Total (IVA incluido)</td><td align="right" style="padding-top:14px;border-top:2px solid ${C.border};font-family:${FONT};font-size:24px;line-height:30px;font-weight:700;color:${C.text}">${total}</td></tr></table>
${payment}
</td></tr>
<tr><td align="center" style="padding:16px 12px;${secondary};font-size:12px">EtiquetaYa · Monterrey, N.L.<br>Este correo se envió automáticamente al recibir un pago.</td></tr>
</table></td></tr></table>
</body></html>`;

  const textLines = order.lines.flatMap((line) => [
    `- ${line.title}`,
    ...(line.details.length ? [`  ${line.details.join(" · ")}`] : []),
    `  Cantidad: ${line.quantity} · ${formatCentavos(line.unitCentavos)} c/u · ${formatCentavos(line.unitCentavos * line.quantity)}`,
    ...(line.designFileId
      ? [`  Descargar diseño: ${designUrl(line.designFileId)}`]
      : []),
  ]);
  const text = [
    `Nuevo pedido ${label}`,
    "",
    "Cliente",
    `Nombre: ${order.name ?? "—"}`,
    `Correo: ${order.email ?? "—"}`,
    `Teléfono: ${order.phone ?? "—"}`,
    `Entrega: ${deliveryText}`,
    ...address.map((l) => `  ${l}`),
    "",
    ...textLines,
    ...(anyDesign
      ? ["", "Los diseños requieren iniciar sesión como personal de la tienda."]
      : []),
    "",
    ...(shippingTotal ? [`Envío: ${shippingTotal}`] : []),
    `Total (IVA incluido): ${total}`,
    ...(stripeUrl ? ["", `Ver pago en Stripe: ${stripeUrl}`] : []),
    "",
    "EtiquetaYa · Monterrey, N.L.",
    "Este correo se envió automáticamente al recibir un pago.",
  ].join("\n");

  return { subject: `Nuevo pedido ${label} · ${total}`, html, text };
}
