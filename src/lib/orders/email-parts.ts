// Pieces shared by the shop and customer emails. Pure.
import type { Fulfillment } from "@/lib/shipping/delivery";
import { whatsAppLink } from "./format";
import { MAIN_STAGES, stageLabel, type Stage } from "./stages";

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Palette "D · Confianza" as hex (email clients don't support oklch or variables).
export const C = {
  primary: "#2955d3",
  accent: "#2ebbe8",
  text: "#171f2e",
  muted: "#6d7279",
  page: "#f6f9fc",
  card: "#ffffff",
  border: "#e0e5ed",
  /** Outlined buttons. */
  outline: "#9db2f0",
  /** The "¿Qué sigue?" box. */
  infoBg: "#f1f5ff",
  infoBorder: "#dbe4ff",
  /** Warnings and errors in the shop email. */
  warnText: "#7a4b00",
  warnBg: "#fff7e6",
  error: "#b42318",
};

// Single quotes: this goes inside style="…" attributes.
export const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function button(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:10px"><tr><td style="background:${C.primary};border-radius:8px"><a href="${href}" style="display:inline-block;padding:9px 16px;font-family:${FONT};font-size:14px;font-weight:600;color:#ffffff;text-decoration:none">${label}</a></td></tr></table>`;
}

/** An outlined button, for the secondary actions next to `button`. */
export function outlineButton(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;margin:10px 8px 0 0"><tr><td style="background:#ffffff;border:1px solid ${C.outline};border-radius:8px"><a href="${href}" style="display:inline-block;padding:8px 14px;font-family:${FONT};font-size:14px;font-weight:600;color:${C.primary};text-decoration:none">${label}</a></td></tr></table>`;
}

/** How customers reach the shop (src/lib/site.ts CONTACT). */
export interface EmailContact {
  email: string | null;
  whatsapp: string | null;
}

/** The footer's contact line as HTML ("" when there's no contact). */
function contactHtml(contact: EmailContact): string {
  const link = (href: string, label: string) =>
    `<a href="${href}" style="color:${C.primary};text-decoration:none">${escapeHtml(label)}</a>`;
  const wa = whatsAppLink(contact.whatsapp);
  const parts = [
    contact.email
      ? `Escríbenos a ${link(`mailto:${contact.email}`, contact.email)}`
      : null,
    contact.whatsapp && wa
      ? `${contact.email ? "o por" : "Escríbenos por"} WhatsApp ${link(wa, contact.whatsapp)}`
      : null,
  ].filter(Boolean);
  return parts.length ? `¿Dudas? ${parts.join(" ")}<br>` : "";
}

/** The footer's lines in the text version. */
export function footerText(contact: EmailContact): string[] {
  const parts = [
    contact.email ? `Escríbenos a ${contact.email}` : null,
    // Same rule as the HTML footer: only a number WhatsApp can open.
    contact.whatsapp && whatsAppLink(contact.whatsapp)
      ? `${contact.email ? "o por" : "Escríbenos por"} WhatsApp ${contact.whatsapp}`
      : null,
  ].filter(Boolean);
  return [
    ...(parts.length ? [`¿Dudas? ${parts.join(" ")}`] : []),
    "EtiquetaYa · Monterrey, N.L.",
  ];
}

/**
 * The whole email document: page background, a 600 px column, the blue
 * header, the white card with `body`, and the footer.
 */
export function frame(o: {
  title: string;
  preheader: string;
  headerTitle: string;
  headerSub: string;
  body: string;
  contact: EmailContact;
  footerNote?: string;
}): string {
  const small = `font-family:${FONT};font-size:12px;line-height:18px;color:${C.muted}`;
  return `<!doctype html>
<html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(o.title)}</title></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page}">${escapeHtml(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
<tr><td style="background:${C.primary};border-radius:12px 12px 0 0;padding:20px 24px;border-bottom:3px solid ${C.accent}"><div style="font-family:${FONT};font-size:22px;font-weight:700;color:#ffffff">${escapeHtml(o.headerTitle)}</div><div style="font-family:${FONT};font-size:14px;color:#ffffff">${escapeHtml(o.headerSub)}</div></td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.border};border-top:0;border-radius:0 0 12px 12px;padding:24px">
${o.body}
</td></tr>
<tr><td align="center" style="padding:16px 12px;${small}">${contactHtml(o.contact)}EtiquetaYa · Monterrey, N.L.${o.footerNote ? `<br>${escapeHtml(o.footerNote)}` : ""}</td></tr>
</table></td></tr></table>
</body></html>`;
}

/** Step names on the progress bar: "Recibido" first, then the stages. */
function stepLabel(stage: Stage, fulfillment: Fulfillment): string {
  return stage === "new" ? "Recibido" : stageLabel(stage, fulfillment);
}

/**
 * The order's progress as one row of four steps: each step is a circle (done
 * ✓, current ●, upcoming empty) between two half lines, its name under it.
 * Tables only, no negative margins (Outlook ignores them).
 */
export function progressBar(stage: Stage, fulfillment: Fulfillment): string {
  const current = MAIN_STAGES.indexOf(stage as (typeof MAIN_STAGES)[number]);
  const last = MAIN_STAGES.length - 1;
  const half = (color: string) =>
    `<td style="padding:0;vertical-align:middle"><div style="height:2px;font-size:0;line-height:0;background:${color}">&nbsp;</div></td>`;
  const steps = MAIN_STAGES.map((s, i) => {
    const circle =
      i < current
        ? `<div style="width:22px;height:22px;border-radius:11px;background:${C.primary};color:#ffffff;font-family:${FONT};font-size:12px;line-height:22px;font-weight:700;text-align:center">&#10003;</div>`
        : i === current
          ? `<div style="width:18px;height:18px;border-radius:11px;border:2px solid ${C.primary};background:#ffffff;color:${C.primary};font-size:9px;line-height:18px;text-align:center">&#9679;</div>`
          : `<div style="width:18px;height:18px;border-radius:11px;border:2px solid ${C.border};background:#ffffff;font-size:1px;line-height:18px">&nbsp;</div>`;
    const left = i === 0 ? "transparent" : i <= current ? C.primary : C.border;
    const right =
      i === last ? "transparent" : i < current ? C.primary : C.border;
    const color = i === current ? C.primary : i < current ? C.text : C.muted;
    const weight = i === current ? 700 : 400;
    return `<td width="25%" valign="top" style="padding:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${half(left)}<td width="22" style="padding:0;width:22px">${circle}</td>${half(right)}</tr></table><div style="font-family:${FONT};font-size:12px;line-height:16px;color:${color};font-weight:${weight};text-align:center;padding:6px 2px 0">${escapeHtml(stepLabel(s, fulfillment))}</div></td>`;
  }).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 4px;background:${C.page};border:1px solid ${C.border};border-radius:12px"><tr><td style="padding:14px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${steps}</tr></table></td></tr></table>`;
}

/** The same progress as text: "✓ Recibido  →  ● En producción  →  …". */
export function progressText(stage: Stage, fulfillment: Fulfillment): string {
  const current = MAIN_STAGES.indexOf(stage as (typeof MAIN_STAGES)[number]);
  return MAIN_STAGES.map(
    (s, i) =>
      `${i < current ? "✓" : i === current ? "●" : "○"} ${stepLabel(s, fulfillment)}`,
  ).join("  →  ");
}

/** The design thumbnail for an order line (null without a token). */
export function thumbUrl(
  origin: string,
  orderId: string,
  position: number,
  token: string | null | undefined,
): string | null {
  if (!token) return null;
  return `${origin}/api/pedidos/${encodeURIComponent(orderId)}/lineas/${position}/miniatura?t=${encodeURIComponent(token)}`;
}

/** A design's size, for drawing its thumbnail at its own proportion. */
export interface ThumbSize {
  widthPx: number | null;
  heightPx: number | null;
}

/** Lines with a stored thumbnail, by position (others get no image). */
export type Thumbs = Record<number, ThumbSize>;

const THUMB_PX = 64;

/**
 * A thumbnail cell: the image fitted inside 64 × 64 at the design's own
 * proportion (Gmail and Outlook ignore object-fit, so the width and height
 * attributes must already be right). "" without a thumbnail.
 */
export function thumbCell(
  src: string | null,
  alt: string,
  size: ThumbSize | undefined,
): string {
  if (!src || !size) return "";
  const ratio =
    size.widthPx && size.heightPx ? size.widthPx / size.heightPx : 1;
  const w = Math.max(1, Math.round(ratio >= 1 ? THUMB_PX : THUMB_PX * ratio));
  const h = Math.max(1, Math.round(ratio >= 1 ? THUMB_PX / ratio : THUMB_PX));
  return `<td width="${THUMB_PX + 12}" align="center" style="padding:12px 12px 12px 0;vertical-align:top;width:${THUMB_PX + 12}px"><img src="${src}" alt="${escapeHtml(alt)}" width="${w}" height="${h}" style="display:block;width:${w}px;height:${h}px;border:1px solid ${C.border};border-radius:8px;background:${C.page}"></td>`;
}

/** Custom label lines: the ones with a design and print work. */
export function isLabelLine(kind: string): boolean {
  return kind === "digital-label" || kind === "laser-label";
}
