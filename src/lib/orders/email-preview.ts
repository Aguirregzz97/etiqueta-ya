import "server-only";
// Every email an order produces, rendered with the real templates and data,
// for the staff preview page. Sends nothing.
import { customerTrackingUrl } from "@/lib/shipping/shipments";
import { CONTACT } from "@/lib/site";
import { stripeTestMode } from "@/lib/stripe/server";
import { renderCustomerEmail, type EmailStage } from "./customer-email";
import { renderShopEmail } from "./email";
import { shopEmailExtras } from "./notify";
import type { OrderRecord } from "./types";

export interface EmailPreview {
  name: string;
  subject: string;
  html: string;
}

const CUSTOMER: { stage: EmailStage; name: (shipped: boolean) => string }[] = [
  { stage: "new", name: () => "Al cliente · Recibimos tu pedido" },
  { stage: "in_production", name: () => "Al cliente · En producción" },
  {
    stage: "ready",
    name: (shipped) =>
      shipped ? "Al cliente · Va en camino" : "Al cliente · Listo",
  },
  { stage: "delivered", name: () => "Al cliente · Entregado" },
  { stage: "refunded", name: () => "Al cliente · Reembolso" },
];

export async function previewEmails(
  order: OrderRecord,
  origin: string,
): Promise<EmailPreview[]> {
  const [extras, trackUrl] = await Promise.all([
    shopEmailExtras(order),
    customerTrackingUrl(order),
  ]);
  const shop = renderShopEmail(order, {
    origin,
    stripeTestMode: stripeTestMode(),
    contact: CONTACT,
    ...extras,
  });
  const shipped = order.fulfillment === "shipping";
  return [
    {
      name: "A la tienda · Nuevo pedido",
      subject: shop.subject,
      html: shop.html,
    },
    ...CUSTOMER.map(({ stage, name }) => {
      const mail = renderCustomerEmail(order, stage, {
        origin,
        token: extras.token,
        contact: CONTACT,
        thumbs: extras.thumbs,
        trackUrl,
      });
      return { name: name(shipped), subject: mail.subject, html: mail.html };
    }),
  ];
}
