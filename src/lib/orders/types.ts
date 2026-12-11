// Order shapes shared by the server, the webhook handler and the order page.
// Pure: no server-only imports.

import type { OrderShipping, ShippingOffer } from "@/lib/shipping/choices";
import type { OrderBilling } from "@/lib/invoicing/billing";
import type { Fulfillment, ShippingAddress } from "@/lib/shipping/delivery";
import type { LaserPrintSpec, PrintSpec } from "@/lib/print/print-spec";
import type { Stage } from "./stages";

export const ORDER_STATUSES = [
  "pending",
  "awaiting_payment",
  "paid",
  "canceled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** What the customer and the shop see, e.g. "EY-1042". */
export function orderLabel(number: number): string {
  return `EY-${number}`;
}

/** A cart line frozen for an order (before it has an order id). */
export interface OrderLineDraft {
  cartLineId: string;
  position: number;
  kind: string;
  config: unknown;
  title: string;
  details: string[];
  quantity: number;
  /** Unit price in centavos, IVA included. */
  unitCentavos: number;
  designFileId: string | null;
  /** Custom labels: the sheet settings it was priced with. */
  printSpec?: PrintSpec | LaserPrintSpec | null;
  /** Custom labels: the job charge paid, centavos before IVA (0 = waived). */
  fixedCentavos?: number | null;
}

export type OrderLineRecord = Omit<OrderLineDraft, "config">;

export interface OrderRecord {
  id: string;
  number: number;
  status: OrderStatus;
  stage: Stage;
  ownerUserId: string | null;
  ownerGuestId: string | null;
  email: string | null;
  name: string | null;
  phone: string | null;
  /** IVA and shipping included. */
  totalCentavos: number;
  fulfillment: Fulfillment;
  /** Shipping charged, IVA included (0 for pickup). */
  shippingCentavos: number;
  /** The CP the shipping was quoted for. */
  shippingPostalCode: string | null;
  /** The shipping choice charged and its quote (null: pickup, older orders). */
  shippingQuote: OrderShipping | null;
  /** Shipping offered to Stripe while paying (null: orders from before). */
  shippingOffers: ShippingOffer[] | null;
  /** Paid with shipping that matched no quote: a staff warning. */
  shippingIssue: string | null;
  /** The address Stripe collected (shipping orders). */
  shippingAddress: ShippingAddress | null;
  /** Datos de facturación for its own invoice; null: the factura global. */
  billing: OrderBilling | null;
  carrier: string | null;
  trackingNumber: string | null;
  stripePaymentIntentId: string | null;
  notifiedAt: Date | null;
  createdAt: Date;
  paidAt: Date | null;
  lines: OrderLineRecord[];
}
