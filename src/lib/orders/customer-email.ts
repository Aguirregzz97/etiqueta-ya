// The emails a customer gets as their order moves. Pure: subject, HTML, text.
import { formatCentavos } from "./email";
import { C, FONT, button, escapeHtml } from "./email-parts";
import type { Stage } from "./stages";
import { orderLabel, type OrderRecord } from "./types";

export type EmailStage = Exclude<Stage, "refunded">;

const COPY: Record<
  EmailStage,
  { subject: (label: string) => string; heading: string; message: string }
> = {
  new: {
    subject: (l) => `Recibimos tu pedido ${l}`,
    heading: "¡Gracias por tu pedido!",
    message:
      "Recibimos tu pago. Te avisaremos cuando tu pedido entre a producción.",
  },
  in_production: {
    subject: (l) => `Tu pedido ${l} está en producción`,
    heading: "Tu pedido está en producción",
    message:
      "Ya estamos imprimiendo tus etiquetas. Te avisaremos cuando esté listo.",
  },
  ready: {
    subject: (l) => `Tu pedido ${l} está listo`,
    heading: "Tu pedido está listo",
    message: "Te contactaremos para coordinar la entrega.",
  },
  delivered: {
    subject: (l) => `Tu pedido ${l} fue entregado`,
    heading: "Tu pedido fue entregado",
    message:
      "Gracias por comprar en EtiquetaYa. Si necesitas algo más, escríbenos.",
  },
};

export function renderCustomerEmail(
  order: OrderRecord,
  stage: EmailStage,
  opts: { origin: string },
): { subject: string; html: string; text: string } {
  const label = orderLabel(order.number);
  const copy = COPY[stage];
  const orderUrl = `${opts.origin}/pedido/${encodeURIComponent(order.id)}`;
  const total = formatCentavos(order.totalCentavos);
  const withLines = stage === "new";

  const secondary = `font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted}`;
  const body = `font-family:${FONT};font-size:15px;line-height:22px;color:${C.text}`;

  const lineRows = order.lines
    .map(
      (line) =>
        `<tr><td style="padding:12px 0;border-top:1px solid ${C.border};vertical-align:top"><div style="${body};font-weight:700">${escapeHtml(line.title)}</div><div style="${secondary}">${escapeHtml(line.details.join(" · "))}</div><div style="${secondary}">Cantidad: ${line.quantity}</div></td><td align="right" style="padding:12px 0 12px 12px;border-top:1px solid ${C.border};vertical-align:top;white-space:nowrap;${body};font-weight:600">${formatCentavos(line.unitCentavos * line.quantity)}</td></tr>`,
    )
    .join("");
  const summary = withLines
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px">${lineRows}<tr><td style="padding-top:12px;border-top:2px solid ${C.border};${body}">Total (IVA incluido)</td><td align="right" style="padding-top:12px;border-top:2px solid ${C.border};font-family:${FONT};font-size:20px;font-weight:700;color:${C.text}">${total}</td></tr></table>`
    : "";

  const html = `<!doctype html>
<html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(copy.subject(label))}</title></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page}">${escapeHtml(copy.message)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
<tr><td style="background:${C.primary};border-radius:12px 12px 0 0;padding:20px 24px;border-bottom:3px solid ${C.accent}"><div style="font-family:${FONT};font-size:22px;font-weight:700;color:#ffffff">EtiquetaYa</div><div style="font-family:${FONT};font-size:14px;color:#ffffff">Pedido ${label}</div></td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.border};border-top:0;border-radius:0 0 12px 12px;padding:24px">
<div style="font-family:${FONT};font-size:20px;line-height:28px;font-weight:700;color:${C.text}">${escapeHtml(copy.heading)}</div>
<p style="${body};margin:8px 0 0">${escapeHtml(copy.message)}</p>
${summary}
${button(orderUrl, "Ver mi pedido")}
</td></tr>
<tr><td align="center" style="padding:16px 12px;${secondary};font-size:12px">EtiquetaYa · Monterrey, N.L.</td></tr>
</table></td></tr></table>
</body></html>`;

  const text = [
    `${copy.heading} · Pedido ${label}`,
    "",
    copy.message,
    ...(withLines
      ? [
          "",
          ...order.lines.flatMap((line) => [
            `- ${line.title}`,
            ...(line.details.length ? [`  ${line.details.join(" · ")}`] : []),
            `  Cantidad: ${line.quantity} · ${formatCentavos(line.unitCentavos * line.quantity)}`,
          ]),
          "",
          `Total (IVA incluido): ${total}`,
        ]
      : []),
    "",
    `Ver mi pedido: ${orderUrl}`,
    "",
    "EtiquetaYa · Monterrey, N.L.",
  ].join("\n");

  return { subject: copy.subject(label), html, text };
}
