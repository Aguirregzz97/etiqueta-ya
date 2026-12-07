// The emails a customer gets as their order moves. Pure: subject, HTML, text.
import { formatCentavos } from "./email";
import { C, FONT, button, escapeHtml } from "./email-parts";
import { addressLines, type Fulfillment } from "@/lib/shipping/delivery";
import { MAIN_STAGES, stageLabel, type Stage } from "./stages";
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

/**
 * The order's progress, like the admin status card: done steps get a check,
 * the current one a ring, upcoming ones an empty circle, joined by a line.
 * Tables and inline styles only (what email clients support).
 */
function stageTrack(stage: EmailStage, fulfillment: Fulfillment): string {
  const current = MAIN_STAGES.indexOf(stage);
  const circle = (i: number) => {
    const base =
      "width:22px;height:22px;border-radius:11px;text-align:center;vertical-align:middle;font-family:" +
      FONT +
      ";font-size:13px;line-height:22px;font-weight:700";
    if (i < current)
      return `<td style="${base};background:${C.primary};color:#ffffff">&#10003;</td>`;
    if (i === current)
      return `<td style="${base};width:18px;height:18px;line-height:18px;background:#ffffff;border:2px solid ${C.primary};color:${C.primary};font-size:10px">&#9679;</td>`;
    return `<td style="${base};width:18px;height:18px;line-height:18px;font-size:1px;background:#ffffff;border:2px solid ${C.border}">&nbsp;</td>`;
  };
  const label = (i: number) => {
    const color = i === current ? C.primary : i < current ? C.text : C.muted;
    const weight = i === current ? 700 : i < current ? 600 : 400;
    return `<td style="padding-left:12px;font-family:${FONT};font-size:14px;line-height:22px;color:${color};font-weight:${weight}">${escapeHtml(stageLabel(MAIN_STAGES[i], fulfillment))}</td>`;
  };
  const connector = (i: number) =>
    `<tr><td align="center" style="padding:0"><div style="width:2px;height:14px;background:${i < current ? C.primary : C.border};margin:0 auto;font-size:0;line-height:0">&nbsp;</div></td><td></td></tr>`;
  const rows = MAIN_STAGES.map(
    (_, i) =>
      `<tr><td width="22" style="padding:0">${`<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${circle(i)}</tr></table>`}</td>${label(i)}</tr>${i < MAIN_STAGES.length - 1 ? connector(i) : ""}`,
  ).join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 4px;background:${C.page};border:1px solid ${C.border};border-radius:12px;width:100%"><tr><td style="padding:16px 18px"><table role="presentation" cellpadding="0" cellspacing="0" border="0">${rows}</table></td></tr></table>`;
}

/** The same progress as plain text: "✓ Nuevo → ● En producción → …". */
function stageTrackText(stage: EmailStage, fulfillment: Fulfillment): string {
  const current = MAIN_STAGES.indexOf(stage);
  return MAIN_STAGES.map(
    (s, i) =>
      `${i < current ? "✓" : i === current ? "●" : "○"} ${stageLabel(s, fulfillment)}`,
  ).join("  →  ");
}

export function renderCustomerEmail(
  order: OrderRecord,
  stage: EmailStage,
  /** `token` signs the order link so it opens on any device. */
  opts: { origin: string; token?: string | null },
): { subject: string; html: string; text: string } {
  const label = orderLabel(order.number);
  const shipped = order.fulfillment === "shipping";
  const copy =
    stage === "ready" && shipped
      ? {
          subject: (l: string) => `Tu pedido ${l} va en camino`,
          heading: "Tu pedido va en camino",
          message: "Lo enviamos a la dirección que nos diste.",
        }
      : COPY[stage];
  const tracking =
    stage === "ready" && shipped
      ? [
          order.carrier ? `Paquetería: ${order.carrier}` : null,
          order.trackingNumber ? `Guía: ${order.trackingNumber}` : null,
        ].filter((l): l is string => l !== null)
      : [];
  const delivery = shipped
    ? [
        "Envío a domicilio",
        ...(order.shippingAddress ? addressLines(order.shippingAddress) : []),
      ]
    : ["Recoger en Monterrey"];
  const shippingRow =
    order.shippingCentavos > 0
      ? `Envío: ${formatCentavos(order.shippingCentavos)}`
      : null;
  const orderUrl = `${opts.origin}/pedido/${encodeURIComponent(order.id)}${
    opts.token ? `?t=${encodeURIComponent(opts.token)}` : ""
  }`;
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
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px">${lineRows}${
        shippingRow
          ? `<tr><td style="padding:8px 0;${secondary}">Envío</td><td align="right" style="padding:8px 0;${body}">${formatCentavos(order.shippingCentavos)}</td></tr>`
          : ""
      }<tr><td style="padding-top:12px;border-top:2px solid ${C.border};${body}">Total (IVA incluido)</td><td align="right" style="padding-top:12px;border-top:2px solid ${C.border};font-family:${FONT};font-size:20px;font-weight:700;color:${C.text}">${total}</td></tr></table><div style="${secondary};margin-top:12px"><strong>Entrega</strong><br>${delivery.map(escapeHtml).join("<br>")}</div>`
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
${tracking.length ? `<p style="${body};margin:8px 0 0">${tracking.map(escapeHtml).join("<br>")}</p>` : ""}
${stageTrack(stage, order.fulfillment)}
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
    ...tracking,
    "",
    stageTrackText(stage, order.fulfillment),
    ...(withLines
      ? [
          "",
          ...order.lines.flatMap((line) => [
            `- ${line.title}`,
            ...(line.details.length ? [`  ${line.details.join(" · ")}`] : []),
            `  Cantidad: ${line.quantity} · ${formatCentavos(line.unitCentavos * line.quantity)}`,
          ]),
          ...(shippingRow ? [shippingRow] : []),
          "",
          `Total (IVA incluido): ${total}`,
          "",
          "Entrega:",
          ...delivery.map((l) => `  ${l}`),
        ]
      : []),
    "",
    `Ver mi pedido: ${orderUrl}`,
    "",
    "EtiquetaYa · Monterrey, N.L.",
  ].join("\n");

  return { subject: copy.subject(label), html, text };
}
