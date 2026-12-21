"use client";

import { ChevronDownIcon, MenuIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CartButton } from "@/components/cart/cart-button";
import { ModeToggle } from "@/components/mode-toggle";
import { BrandLogo } from "@/components/site/brand-logo";
import { LabelKindIcon } from "@/components/site/label-kind-icon";
import { UserMenu } from "@/components/site/user-menu";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { PRODUCTS } from "@/lib/catalog/products";
import { CREATE_LABEL_OPTIONS, NAV_LINKS, type CreateOption } from "@/lib/site";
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

/** Icon, name and what sets it apart: one kind of custom label. */
function CreateOptionText({ option }: { option: CreateOption }) {
  return (
    <>
      <span className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-lg">
        <LabelKindIcon kind={option.kind} />
      </span>
      <span className="min-w-0">
        <span className="block font-medium">{option.label}</span>
        {/* Stays grey on a focused menu item (the item recolors children). */}
        <span className="text-muted-foreground! block text-xs text-pretty">
          {option.description}
        </span>
      </span>
    </>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    // Hidden on staff pages, which show AdminHeader (globals.css).
    <header
      data-site-header
      className="bg-background/80 supports-backdrop-filter:bg-background/60 sticky top-0 z-40 h-(--header-h) border-b backdrop-blur"
    >
      <div className="mx-auto flex h-full max-w-7xl items-center gap-6 px-4 lg:px-8">
        <Link
          href="/"
          className="focus-visible:ring-ring inline-flex shrink-0 items-center rounded-md outline-none focus-visible:ring-3 max-lg:min-h-11"
        >
          <BrandLogo className="h-6 lg:h-7" />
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
                      "text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring inline-flex items-center rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3",
                      active && "text-foreground bg-muted",
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Phones: each 32 px icon button gets a 44 px touch area (an invisible
            6 px margin around it), and the 12 px gap keeps neighbors' areas
            from overlapping. */}
        <div className="ml-auto flex items-center gap-3 lg:gap-2.5 max-lg:[&>*]:relative max-lg:[&>*]:after:absolute max-lg:[&>*]:after:-inset-1.5">
          <CartButton />
          <UserMenu />
          <ModeToggle />
          {/* Two kinds of custom label: the button asks which one. */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button className="hidden lg:inline-flex" />}
            >
              Crear etiqueta
              <ChevronDownIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-80 p-1.5"
              data-testid="create-label-menu"
            >
              {CREATE_LABEL_OPTIONS.map((option) => (
                <DropdownMenuItem
                  key={option.href}
                  render={<Link href={option.href} />}
                  className="items-start gap-3 rounded-lg p-2.5"
                >
                  <CreateOptionText option={option} />
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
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
              // From the screen edge on the drawer curve: in 300 ms, out 200.
              className="w-80 max-w-[85vw] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:duration-200 data-[side=right]:data-ending-style:translate-x-full data-[side=right]:data-starting-style:translate-x-full"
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
              <nav aria-label="Menú principal" className="space-y-5 px-4 pb-6">
                <div className="space-y-1">
                  <p className="text-muted-foreground px-3 text-sm">
                    Crear etiqueta
                  </p>
                  <ul className="space-y-1">
                    {CREATE_LABEL_OPTIONS.map((option) => {
                      const active = isActive(pathname, option.href);
                      return (
                        <li key={option.href}>
                          <Link
                            href={option.href}
                            onClick={() => setOpen(false)}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              "hover:bg-muted flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors",
                              active && "bg-muted",
                            )}
                          >
                            <CreateOptionText option={option} />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <ul className="space-y-1 border-t pt-4">
                  {NAV_LINKS.filter((link) => link.kind === undefined).map(
                    (link) => {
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
                            <span className="block font-medium">
                              {link.label}
                            </span>
                            <span className="text-muted-foreground block text-xs">
                              {link.description}
                            </span>
                          </Link>
                        </li>
                      );
                    },
                  )}
                </ul>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
