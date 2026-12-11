"use client";

import {
  ChartColumnIcon,
  ClipboardListIcon,
  ReceiptTextIcon,
  SlidersHorizontalIcon,
  TruckIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface Section {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** Every staff member's pages. */
export const STAFF_SECTIONS: readonly Section[] = [
  { href: "/admin/pedidos", label: "Pedidos", icon: ClipboardListIcon },
  { href: "/admin/recolecciones", label: "Recolecciones", icon: TruckIcon },
  { href: "/admin/facturacion", label: "Facturación", icon: ReceiptTextIcon },
  { href: "/admin/ajustes", label: "Ajustes", icon: SlidersHorizontalIcon },
];

/** The owner's own pages (404 for staff). */
export const OWNER_SECTIONS: readonly Section[] = [
  { href: "/admin/ventas", label: "Ventas", icon: ChartColumnIcon },
  { href: "/admin/usuarios", label: "Usuarios", icon: UsersIcon },
];

function NavLink({ section, current }: { section: Section; current: boolean }) {
  const Icon = section.icon;
  return (
    <li>
      <Link
        href={section.href}
        aria-current={current ? "page" : undefined}
        className={cn(
          // The focus ring inside: the phones' scrolling row clips outside.
          "focus-visible:ring-ring flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
          current
            ? "bg-brand/10 text-brand-ink"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Icon aria-hidden className="size-4 shrink-0" />
        {section.label}
      </Link>
    </li>
  );
}

/** One group of sections, under its name on wide screens. */
function Group({
  title,
  sections,
  isCurrent,
  className,
}: {
  title: string;
  sections: readonly Section[];
  isCurrent: (href: string) => boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1 xl:block", className)}>
      <p className="text-muted-foreground hidden px-3 pb-1 text-xs font-semibold tracking-wide uppercase xl:block">
        {title}
      </p>
      <ul className="flex gap-1 xl:flex-col" aria-label={title}>
        {sections.map((s) => (
          <NavLink key={s.href} section={s} current={isCurrent(s.href)} />
        ))}
      </ul>
    </div>
  );
}

/**
 * The panel's own navigation, on every /admin page, like the account's: a
 * column beside the content from xl (below, laptops keep the width for
 * the board) (staff sections under "Panel",
 * then the owner's under "Dueño"), one scrolling row of pills on smaller
 * ones, so shop pages never mix with the customer's account pages.
 */
export function AdminNav({ owner }: { owner: boolean }) {
  const pathname = usePathname();
  const isCurrent = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);
  const navRef = useRef<HTMLElement>(null);
  // Below xl the row scrolls sideways: keep the current page's pill in
  // view, on navigation and when the row's width changes (rotation).
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const center = () => {
      const current = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (current && nav.scrollWidth > nav.clientWidth)
        nav.scrollTo({
          left:
            current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2,
        });
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [pathname]);
  return (
    <nav
      ref={navRef}
      aria-label="Panel"
      className="relative -mx-4 flex gap-1 overflow-x-auto px-4 py-1 xl:mx-0 xl:flex-col xl:gap-6 xl:overflow-visible xl:px-0 xl:py-0"
    >
      <Group title="Panel" sections={STAFF_SECTIONS} isCurrent={isCurrent} />
      {owner ? (
        <Group
          title="Dueño"
          sections={OWNER_SECTIONS}
          isCurrent={isCurrent}
          // Phones: a line between the groups instead of their names.
          className="border-l pl-1 xl:border-l-0 xl:pl-0"
        />
      ) : null}
    </nav>
  );
}
