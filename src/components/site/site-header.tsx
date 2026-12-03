"use client";

import { MenuIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CartButton } from "@/components/cart/cart-button";
import { ModeToggle } from "@/components/mode-toggle";
import { UserMenu } from "@/components/site/user-menu";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { PRODUCTS } from "@/lib/catalog/products";
import { CREATE_LABEL_HREF, NAV_LINKS } from "@/lib/site";
import { cn } from "@/lib/utils";

function matches(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The shop link also covers every product page. */
function isActive(pathname: string, href: string) {
  if (matches(pathname, href)) return true;
  return (
    href === "/tienda" &&
    PRODUCTS.some((product) => matches(pathname, `/${product.slug}`))
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="bg-background/80 supports-backdrop-filter:bg-background/60 sticky top-0 z-40 h-(--header-h) border-b backdrop-blur">
      <div className="mx-auto flex h-full max-w-7xl items-center gap-6 px-4 lg:px-8">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          Etiqueta<span className="text-brand-ink">Ya</span>
        </Link>

        <nav aria-label="Principal" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV_LINKS.map((link) => {
              const active = isActive(pathname, link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "text-muted-foreground hover:text-foreground hover:bg-muted inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                      active && "text-foreground bg-muted",
                    )}
                  >
                    {link.label}
                    {link.tag ? (
                      <span className="bg-brand/10 text-brand-ink rounded-full px-1.5 py-0.5 text-[10px] font-semibold">
                        {link.tag}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2.5">
          <CartButton />
          <UserMenu />
          <ModeToggle />
          <Link
            href={CREATE_LABEL_HREF}
            className={cn(buttonVariants(), "hidden lg:inline-flex")}
          >
            Crear etiqueta
          </Link>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden"
                  aria-label="Abrir menú"
                />
              }
            >
              <MenuIcon />
            </SheetTrigger>
            <SheetContent
              side="right"
              showCloseButton={false}
              className="w-80 max-w-[85vw]"
            >
              <SheetClose
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="absolute top-3 right-3"
                    aria-label="Cerrar menú"
                  />
                }
              >
                <XIcon />
              </SheetClose>
              <SheetHeader>
                <SheetTitle>Menú</SheetTitle>
              </SheetHeader>
              <nav aria-label="Menú principal" className="space-y-4 px-4 pb-6">
                <ul className="space-y-1">
                  {NAV_LINKS.map((link) => {
                    const active = isActive(pathname, link.href);
                    return (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          onClick={() => setOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "hover:bg-muted block rounded-xl px-3 py-2.5 transition-colors",
                            active && "bg-muted",
                          )}
                        >
                          <span className="flex items-center gap-2 font-medium">
                            {link.label}
                            {link.tag ? (
                              <span className="bg-brand/10 text-brand-ink rounded-full px-1.5 py-0.5 text-[10px] font-semibold">
                                {link.tag}
                              </span>
                            ) : null}
                          </span>
                          <span className="text-muted-foreground block text-xs">
                            {link.description}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <Link
                  href={CREATE_LABEL_HREF}
                  onClick={() => setOpen(false)}
                  className={cn(buttonVariants({ size: "lg" }), "w-full")}
                >
                  Crear etiqueta
                </Link>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
