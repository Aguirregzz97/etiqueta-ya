import Image from "next/image";
import { redirect } from "next/navigation";
import { AccountNav } from "@/components/account/account-nav";
import { withAuthNotice } from "@/lib/auth/notice";
import { getSession } from "@/lib/auth/server";
import { facturapiConfigured } from "@/lib/invoicing/facturapi";

/**
 * Every /cuenta page: who's signed in, then the sections (Mis pedidos,
 * Datos de facturación) beside the content, so each section is its own
 * page however long the order list grows.
 */
export default async function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect(withAuthNotice("/", "required"));
  const { name, email, image } = session.user;
  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-12 lg:px-8">
      <header className="flex items-center gap-4">
        {image ? (
          <Image
            src={image}
            alt=""
            width={56}
            height={56}
            className="size-14 rounded-full"
          />
        ) : null}
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">Mi cuenta</h1>
          <p className="text-muted-foreground truncate text-sm">
            {name} · {email}
          </p>
        </div>
      </header>
      <div className="grid items-start gap-6 md:grid-cols-[13rem_minmax(0,1fr)]">
        <div className="md:sticky md:top-24">
          <AccountNav invoicing={facturapiConfigured()} />
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </main>
  );
}
