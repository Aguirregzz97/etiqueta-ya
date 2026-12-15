import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from "@/components/ui/pagination";
import { pageItems } from "@/lib/orders/reorder";
import { cn } from "@/lib/utils";

/**
 * "Mis pedidos" pages: ‹ Más recientes 1 2 3 Más antiguos ›. Built on the
 * shadcn pagination layout with next/link (no full reload, prefetch) and
 * real links (the registry's PaginationLink renders role="button").
 */
export function OrdersPagination({
  page,
  pages,
  href,
}: {
  page: number;
  pages: number;
  href: (page: number) => string;
}) {
  const link = (active: boolean, size: "icon" | "default") =>
    buttonVariants({ variant: active ? "outline" : "ghost", size });
  return (
    <Pagination aria-label="Páginas" className="mx-0 w-auto">
      <PaginationContent>
        {page > 1 ? (
          <PaginationItem>
            <Link
              href={href(page - 1)}
              aria-label="Más recientes"
              className={cn(link(false, "default"), "pl-1.5")}
            >
              <ChevronLeftIcon data-icon="inline-start" />
              <span className="hidden sm:block">Más recientes</span>
            </Link>
          </PaginationItem>
        ) : null}
        {pageItems(page, pages).map((n, i) => (
          <PaginationItem key={n === "gap" ? `gap-${i}` : n}>
            {n === "gap" ? (
              <PaginationEllipsis />
            ) : (
              <Link
                href={href(n)}
                aria-label={`Página ${n}`}
                aria-current={n === page ? "page" : undefined}
                className={link(n === page, "icon")}
              >
                {n}
              </Link>
            )}
          </PaginationItem>
        ))}
        {page < pages ? (
          <PaginationItem>
            <Link
              href={href(page + 1)}
              aria-label="Más antiguos"
              className={cn(link(false, "default"), "pr-1.5")}
            >
              <span className="hidden sm:block">Más antiguos</span>
              <ChevronRightIcon data-icon="inline-end" />
            </Link>
          </PaginationItem>
        ) : null}
      </PaginationContent>
    </Pagination>
  );
}
