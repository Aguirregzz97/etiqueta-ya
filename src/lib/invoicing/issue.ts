import "server-only";
// Stamping invoices: one order's (on delivery, to its billing data), the
// month's factura global (orders without billing data), cancelling, and
// the customer's email with the PDF and XML.
import { getPaidLines, getOrder } from "@/lib/orders/server";
import { sendEmail } from "@/lib/orders/mail";
import { signOrderToken } from "@/lib/orders/order-token";
import { orderLabel } from "@/lib/orders/types";
import { getSettingsStrict } from "@/lib/settings/server";
import { CONTACT } from "@/lib/site";
import { getStripe } from "@/lib/stripe/server";
import { paymentFormFor } from "./catalogs";
import { invoiceFileBase, renderInvoiceEmail } from "./email";
import {
  FacturapiError,
  cancelInvoice as cancelInFacturapi,
  createInvoice,
  customerBody,
  facturapiConfigured,
  getInvoice,
  invoiceFile,
  type FacturapiInvoice,
} from "./facturapi";
import { globalItems, orderItems } from "./items";
import { monthClosed, monthText, mtyMonth, satMonth } from "./period";
import {
  claimGlobal,
  claimOrderInvoice,
  completeInvoice,
  deliveredAt,
  failInvoice,
  getInvoiceRow,
  globalOrders,
  invoicesOfOrder,
  liveGlobal,
  ordersDeliveredIn,
  recordInvoiceEmail,
  setCancellation,
} from "./server";

export type IssueResult =
  { ok: true; message?: string } | { ok: false; message: string };

const fail = (message: string): IssueResult => ({ ok: false, message });

const UNKNOWN =
  "Facturapi no respondió. Revisa en un momento: si se timbró, aparecerá aquí al reintentar (nunca se timbra dos veces).";

export const folioOf = (f: {
  series?: string | null;
  folio_number?: number | null;
}) =>
  f.folio_number
    ? `${f.series ?? ""}${f.series ? "-" : ""}${f.folio_number}`
    : null;

async function complete(id: string, stamped: FacturapiInvoice) {
  await completeInvoice(id, {
    facturapiId: stamped.id,
    uuid: stamped.uuid,
    series: stamped.series ?? null,
    folioNumber: stamped.folio_number ?? null,
    totalCentavos: Math.round(stamped.total * 100),
  });
}

/** The card's payment form (04 credit, 28 debit) from Stripe. */
async function paymentFormOf(paymentIntentId: string | null): Promise<string> {
  const stripe = getStripe();
  if (!stripe || !paymentIntentId) return paymentFormFor(null);
  try {
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId, {
      expand: ["latest_charge"],
    });
    const charge = intent.latest_charge;
    const funding =
      charge && typeof charge === "object"
        ? charge.payment_method_details?.card?.funding
        : null;
    return paymentFormFor(funding);
  } catch (error) {
    console.error("invoicing: card funding lookup failed:", error);
    return paymentFormFor(null);
  }
}

/**
 * Stamps the order's own invoice to its billing data: once it's delivered,
 * while its month's factura global isn't out. `retry` re-asks for a claim
 * that got no answer (same idempotency key: never two).
 */
export async function issueOrderInvoice(
  orderId: string,
  opts: { byUserId: string | null; origin: string; retry?: string },
): Promise<IssueResult> {
  if (!facturapiConfigured()) return fail("Facturación no configurada.");
  const found = await getOrder(orderId);
  if (!found || found.status !== "paid") return fail("Pedido no válido.");
  if (!found.billing)
    return fail("Este pedido no tiene datos de facturación: va en la global.");
  if (found.stage !== "delivered")
    return fail("La factura se emite cuando el pedido se entrega.");
  const at = await deliveredAt(orderId);
  if (!at) return fail("La factura se emite cuando el pedido se entrega.");
  const month = mtyMonth(at);
  // In a factura global, it's declared there; not in it, it can always
  // get its own (even after the month's global is out).
  if ((await invoicesOfOrder(orderId)).global)
    return fail(
      "Este pedido está en la factura global. Para facturarlo a nombre del cliente, contacta a tu contador.",
    );

  let id = opts.retry ?? null;
  if (id) {
    const row = await getInvoiceRow(id);
    if (!row || row.orderId !== orderId || row.status !== "creating")
      return fail("Esa factura ya no está pendiente.");
  } else {
    id = await claimOrderInvoice({ orderId, month, byUserId: opts.byUserId });
    if (!id) return fail("Este pedido ya tiene factura.");
  }

  const [{ settings }, lines] = await Promise.all([
    getSettingsStrict(),
    getPaidLines(orderId),
  ]);
  const configByLine = new Map(lines.map((l) => [l.cartLineId, l.config]));
  const items = orderItems(
    {
      lines: found.lines.map((l) => ({
        ...l,
        config: configByLine.get(l.cartLineId),
      })),
      shippingCentavos: found.shippingCentavos,
      totalCentavos: found.totalCentavos,
    },
    settings.facturacion,
  );
  if (!items) {
    await failInvoice(id, "Los productos no suman el total cobrado.");
    return fail(
      "Los productos del pedido no suman el total cobrado: factúralo desde el panel de Facturapi.",
    );
  }
  try {
    const stamped = await createInvoice({
      key: id,
      // This order's own data, as checked with the SAT when it was given
      // (the saved customer may have changed since).
      customer: customerBody(found.billing, found.email),
      items,
      paymentForm: await paymentFormOf(found.stripePaymentIntentId),
      use: found.billing.cfdiUse,
    });
    await complete(id, stamped);
  } catch (error) {
    if (error instanceof FacturapiError) {
      await failInvoice(id, error.message);
      return fail(`Facturapi no la timbró: ${error.message}`);
    }
    console.error("invoicing: order invoice got no answer:", error);
    return fail(UNKNOWN);
  }
  const sent = await emailInvoice(id, opts.origin);
  return sent
    ? { ok: true }
    : {
        ok: true,
        message:
          "Factura emitida, pero no pudimos mandar el correo. Reenvíala.",
      };
}

/**
 * The month's factura global to público en general: every order delivered
 * that month without billing data or an invoice of its own, one ticket
 * each. Only once the month is over; the payment form is the one with the
 * most money (credit or debit card).
 */
export async function issueGlobalInvoice(
  month: string,
  opts: { byUserId: string | null; now?: Date; retry?: string },
): Promise<IssueResult> {
  if (!facturapiConfigured()) return fail("Facturación no configurada.");
  if (!monthClosed(month, opts.now ?? new Date()))
    return fail(`${monthText(month)} no ha terminado.`);
  const { settings } = await getSettingsStrict();
  const from = settings.facturacion.globalFrom;
  // Not ours to issue (yet): the accountant does it. Not a failure.
  if (!from || month < from)
    return {
      ok: true,
      message: from
        ? `La factura global se emite desde ${monthText(from)} (Ajustes → Facturación).`
        : "La factura global aún no está activada (Ajustes → Facturación).",
    };

  let id: string;
  if (opts.retry) {
    const row = await getInvoiceRow(opts.retry);
    if (!row || row.kind !== "global" || row.status !== "creating")
      return fail("Esa factura global ya no está pendiente.");
    id = row.id;
  } else {
    if (await liveGlobal(month))
      return { ok: true, message: "La factura global de ese mes ya existe." };
    const candidates = (await ordersDeliveredIn(month)).filter(
      (o) => !o.hasBilling && !o.own && !o.globalId,
    );
    const claimed =
      candidates.length === 0
        ? "empty"
        : await claimGlobal({
            month,
            orderIds: candidates.map((o) => o.id),
            byUserId: opts.byUserId,
          });
    if (claimed === "empty")
      return { ok: true, message: "No hay ventas para la factura global." };
    if (claimed === "taken")
      return { ok: true, message: "La factura global de ese mes ya existe." };
    id = claimed.id;
  }
  // Exactly the orders claimed (a retry stamps the same tickets).
  const orders = await globalOrders(id);
  // The payment form with the most money.
  const byForm = new Map<string, number>();
  for (const o of orders) {
    const form = await paymentFormOf(o.stripePaymentIntentId);
    byForm.set(form, (byForm.get(form) ?? 0) + o.totalCentavos);
  }
  const paymentForm =
    [...byForm.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "04";
  try {
    const stamped = await createInvoice({
      key: id,
      customer: {
        legal_name: "PUBLICO EN GENERAL",
        tax_id: "XAXX010101000",
        tax_system: "616",
        // No CP: Facturapi puts the issuer's own, as the SAT requires.
      },
      items: globalItems(
        orders.map((o) => ({
          label: orderLabel(o.number),
          totalCentavos: o.totalCentavos,
        })),
      ),
      paymentForm,
      use: "S01",
      global: {
        periodicity: "month",
        months: satMonth(month),
        year: Number(month.slice(0, 4)),
      },
    });
    await complete(id, stamped);
    return { ok: true };
  } catch (error) {
    if (error instanceof FacturapiError) {
      await failInvoice(id, error.message);
      return fail(`Facturapi no timbró la global: ${error.message}`);
    }
    console.error("invoicing: global invoice got no answer:", error);
    return fail(UNKNOWN);
  }
}

/**
 * Cancels a stamped invoice with the SAT. Motive 02 (errors, no
 * replacement) or 03 (the sale didn't happen). Big invoices may wait for
 * the customer's acceptance: then it stays valid, "pendiente".
 */
export async function cancelStampedInvoice(
  id: string,
  motive: "02" | "03",
): Promise<IssueResult> {
  const row = await getInvoiceRow(id);
  if (!row || row.status !== "valid" || !row.facturapiId)
    return fail("Esta factura ya no se puede cancelar.");
  try {
    const result = await cancelInFacturapi(row.facturapiId, motive);
    const canceled = result.status === "canceled";
    await setCancellation(id, canceled, result.cancellation_status ?? null);
    return canceled
      ? { ok: true }
      : {
          ok: true,
          message:
            "El SAT pidió la aceptación del cliente: la factura sigue vigente hasta que acepte (o pasen 3 días hábiles).",
        };
  } catch (error) {
    if (error instanceof FacturapiError) return fail(error.message);
    console.error("invoicing: cancel got no answer:", error);
    return fail("Facturapi no respondió. Intenta de nuevo.");
  }
}

/** Asks Facturapi again how a cancellation is going. */
export async function refreshCancellation(id: string): Promise<IssueResult> {
  const row = await getInvoiceRow(id);
  if (!row?.facturapiId) return fail("Factura no encontrada.");
  try {
    const current = await getInvoice(row.facturapiId);
    await setCancellation(
      id,
      current.status === "canceled",
      current.cancellation_status ?? null,
    );
    return { ok: true };
  } catch (error) {
    console.error("invoicing: cancellation refresh failed:", error);
    return fail("Facturapi no respondió. Intenta de nuevo.");
  }
}

/** Emails an order's invoice (PDF and XML attached) to its billing email. */
export async function emailInvoice(
  id: string,
  origin: string,
): Promise<boolean> {
  const row = await getInvoiceRow(id);
  if (!row || row.kind !== "order" || row.status !== "valid" || !row.orderId)
    return false;
  const found = await getOrder(row.orderId);
  const to = found?.billing?.email || found?.email;
  if (!found?.billing || !to || !row.facturapiId || !row.uuid) {
    await recordInvoiceEmail(id, "Sin correo del cliente");
    return false;
  }
  try {
    const [pdf, xml] = await Promise.all([
      invoiceFile(row.facturapiId, "pdf"),
      invoiceFile(row.facturapiId, "xml"),
    ]);
    const label = orderLabel(found.number);
    const folio = folioOf({
      series: row.series,
      folio_number: row.folioNumber,
    });
    const secret = process.env.BETTER_AUTH_SECRET;
    const token = secret ? signOrderToken(found.id, secret) : null;
    const { subject, html, text } = renderInvoiceEmail({
      orderLabel: label,
      legalName: found.billing.legalName,
      rfc: found.billing.rfc,
      folio,
      uuid: row.uuid,
      totalCentavos: row.totalCentavos ?? found.totalCentavos,
      orderUrl: `${origin}/pedido/${found.id}${token ? `?t=${token}` : ""}`,
      contact: CONTACT,
    });
    const base = invoiceFileBase(label, folio);
    const sent = await sendEmail({
      to,
      subject,
      html,
      text,
      replyTo: CONTACT.email ?? undefined,
      attachments: [
        { filename: `${base}.pdf`, content: Buffer.from(pdf) },
        { filename: `${base}.xml`, content: Buffer.from(xml) },
      ],
    });
    await recordInvoiceEmail(id, sent.ok ? null : sent.error);
    return sent.ok;
  } catch (error) {
    console.error("invoicing: invoice email failed:", error);
    await recordInvoiceEmail(id, "No pudimos descargar la factura");
    return false;
  }
}
