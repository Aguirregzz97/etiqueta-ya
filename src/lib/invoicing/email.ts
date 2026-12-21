// The customer's invoice email: the order, who it's invoiced to, and the
// PDF and XML attached. Pure: subject, HTML, text and file names.
import {
  C,
  FONT,
  button,
  escapeHtml,
  footerText,
  frame,
  type EmailContact,
} from "@/lib/orders/email-parts";
import { formatCentavos } from "@/lib/orders/email";

export interface InvoiceEmailInput {
  /** "EY-1042". */
  orderLabel: string;
  legalName: string;
  rfc: string;
  /** "F-12", or null. */
  folio: string | null;
  uuid: string;
  totalCentavos: number;
  /** The order page, signed so it opens anywhere. */
  orderUrl: string;
  /** The site's origin (the logo's address). */
  origin: string;
  contact: EmailContact;
}

/** "EY-1042 Factura F-12": the attachments' base name. */
export function invoiceFileBase(orderLabel: string, folio: string | null) {
  return `${orderLabel} Factura${folio ? ` ${folio}` : ""}`;
}

export function renderInvoiceEmail(i: InvoiceEmailInput): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = `Tu factura del pedido ${i.orderLabel}`;
  const row = (label: string, value: string) =>
    `<tr><td style="padding:4px 12px 4px 0;font-family:${FONT};font-size:14px;color:${C.muted};white-space:nowrap">${escapeHtml(label)}</td><td style="padding:4px 0;font-family:${FONT};font-size:14px;color:${C.text}">${escapeHtml(value)}</td></tr>`;
  const facts: [string, string][] = [
    ["Pedido", i.orderLabel],
    ["A nombre de", i.legalName],
    ["RFC", i.rfc],
    ...(i.folio ? ([["Folio", i.folio]] as [string, string][]) : []),
    ["Folio fiscal", i.uuid],
    ["Total", formatCentavos(i.totalCentavos)],
  ];
  const body = `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:24px;color:${C.text}">Adjuntamos la factura de tu pedido en PDF y XML.</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px">${facts.map(([l, v]) => row(l, v)).join("")}</table>
${button(i.orderUrl, "Ver mi pedido")}`;
  const html = frame({
    title: subject,
    preheader: `Factura del pedido ${i.orderLabel}: PDF y XML adjuntos.`,
    origin: i.origin,
    headerTitle: "Tu factura",
    headerSub: `Pedido ${i.orderLabel}`,
    body,
    contact: i.contact,
  });
  const text = [
    "Adjuntamos la factura de tu pedido en PDF y XML.",
    "",
    ...facts.map(([l, v]) => `${l}: ${v}`),
    "",
    `Ver mi pedido: ${i.orderUrl}`,
    "",
    ...footerText(i.contact),
  ].join("\n");
  return { subject, html, text };
}
