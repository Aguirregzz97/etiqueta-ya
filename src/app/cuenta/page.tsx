import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/server";
import { withAuthNotice } from "@/lib/auth/notice";

export const metadata: Metadata = {
  title: "Mi cuenta · EtiquetaYa",
  robots: { index: false },
};

export default async function AccountPage() {
  const session = await getSession();
  if (!session) redirect(withAuthNotice("/", "required"));

  const { name, email, image } = session.user;
  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-4 py-12 lg:px-8">
      <h1 className="text-3xl font-semibold tracking-tight">Mi cuenta</h1>
      <section className="bg-card flex items-center gap-4 rounded-2xl border p-6">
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
          <p className="truncate font-medium">{name}</p>
          <p className="text-muted-foreground truncate text-sm">{email}</p>
        </div>
      </section>
      <p className="text-muted-foreground">
        Aquí verás tus pedidos, cotizaciones y diseños guardados.
      </p>
    </main>
  );
}
