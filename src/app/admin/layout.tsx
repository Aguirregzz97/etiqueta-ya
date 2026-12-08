import type { Metadata } from "next";
import { requireStaff } from "@/lib/admin/staff";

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
  await requireStaff();
  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-10 lg:px-8">
      {children}
    </main>
  );
}
