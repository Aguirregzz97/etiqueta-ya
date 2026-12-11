import type { Metadata } from "next";
import { AdminNav } from "@/components/admin/nav/admin-nav";
import { PendingInvoicingBanner } from "@/components/admin/invoicing/pending-banner";
import { isOwner, requireStaff } from "@/lib/admin/staff";

export const metadata: Metadata = {
  title: "Panel",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const staff = await requireStaff();
  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 lg:px-8 lg:py-8">
      <AdminNav owner={isOwner(staff)} />
      <PendingInvoicingBanner />
      {children}
    </main>
  );
}
