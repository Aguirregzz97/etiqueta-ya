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
    <Link
      href={section.href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
        current
          ? "bg-background text-foreground shadow-xs"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon aria-hidden className="size-4" />
      {section.label}
    </Link>
  );
}

/**
 * The panel's own navigation, on every /admin page: staff sections, then
 * the owner's behind a "Dueño" label, so shop pages never mix with the
 * customer's account pages.
 */
export function AdminNav({ owner }: { owner: boolean }) {
  const pathname = usePathname();
  const isCurrent = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);
  return (
    <nav
      aria-label="Panel"
      className="bg-muted/60 flex flex-wrap items-center gap-1 rounded-xl border p-1"
    >
      <span className="text-muted-foreground px-2 text-xs font-semibold tracking-wide uppercase">
        Panel
      </span>
      {STAFF_SECTIONS.map((s) => (
        <NavLink key={s.href} section={s} current={isCurrent(s.href)} />
      ))}
      {owner ? (
        <>
          <span
            aria-hidden
            className="bg-border mx-1 hidden h-5 w-px shrink-0 sm:block"
          />
          {/* Phones: the owner's group starts its own line. */}
          <span aria-hidden className="basis-full sm:hidden" />
          <span className="text-muted-foreground px-2 text-xs font-semibold tracking-wide uppercase">
            Dueño
          </span>
          {OWNER_SECTIONS.map((s) => (
            <NavLink key={s.href} section={s} current={isCurrent(s.href)} />
          ))}
        </>
      ) : null}
    </nav>
  );
}
