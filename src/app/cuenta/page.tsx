import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/server";
import { withAuthNotice } from "@/lib/auth/notice";
import { OrderListItem } from "@/components/orders/order-list-item";
import { buttonVariants } from "@/components/ui/button";
import { MY_ORDERS_LIMIT } from "@/lib/orders/reorder";
import { listOrdersForUser } from "@/lib/orders/server";

export const metadata: Metadata = {
  title: "Mi cuenta",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const session = await getSession();
  if (!session) redirect(withAuthNotice("/", "required"));

  const { name, email, image } = session.user;
  // The page still works if the orders can't be loaded.
  const orders = await listOrdersForUser(session.user.id).catch((error) => {
    console.error("orders: could not load the account's orders:", error);
    return null;
  });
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
      <section id="pedidos" className="scroll-mt-24 space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">Mis pedidos</h2>
        {orders === null ? (
          <p className="text-muted-foreground">
            No pudimos cargar tus pedidos. Intenta de nuevo en un momento.
          </p>
        ) : orders.length === 0 ? (
          <div className="bg-card space-y-3 rounded-2xl border p-6 text-center">
            <p className="text-muted-foreground">Aún no tienes pedidos.</p>
            <Link
              href="/etiquetas-para-productos"
              className={buttonVariants({ variant: "outline" })}
            >
              Diseña tus etiquetas
            </Link>
          </div>
        ) : (
          <>
            <ul className="space-y-3">
              {orders.map((o) => (
                <li key={o.id}>
                  <OrderListItem order={o} />
                </li>
              ))}
            </ul>
            {orders.length >= MY_ORDERS_LIMIT ? (
              <p className="text-muted-foreground text-center text-sm">
                Mostrando tus {MY_ORDERS_LIMIT} pedidos más recientes. Si buscas
                uno anterior, escríbenos.
              </p>
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}
