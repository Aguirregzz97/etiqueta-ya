// The cart's delivery choice, kept in the browser for guests and accounts
// alike (it isn't a cart line).
import { isPostalCode } from "./quote";
import { isFulfillment, type Delivery, type Fulfillment } from "./delivery";

const KEY = "etiquetaya:delivery:v1";

export interface DeliveryDraft {
  method: Fulfillment;
  /** What the customer typed; may be incomplete. */
  postalCode: string;
}

export const PICKUP: DeliveryDraft = { method: "pickup", postalCode: "" };

export function readDelivery(): DeliveryDraft {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as {
      method?: unknown;
      postalCode?: unknown;
    } | null;
    if (!raw || !isFulfillment(raw.method)) return PICKUP;
    return {
      method: raw.method,
      postalCode:
        typeof raw.postalCode === "string" ? raw.postalCode.slice(0, 5) : "",
    };
  } catch {
    return PICKUP;
  }
}

export function writeDelivery(draft: DeliveryDraft): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Private mode or full storage: the choice just isn't remembered.
  }
}

/** What checkout gets; null while shipping lacks a valid CP. */
export function toDelivery(draft: DeliveryDraft): Delivery | null {
  if (draft.method === "pickup") return { method: "pickup" };
  return isPostalCode(draft.postalCode)
    ? { method: "shipping", postalCode: draft.postalCode }
    : null;
}
