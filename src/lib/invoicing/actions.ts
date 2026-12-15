"use server";

// Invoicing actions. Customers: save their datos de facturación (/cuenta)
// and ask for an order's invoice (/pedido). Staff: issue, retry, resend and
// cancel invoices, send an order to the global, and issue the global.
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/admin/staff";
import { getSession } from "@/lib/auth/server";
import { getRequester } from "@/lib/design-files/server";
import { findOrderForLink, findOrderForRequester } from "@/lib/orders/server";
import { siteOrigin } from "@/lib/stripe/server";
import { validateBilling, type BillingData } from "./billing";
import { FacturapiError, facturapiConfigured, saveCustomer } from "./facturapi";
import {
  cancelStampedInvoice,
  emailInvoice,
  issueGlobalInvoice,
  issueOrderInvoice,
  refreshCancellation,
} from "./issue";
import { invoiceRequestOpen, MONTH_PATTERN, monthText } from "./period";
import {
  deleteBillingProfile,
  deliveredAt,
  getBillingProfile,
  getInvoiceRow,
  invoicesOfOrder,
  saveBillingProfile,
  setOrderBilling,
} from "./server";

export type BillingResult =
  | { ok: true; message?: string }
  | {
      ok: false;
      /** Field errors (ours), or the SAT's objections. */
      errors?: Partial<Record<keyof BillingData, string>>;
      message?: string;
    };

const NOT_CONFIGURED = "La facturación no está disponible por ahora.";

/**
 * Saves the customer in Facturapi and asks the SAT if the data matches;
 * the SAT's objections come back as the form's message.
 */
async function checkWithSat(
  data: BillingData,
  opts: { id?: string | null; email?: string | null },
): Promise<
  { ok: true; customerId: string } | { ok: false; result: BillingResult }
> {
  try {
    const { id, problems } = await saveCustomer(data, opts);
    if (problems.length > 0)
      return {
        ok: false,
        result: {
          ok: false,
          message: `El SAT no reconoce estos datos: ${problems.join(" ")} Revisa que coincidan con tu constancia.`,
        },
      };
    return { ok: true, customerId: id };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof FacturapiError)
      return { ok: false, result: { ok: false, message: error.message } };
    console.error("invoicing: customer check failed:", error);
    return {
      ok: false,
      result: {
        ok: false,
        message: "No pudimos revisar tus datos con el SAT. Intenta de nuevo.",
      },
    };
  }
}

/** /cuenta/facturacion: the signed-in customer's datos de facturación. */
export async function saveMyBilling(input: unknown): Promise<BillingResult> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Inicia sesión." };
  if (!facturapiConfigured()) return { ok: false, message: NOT_CONFIGURED };
  const parsed = validateBilling(input);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  const current = await getBillingProfile(session.user.id);
  const checked = await checkWithSat(parsed.data, {
    id: current?.facturapiCustomerId,
    email: session.user.email,
  });
  if (!checked.ok) return checked.result;
  await saveBillingProfile(session.user.id, parsed.data, checked.customerId);
  revalidatePath("/cuenta/facturacion");
  return { ok: true };
}

export async function deleteMyBilling(): Promise<BillingResult> {
  const session = await getSession();
  if (!session) return { ok: false, message: "Inicia sesión." };
  await deleteBillingProfile(session.user.id);
  revalidatePath("/cuenta/facturacion");
  return { ok: true };
}

const orderInput = z.object({
  orderId: z.uuid(),
  token: z.string().optional(),
});

/**
 * /pedido/[id]: the customer asks for this order's invoice. Delivered
 * orders are invoiced right away; others when they're delivered. Not once
 * the order is in its month's factura global, nor after the month it was
 * delivered in closed (its sales go in the global; staff can still help).
 */
export async function requestOrderInvoice(
  ref: unknown,
  input: unknown,
): Promise<BillingResult> {
  const r = orderInput.safeParse(ref);
  if (!r.success) return { ok: false, message: "Pedido no válido." };
  const found =
    (await findOrderForRequester(r.data.orderId, await getRequester())) ??
    (await findOrderForLink(r.data.orderId, r.data.token));
  if (!found || found.status !== "paid")
    return { ok: false, message: "No encontramos el pedido." };
  if (found.stage === "refunded")
    return { ok: false, message: "Este pedido se reembolsó." };
  if (!facturapiConfigured()) return { ok: false, message: NOT_CONFIGURED };
  const parsed = validateBilling(input);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };

  const { own, global } = await invoicesOfOrder(found.id);
  if (own.some((i) => i.status === "valid" || i.status === "creating"))
    return { ok: false, message: "Este pedido ya tiene factura." };
  if (global)
    return {
      ok: false,
      message: `Este pedido ya se incluyó en la factura global de ${monthText(global.month)}. Escríbenos y lo revisamos.`,
    };
  if (
    found.stage === "delivered" &&
    !invoiceRequestOpen(
      // Without the step in its history (old or fixed by hand): its payment.
      (await deliveredAt(found.id)) ?? found.paidAt ?? found.createdAt,
      new Date(),
    )
  )
    return {
      ok: false,
      message:
        "El mes de tu pedido ya cerró y no podemos facturarlo desde aquí. Escríbenos y lo revisamos.",
    };

  const checked = await checkWithSat(parsed.data, {
    id:
      found.billing?.rfc === parsed.data.rfc
        ? found.billing.facturapiCustomerId
        : null,
    email: found.email,
  });
  if (!checked.ok) return checked.result;
  if (
    !(await setOrderBilling(found.id, {
      ...parsed.data,
      facturapiCustomerId: checked.customerId,
    }))
  ) {
    // Refused in the same statement that would save it: it got its own
    // invoice, or went in the factura global, while the SAT answered.
    const now = await invoicesOfOrder(found.id);
    return {
      ok: false,
      message: now.global
        ? `Este pedido ya se incluyó en la factura global de ${monthText(now.global.month)}. Escríbenos y lo revisamos.`
        : "Este pedido ya tiene factura.",
    };
  }
  revalidatePath(`/pedido/${found.id}`);
  revalidatePath("/admin", "layout");
  if (found.stage !== "delivered")
    return {
      ok: true,
      message: "Listo: te enviaremos la factura cuando entreguemos tu pedido.",
    };
  const issued = await issueOrderInvoice(found.id, {
    byUserId: null,
    origin: await siteOrigin(),
  });
  revalidatePath(`/pedido/${found.id}`);
  return issued.ok
    ? { ok: true, message: "Listo: te enviamos la factura por correo." }
    : {
        ok: true,
        message:
          "Guardamos tus datos. Hubo un problema al emitir la factura; la revisaremos y te la enviaremos.",
      };
}

/* ---------- Staff ---------- */

export type StaffInvoiceResult =
  { ok: true; message?: string } | { ok: false; message: string };

function revalidateOrder(orderId: string | null) {
  if (orderId) revalidatePath(`/admin/pedidos/${orderId}`);
  // Also the admin layout's invoicing warning.
  revalidatePath("/admin", "layout");
}

const uuid = z.uuid();

export async function staffIssueInvoice(
  orderIdRaw: unknown,
  retryRaw?: unknown,
): Promise<StaffInvoiceResult> {
  const staff = await requireStaff();
  const orderId = uuid.safeParse(orderIdRaw);
  const retry = retryRaw === undefined ? null : uuid.safeParse(retryRaw);
  if (!orderId.success || (retry && !retry.success))
    return { ok: false, message: "Pedido no válido." };
  const result = await issueOrderInvoice(orderId.data, {
    byUserId: staff.userId,
    origin: await siteOrigin(),
    retry: retry?.data,
  });
  revalidateOrder(orderId.data);
  return result;
}

export async function staffResendInvoice(
  idRaw: unknown,
): Promise<StaffInvoiceResult> {
  await requireStaff();
  const id = uuid.safeParse(idRaw);
  if (!id.success) return { ok: false, message: "Factura no válida." };
  const sent = await emailInvoice(id.data, await siteOrigin());
  const row = await getInvoiceRow(id.data);
  revalidateOrder(row?.orderId ?? null);
  return sent
    ? { ok: true }
    : { ok: false, message: "No pudimos mandar el correo." };
}

const motive = z.enum(["02", "03"]);

export async function staffCancelInvoice(
  idRaw: unknown,
  motiveRaw: unknown,
): Promise<StaffInvoiceResult> {
  await requireStaff();
  const id = uuid.safeParse(idRaw);
  const m = motive.safeParse(motiveRaw);
  if (!id.success || !m.success)
    return { ok: false, message: "Revisa el motivo." };
  const result = await cancelStampedInvoice(id.data, m.data);
  const row = await getInvoiceRow(id.data);
  revalidateOrder(row?.orderId ?? null);
  return result;
}

export async function staffRefreshCancellation(
  idRaw: unknown,
): Promise<StaffInvoiceResult> {
  await requireStaff();
  const id = uuid.safeParse(idRaw);
  if (!id.success) return { ok: false, message: "Factura no válida." };
  const result = await refreshCancellation(id.data);
  const row = await getInvoiceRow(id.data);
  revalidateOrder(row?.orderId ?? null);
  return result;
}

/** The order goes in the month's global instead (its data is dropped). */
export async function staffClearBilling(
  orderIdRaw: unknown,
): Promise<StaffInvoiceResult> {
  await requireStaff();
  const orderId = uuid.safeParse(orderIdRaw);
  if (!orderId.success) return { ok: false, message: "Pedido no válido." };
  const done = await setOrderBilling(orderId.data, null);
  revalidateOrder(orderId.data);
  return done
    ? { ok: true }
    : { ok: false, message: "Este pedido ya tiene una factura vigente." };
}

export async function staffIssueGlobal(
  monthRaw: unknown,
  retryRaw?: unknown,
): Promise<StaffInvoiceResult> {
  const staff = await requireStaff();
  const month = z.string().regex(MONTH_PATTERN).safeParse(monthRaw);
  const retry = retryRaw === undefined ? null : uuid.safeParse(retryRaw);
  if (!month.success || (retry && !retry.success))
    return { ok: false, message: "Mes no válido." };
  const result = await issueGlobalInvoice(month.data, {
    byUserId: staff.userId,
    retry: retry?.data,
  });
  revalidatePath("/admin", "layout");
  return result;
}
