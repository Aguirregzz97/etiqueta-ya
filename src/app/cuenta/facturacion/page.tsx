import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountBilling } from "@/components/invoicing/account-billing";
import { getSession } from "@/lib/auth/server";
import { facturapiConfigured } from "@/lib/invoicing/facturapi";
import { getBillingProfile } from "@/lib/invoicing/server";

export const metadata: Metadata = {
  title: "Datos de facturación",
  robots: { index: false, follow: false },
};

/** /cuenta/facturacion: the customer's datos de facturación. */
export default async function AccountBillingPage() {
  const session = await getSession();
  if (!session) return null;
  if (!facturapiConfigured()) notFound();
  const billing = await getBillingProfile(session.user.id).catch((error) => {
    console.error("invoicing: could not load the billing data:", error);
    return undefined;
  });
  return (
    <section className="bg-card space-y-4 rounded-2xl border p-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">
          Datos de facturación
        </h2>
        <p className="text-muted-foreground text-sm text-pretty">
          Con tus datos guardados, te enviamos la factura (PDF y XML) de cada
          pedido cuando lo entregamos.
        </p>
      </div>
      {billing === undefined ? (
        <p className="text-muted-foreground">
          No pudimos cargar tus datos. Intenta de nuevo en un momento.
        </p>
      ) : (
        <AccountBilling
          saved={
            billing
              ? {
                  rfc: billing.rfc,
                  legalName: billing.legalName,
                  zip: billing.zip,
                  taxSystem: billing.taxSystem,
                  cfdiUse: billing.cfdiUse,
                  email: billing.email,
                }
              : null
          }
          accountEmail={session.user.email}
        />
      )}
    </section>
  );
}
