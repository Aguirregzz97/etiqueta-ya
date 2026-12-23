"use client";

import {
  ImagesIcon,
  PackageIcon,
  ReceiptTextIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const SECTIONS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/cuenta", label: "Mis pedidos", icon: PackageIcon },
  { href: "/cuenta/disenos", label: "Mis diseños", icon: ImagesIcon },
  {
    href: "/cuenta/facturacion",
    label: "Datos de facturación",
    icon: ReceiptTextIcon,
  },
];

/**
 * The account's sections: a column beside the content on wide screens, a
 * row of pills above it on phones.
 */
export function AccountNav({ invoicing }: { invoicing: boolean }) {
  const path = usePathname();
  const sections = invoicing
    ? SECTIONS
    : SECTIONS.filter((s) => s.href !== "/cuenta/facturacion");
  return (
    <nav
      aria-label="Mi cuenta"
      className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0"
    >
      <ul className="flex gap-1 md:flex-col">
        {sections.map((s) => {
          const current = path === s.href;
          return (
            <li key={s.href}>
              <Link
                href={s.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                  current
                    ? "bg-brand/10 text-brand-ink"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <s.icon aria-hidden className="size-4 shrink-0" />
                {s.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
