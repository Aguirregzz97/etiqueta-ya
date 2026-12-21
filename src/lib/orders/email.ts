// The "new order" email to the shop. Pure: returns subject, HTML and text.
import { LASER_PRINT_TEXT } from "@/lib/cart/kinds/laser-label";
import { labelKind, labelKindOfItem } from "@/lib/label-kinds";
import {
  sheetsText,
  type PrintFacts,
  type PrintNotice,
} from "@/lib/print/facts";
import { addressLines } from "@/lib/shipping/delivery";
import {
  C,
  FONT,
  button,
  escapeHtml,
  frame,
  outlineButton,
  thumbCell,
  thumbUrl,
  type EmailContact,
  type Thumbs,
} from "./email-parts";
import { orderLabel, type OrderLineRecord, type OrderRecord } from "./types";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

export function formatCentavos(centavos: number): string {
  return mxn.format(centavos / 100);
}

/** facts.files' label words, for the Imprime fact. */
const SHEET_WORDS: Record<PrintFacts["kind"], [string, string]> = {
  digital: ["planilla", "planillas"],
  laser: ["hoja", "hojas"],
};

export function renderShopEmail(
  order: OrderRecord,
  opts: {
    origin: string;
    stripeTestMode: boolean;
    /** The order's link token: signs the design thumbnails. */
    token: string | null;
    /** Print facts by line position (null/missing: not a custom label). */
    facts: Record<number, PrintFacts | null>;
    /** Lines with a stored design thumbnail (others get no image). */
    thumbs?: Thumbs;
    contact: EmailContact;
  },
): { subject: string; html: string; text: string } {
  const label = orderLabel(order.number);
  const total = formatCentavos(order.totalCentavos);
  const e = (value: string | null) => escapeHtml(value ?? "—");
  const abs = (path: string) => `${opts.origin}${path}`;
  const designUrl = (id: string) =>
    abs(`/api/design-files/${encodeURIComponent(id)}`);
  const panelUrl = abs(`/admin/pedidos/${encodeURIComponent(order.id)}`);
  const stripeUrl = order.stripePaymentIntentId
    ? `https://dashboard.stripe.com/${opts.stripeTestMode ? "test/" : ""}payments/${encodeURIComponent(order.stripePaymentIntentId)}`
    : null;
  const factsOf = (position: number) => opts.facts[position] ?? null;
  const anyWork = order.lines.some((l) => factsOf(l.position) !== null);
  const anyDesign = order.lines.some((l) => l.designFileId);
  const shipped = order.fulfillment === "shipping";
  const deliveryText = shipped ? "Envío a domicilio" : "Recoger en tienda";
  const address =
    shipped && order.shippingAddress ? addressLines(order.shippingAddress) : [];
  const shippingTotal =
    order.shippingCentavos > 0 ? formatCentavos(order.shippingCentavos) : null;

  const secondary = `font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted}`;
  const body = `font-family:${FONT};font-size:15px;line-height:22px;color:${C.text}`;
  const sectionLabel = (text: string) =>
    `<div style="${secondary};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;margin:22px 0 8px">${text}</div>`;

  const contact = (name: string, value: string | null, link: string | null) =>
    `<tr><td style="${secondary};padding:2px 12px 2px 0;white-space:nowrap">${name}</td><td style="${body};padding:2px 0">${
      value && link
        ? `<a href="${link}" style="color:${C.primary};text-decoration:none">${escapeHtml(value)}</a>`
        : e(value)
    }</td></tr>`;

  const fact = (name: string, value: string, detail?: string) =>
    `<td valign="top" style="padding:10px 12px;border-right:1px solid ${C.border};background:${C.page}"><div style="${secondary};font-size:11px">${name}</div><div style="font-family:${FONT};font-size:15px;line-height:20px;font-weight:700;color:${C.text}">${escapeHtml(value)}</div>${detail ? `<div style="${secondary};font-size:11px">${escapeHtml(detail)}</div>` : ""}</td>`;
  const NOTICE_STYLE: Record<PrintNotice["tone"], string> = {
    info: `${secondary};font-size:12px`,
    warn: `font-family:${FONT};font-size:12px;line-height:18px;color:${C.warnText};background:${C.warnBg};border-radius:8px;padding:6px 10px`,
    error: `font-family:${FONT};font-size:12px;line-height:18px;color:${C.error};font-weight:600`,
  };

  const workCard = (line: OrderLineRecord, f: PrintFacts) => {
    const kind = labelKindOfItem(line.kind);
    const hint = kind
      ? ` <span style="${secondary};font-weight:400">(${labelKind(kind).staffHint})</span>`
      : "";
    const thumb = thumbCell(
      thumbUrl(opts.origin, order.id, line.position, opts.token),
      line.title,
      opts.thumbs?.[line.position],
    );
    const top = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${thumb}<td style="padding:12px 0;vertical-align:top"><div style="${body};font-weight:700">${escapeHtml(line.title)}${hint}</div><div style="${secondary}">${escapeHtml(line.details.join(" · "))}</div></td><td align="right" style="padding:12px 0 12px 12px;vertical-align:top;white-space:nowrap"><div style="${body};font-weight:600">${formatCentavos(line.unitCentavos * line.quantity)}</div>${line.quantity > 1 ? `<div style="${secondary}">${formatCentavos(line.unitCentavos)} c/u</div>` : ""}</td></tr></table>`;
    const notices = f.notices
      .map(
        (n) =>
          `<div style="${NOTICE_STYLE[n.tone]};margin-top:6px">${escapeHtml(n.text)}</div>`,
      )
      .join("");
    if (!f.ok) {
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${C.border};border-radius:12px;margin-top:10px"><tr><td style="padding:0 12px 12px">${top}${notices}${line.designFileId ? outlineButton(designUrl(line.designFileId), "Diseño original") : ""}</td></tr></table>`;
    }
    const [one, many] = SHEET_WORDS[f.kind];
    const [sheets, times] = sheetsText(f, one, many).split(" (");
    const imprimeDetail = [
      times ? `(${times}` : null,
      f.kind === "digital" ? `${f.perSheet} por planilla` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    const facts =
      fact("Imprime", sheets, imprimeDetail || undefined) +
      fact(
        "Impresión",
        f.kind === "digital" ? "A color" : LASER_PRINT_TEXT[f.print],
      ) +
      (f.kind === "digital"
        ? fact("Material", f.material, f.laminate)
        : fact("Formato", `${f.perSheet} por hoja`));
    const files =
      f.files
        .map((file) =>
          file.primary
            ? `<div style="display:inline-block;margin-right:8px">${button(abs(file.path), file.label)}</div>`
            : outlineButton(abs(file.path), file.label),
        )
        .join("") +
      (line.designFileId
        ? outlineButton(designUrl(line.designFileId), "Diseño original")
        : "") +
      (f.kind === "laser"
        ? `<div style="${secondary};font-size:12px;margin-top:8px">Imprime al 100 % (tamaño real).</div>`
        : "");
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${C.border};border-radius:12px;margin-top:10px;border-collapse:separate"><tr><td style="padding:0 12px">${top}</td></tr><tr><td style="padding:0;border-top:1px solid ${C.border}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${facts}</tr></table></td></tr><tr><td style="padding:2px 12px 12px;border-top:1px solid ${C.border}">${files}${notices}</td></tr></table>`;
  };

  const catalogRow = (line: OrderLineRecord) =>
    `<tr><td style="padding:12px 0;border-top:1px solid ${C.border};vertical-align:top"><div style="${body};font-weight:700">${e(line.title)}</div><div style="${secondary}">${e(line.details.join(" · "))}</div><div style="${secondary}">Cantidad: ${line.quantity}</div>${
      line.designFileId
        ? outlineButton(designUrl(line.designFileId), "Diseño original")
        : ""
    }</td><td align="right" style="padding:12px 0 12px 12px;border-top:1px solid ${C.border};vertical-align:top;white-space:nowrap"><div style="${body};font-weight:600">${formatCentavos(line.unitCentavos * line.quantity)}</div><div style="${secondary}">${formatCentavos(line.unitCentavos)} c/u</div></td></tr>`;

  const workLines = order.lines.filter((l) => factsOf(l.position));
  const otherLines = order.lines.filter((l) => !factsOf(l.position));
  const work = workLines.length
    ? sectionLabel("Para imprimir") +
      workLines.map((l) => workCard(l, factsOf(l.position)!)).join("")
    : "";
  const others = otherLines.length
    ? sectionLabel(workLines.length ? "Otros productos" : "Productos") +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${otherLines.map(catalogRow).join("")}</table>`
    : "";

  const phoneLink = order.phone
    ? `tel:${encodeURIComponent(order.phone)}`
    : null;
  const mailLink = order.email
    ? `mailto:${encodeURIComponent(order.email)}`
    : null;
  const actions =
    `<div style="display:inline-block;margin-right:8px">${button(panelUrl, "Abrir en el panel")}</div>` +
    (stripeUrl ? outlineButton(stripeUrl, "Ver pago en Stripe") : "");

  const html = frame({
    title: `Pedido ${label}`,
    preheader: `Pedido ${label} · ${total} · ${deliveryText}`,
    origin: opts.origin,
    headerTitle: `Nuevo pedido ${label}`,
    headerSub: `${total} · ${shipped ? `Envío a ${order.shippingPostalCode ?? "—"}` : "Recoger en tienda"}`,
    contact: { email: null, whatsapp: null },
    footerNote: "Este correo se envió automáticamente al recibir un pago.",
    body: `${actions}
${work}
${others}
${sectionLabel("Cliente y entrega")}
<table role="presentation" cellpadding="0" cellspacing="0" border="0">${contact("Nombre", order.name, null)}${contact("Correo", order.email, mailLink)}${contact("Teléfono", order.phone, phoneLink)}${contact("Entrega", deliveryText, null)}</table>${address.length ? `<div style="${body};margin-top:6px">${address.map(escapeHtml).join("<br>")}</div>` : ""}
<div style="height:16px;line-height:16px">&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${shippingTotal ? `<tr><td style="padding:8px 0;${secondary}">Envío</td><td align="right" style="padding:8px 0;${body}">${shippingTotal}</td></tr>` : ""}<tr><td style="padding-top:14px;border-top:2px solid ${C.border};${body}">Total (IVA incluido)</td><td align="right" style="padding-top:14px;border-top:2px solid ${C.border};font-family:${FONT};font-size:24px;line-height:30px;font-weight:700;color:${C.text}">${total}</td></tr></table>
${anyWork || anyDesign ? `<p style="${secondary};font-size:12px;margin:16px 0 0">Los archivos piden iniciar sesión como personal de la tienda.</p>` : ""}`,
  });

  const textLines = order.lines.flatMap((line) => {
    const f = factsOf(line.position);
    const head = [
      `- ${line.title}`,
      ...(line.details.length ? [`  ${line.details.join(" · ")}`] : []),
      `  Cantidad: ${line.quantity} · ${formatCentavos(line.unitCentavos)} c/u · ${formatCentavos(line.unitCentavos * line.quantity)}`,
    ];
    const facts =
      f && f.ok
        ? [
            `  Imprime: ${sheetsText(f, ...SHEET_WORDS[f.kind])}${f.kind === "digital" ? ` · ${f.perSheet} por planilla` : ""}`,
            `  Impresión: ${f.kind === "digital" ? "A color" : LASER_PRINT_TEXT[f.print]}`,
            f.kind === "digital"
              ? `  Material: ${f.material} · ${f.laminate}`
              : `  Formato: ${f.perSheet} por hoja`,
            ...f.files.map((file) => `  ${file.label}: ${abs(file.path)}`),
          ]
        : [];
    const notes = f ? f.notices.map((n) => `  ! ${n.text}`) : [];
    const design = line.designFileId
      ? [`  Diseño original: ${designUrl(line.designFileId)}`]
      : [];
    return [...head, ...facts, ...design, ...notes];
  });
  const text = [
    `Nuevo pedido ${label}`,
    "",
    `Abrir en el panel: ${panelUrl}`,
    "",
    ...textLines,
    "",
    "Cliente",
    `Nombre: ${order.name ?? "—"}`,
    `Correo: ${order.email ?? "—"}`,
    `Teléfono: ${order.phone ?? "—"}`,
    `Entrega: ${deliveryText}`,
    ...address.map((l) => `  ${l}`),
    "",
    ...(shippingTotal ? [`Envío: ${shippingTotal}`] : []),
    `Total (IVA incluido): ${total}`,
    ...(stripeUrl ? ["", `Ver pago en Stripe: ${stripeUrl}`] : []),
    ...(anyWork || anyDesign
      ? ["", "Los archivos piden iniciar sesión como personal de la tienda."]
      : []),
    "",
    "EtiquetaYa · Monterrey, N.L.",
    "Este correo se envió automáticamente al recibir un pago.",
  ].join("\n");

  return { subject: `Nuevo pedido ${label} · ${total}`, html, text };
}
