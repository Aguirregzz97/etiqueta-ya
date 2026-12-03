// The "new order" email to the shop. Pure: returns subject and HTML.
import { orderLabel, type OrderRecord } from "./types";

const mxn = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});

export function formatCentavos(centavos: number): string {
  return mxn.format(centavos / 100);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderShopEmail(
  order: OrderRecord,
  opts: { origin: string; stripeTestMode: boolean },
): { subject: string; html: string } {
  const label = orderLabel(order.number);
  const total = formatCentavos(order.totalCentavos);
  const e = (value: string | null) => escapeHtml(value ?? "—");
  const lines = order.lines
    .map((line) => {
      const file = line.designFileId
        ? `<br><a href="${opts.origin}/api/design-files/${encodeURIComponent(line.designFileId)}">Descargar diseño</a>`
        : "";
      return `<li><strong>${e(line.title)}</strong> × ${line.quantity} — ${formatCentavos(line.unitCentavos)} c/u<br>${e(line.details.join(" · "))}${file}</li>`;
    })
    .join("");
  const payment = order.stripePaymentIntentId
    ? `<p><a href="https://dashboard.stripe.com/${opts.stripeTestMode ? "test/" : ""}payments/${encodeURIComponent(order.stripePaymentIntentId)}">Ver pago en Stripe</a></p>`
    : "";
  const html = `<h1>Pedido ${label}</h1>
<p><strong>Cliente:</strong> ${e(order.name)}<br>
<strong>Correo:</strong> ${e(order.email)}<br>
<strong>Teléfono:</strong> ${e(order.phone)}</p>
<p><strong>Entrega:</strong> Recoger en tienda</p>
<ul>${lines}</ul>
<p><strong>Total:</strong> ${total} (IVA incluido)</p>
${payment}`;
  return { subject: `Nuevo pedido ${label} · ${total}`, html };
}
