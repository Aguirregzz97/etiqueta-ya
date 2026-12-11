import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { OrderListItem } from "@/components/orders/order-list-item";
import { buttonVariants } from "@/components/ui/button";
import { getSession } from "@/lib/auth/server";
import { MY_ORDERS_PER_PAGE, parsePage } from "@/lib/orders/reorder";
import { countOrdersForUser, listOrdersForUser } from "@/lib/orders/server";

export const metadata: Metadata = {
  title: "Mi cuenta",
  robots: { index: false, follow: false },
};

const pageHref = (page: number) =>
  page > 1 ? `/cuenta?pagina=${page}` : "/cuenta";

/** /cuenta: "Mis pedidos", newest first, 10 per page. */
export default async function AccountOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string | string[] }>;
}) {
  const session = await getSession();
  // The layout already sent signed-out visitors home.
  if (!session) return null;
  const page = parsePage((await searchParams).pagina);
  // The page still works if the orders can't be loaded.
  const loaded = await Promise.all([
    countOrdersForUser(session.user.id),
    listOrdersForUser(
      session.user.id,
      MY_ORDERS_PER_PAGE,
      (page - 1) * MY_ORDERS_PER_PAGE,
    ),
  ]).catch((error) => {
    console.error("orders: could not load the account's orders:", error);
    return null;
  });
  const pages = loaded
    ? Math.max(1, Math.ceil(loaded[0] / MY_ORDERS_PER_PAGE))
    : 1;
  if (loaded && page > pages) redirect(pageHref(pages));
  const [total, orders] = loaded ?? [0, null];

  return (
    <section id="pedidos" className="scroll-mt-24 space-y-4">
      <h2 className="text-xl font-semibold tracking-tight">
        Mis pedidos
        {total > 0 ? (
          <span className="text-muted-foreground font-normal"> · {total}</span>
        ) : null}
      </h2>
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
          {pages > 1 ? (
            <nav
              aria-label="Páginas"
              className="flex items-center justify-between text-sm"
              data-testid="orders-pages"
            >
              <span className="text-muted-foreground tabular-nums">
                Página {page} de {pages}
              </span>
              <div className="flex gap-2">
                {page > 1 ? (
                  <Link
                    href={pageHref(page - 1)}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    Anteriores
                  </Link>
                ) : null}
                {page < pages ? (
                  <Link
                    href={pageHref(page + 1)}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    Más antiguos
                  </Link>
                ) : null}
              </div>
            </nav>
          ) : null}
        </>
      )}
    </section>
  );
}
