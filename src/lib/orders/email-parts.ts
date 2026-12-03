// Pieces shared by the shop and customer emails. Pure.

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
};

// Single quotes: this goes inside style="…" attributes.
export const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function button(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:10px"><tr><td style="background:${C.primary};border-radius:8px"><a href="${href}" style="display:inline-block;padding:9px 16px;font-family:${FONT};font-size:14px;font-weight:600;color:#ffffff;text-decoration:none">${label}</a></td></tr></table>`;
}
