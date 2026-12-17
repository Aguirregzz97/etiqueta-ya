import type { Metadata } from "next";
import { AdminHeader } from "@/components/admin/admin-header";
import { AdminNav } from "@/components/admin/nav/admin-nav";
import { SmoothAnchors } from "@/components/admin/smooth-anchors";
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
    <>
      {/* Only now (staff confirmed): it replaces the store's header and
          footer, so a 404 for anyone else keeps the store's. */}
      <AdminHeader />
      <SmoothAnchors />
      {/* Wider than the store's pages: the menu sits beside the order board. */}
      <main className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)] items-start gap-6 px-4 py-6 lg:gap-8 lg:px-8 lg:py-8 xl:grid-cols-[12rem_minmax(0,1fr)]">
        <div className="xl:sticky xl:top-24">
          <AdminNav owner={isOwner(staff)} />
        </div>
        <div className="min-w-0 space-y-6">
          <PendingInvoicingBanner />
          {children}
        </div>
      </main>
    </>
  );
}
