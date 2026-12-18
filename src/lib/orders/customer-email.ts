// The emails a customer gets as their order moves. Pure: subject, HTML, text.
import { formatCentavos } from "./email";
import {
  C,
  FONT,
  button,
  escapeHtml,
  footerText,
  frame,
  isLabelLine,
  outlineButton,
  progressBar,
  progressText,
  thumbCell,
  thumbUrl,
  type EmailContact,
  type Thumbs,
} from "./email-parts";
import { addressLines } from "@/lib/shipping/delivery";
import { PICKUP_PLACE } from "@/lib/pickup";
import type { Stage } from "./stages";
import { orderLabel, type OrderRecord } from "./types";

export type EmailStage = Stage;

const COPY: Record<
  Exclude<Stage, "refunded">,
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
  // Pickup orders only: shipping ones get "va en camino" instead.
  ready: {
    subject: (l) => `Tu pedido ${l} está listo para recoger`,
    heading: "Tu pedido está listo para recoger",
    message:
      "Ya puedes pasar por él a nuestra sucursal. Menciona tu número de pedido al llegar.",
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
  /** `token` signs the order link (and the thumbnails) so they open anywhere. */
  opts: {
    origin: string;
    token?: string | null;
    contact: EmailContact;
    /** Where the customer tracks the guía ("va en camino" email). */
    trackUrl?: string | null;
    /** Lines with a stored design thumbnail (others get no image). */
    thumbs?: Thumbs;
  },
): { subject: string; html: string; text: string } {
  const label = orderLabel(order.number);
  const shipped = order.fulfillment === "shipping";
  const firstName = order.name?.trim().split(/\s+/)[0] || null;
  const hasLabels = order.lines.some((l) => isLabelLine(l.kind));
  const copy =
    stage === "new"
      ? {
          subject: COPY.new.subject,
          heading: firstName
            ? `¡Gracias, ${firstName}!`
            : "¡Gracias por tu pedido!",
          message: hasLabels
            ? "Recibimos tu pago. Ya tenemos tu diseño y empezamos a prepararlo."
            : "Recibimos tu pago y empezamos a preparar tu pedido.",
        }
      : stage === "refunded"
        ? {
            subject: (l: string) => `Reembolsamos tu pedido ${l}`,
            heading: "Reembolsamos tu pedido",
            // No amount: refunds can be partial (Stripe's receipt has it).
            message:
              "Te hicimos el reembolso. Puede tardar de 5 a 10 días hábiles en verse en tu tarjeta.",
          }
        : stage === "ready" && shipped
          ? {
              subject: (l: string) => `Tu pedido ${l} va en camino`,
              heading: "Tu pedido va en camino",
              message: "Lo enviamos a la dirección que nos diste.",
            }
          : COPY[stage];
  // A refund isn't a step of the order's progress.
  const track = stage !== "refunded";
  const tracking =
    stage === "ready" && shipped
      ? [
          order.carrier ? `Paquetería: ${order.carrier}` : null,
          order.trackingNumber ? `Guía: ${order.trackingNumber}` : null,
        ].filter((l): l is string => l !== null)
      : [];
  const trackUrl = tracking.length > 0 ? (opts.trackUrl ?? null) : null;
  const next =
    stage !== "new"
      ? null
      : !hasLabels
        ? shipped
          ? "Preparamos tu pedido y te avisaremos cuando lo enviemos."
          : "Preparamos tu pedido y te avisaremos cuando esté listo para recoger."
        : shipped
          ? "Tus etiquetas estarán listas en 3 días hábiles y con envío llegan en unos 2 días más."
          : "Tus etiquetas estarán listas en 3 días hábiles. Te avisaremos para que pases por ellas a nuestra sucursal.";
  const pickupLines = [
    ...PICKUP_PLACE.lines,
    ...(PICKUP_PLACE.hours ? [`Horario: ${PICKUP_PLACE.hours}`] : []),
  ];
  const delivery = shipped
    ? [
        "Envío a domicilio",
        ...(order.shippingAddress ? addressLines(order.shippingAddress) : []),
      ]
    : ["Recoger en nuestra sucursal", ...pickupLines];
  // Where to pick it up, in the "listo" email.
  const pickupReady = stage === "ready" && !shipped;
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
    .map((line) => {
      const thumb = isLabelLine(line.kind)
        ? thumbCell(
            thumbUrl(opts.origin, order.id, line.position, opts.token),
            "Tu diseño",
            opts.thumbs?.[line.position],
          )
        : "";
      return `<tr><td style="border-top:1px solid ${C.border};padding:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${thumb}<td style="padding:12px 0;vertical-align:top"><div style="${body};font-weight:700">${escapeHtml(line.title)}</div><div style="${secondary}">${escapeHtml(line.details.join(" · "))}</div><div style="${secondary}">Cantidad: ${line.quantity}</div></td><td align="right" style="padding:12px 0 12px 12px;vertical-align:top;white-space:nowrap;${body};font-weight:600">${formatCentavos(line.unitCentavos * line.quantity)}</td></tr></table></td></tr>`;
    })
    .join("");
  const summary = withLines
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px">${lineRows}</table><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${
        shippingRow
          ? `<tr><td style="padding:8px 0;${secondary}">Envío</td><td align="right" style="padding:8px 0;${body}">${formatCentavos(order.shippingCentavos)}</td></tr>`
          : ""
      }<tr><td style="padding-top:12px;border-top:2px solid ${C.border};${body}">Total (IVA incluido)</td><td align="right" style="padding-top:12px;border-top:2px solid ${C.border};font-family:${FONT};font-size:20px;font-weight:700;color:${C.text}">${total}</td></tr></table><div style="${secondary};margin-top:12px"><strong>Entrega</strong><br>${delivery.map(escapeHtml).join("<br>")}${
        shipped
          ? ""
          : `<br><a href="${escapeHtml(PICKUP_PLACE.mapsUrl)}" style="color:${C.primary};font-weight:600">Cómo llegar</a>`
      }</div>`
    : "";
  const pickupBox = pickupReady
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px"><tr><td style="background:${C.infoBg};border:1px solid ${C.infoBorder};border-radius:10px;padding:12px 14px;${body};font-size:14px"><strong>${escapeHtml(PICKUP_PLACE.name)}</strong><br>${pickupLines.map(escapeHtml).join("<br>")}<div style="margin:10px 0 0">${outlineButton(escapeHtml(PICKUP_PLACE.mapsUrl), "Cómo llegar")}</div></td></tr></table>`
    : "";
  const nextBox = next
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:4px"><tr><td style="background:${C.infoBg};border:1px solid ${C.infoBorder};border-radius:10px;padding:12px 14px;${body};font-size:14px"><strong>¿Qué sigue?</strong> ${escapeHtml(next)}</td></tr></table>`
    : "";

  const html = frame({
    title: copy.subject(label),
    preheader: copy.message,
    headerTitle: "EtiquetaYa",
    headerSub: `Pedido ${label}`,
    contact: opts.contact,
    body: `<div style="font-family:${FONT};font-size:21px;line-height:28px;font-weight:700;color:${C.text}">${escapeHtml(copy.heading)}</div>
<p style="${body};margin:8px 0 0">${escapeHtml(copy.message)}</p>
${tracking.length ? `<p style="${body};margin:8px 0 0">${tracking.map(escapeHtml).join("<br>")}</p>` : ""}
${trackUrl ? `<div style="margin:12px 0 0">${outlineButton(escapeHtml(trackUrl), "Rastrear envío")}</div>` : ""}
${pickupBox}
${track ? progressBar(stage, order.fulfillment) : ""}
${nextBox}
${summary}
${button(orderUrl, "Ver mi pedido")}`,
  });

  const text = [
    `${copy.heading} · Pedido ${label}`,
    "",
    copy.message,
    ...tracking,
    ...(trackUrl ? [`Rastrear envío: ${trackUrl}`] : []),
    ...(pickupReady
      ? [
          "",
          `${PICKUP_PLACE.name}:`,
          ...pickupLines.map((l) => `  ${l}`),
          `Cómo llegar: ${PICKUP_PLACE.mapsUrl}`,
        ]
      : []),
    ...(track ? ["", progressText(stage, order.fulfillment)] : []),
    ...(next ? ["", `¿Qué sigue? ${next}`] : []),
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
          ...(shipped ? [] : [`  Cómo llegar: ${PICKUP_PLACE.mapsUrl}`]),
        ]
      : []),
    "",
    `Ver mi pedido: ${orderUrl}`,
    "",
    ...footerText(opts.contact),
  ].join("\n");

  return { subject: copy.subject(label), html, text };
}
