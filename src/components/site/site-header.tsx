"use client";

import { MenuIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CartButton } from "@/components/cart/cart-button";
import { ModeToggle } from "@/components/mode-toggle";
import { UserMenu } from "@/components/site/user-menu";
import { Button } from "@/components/ui/button";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { NAV_GROUPS } from "@/lib/site";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="bg-background/80 supports-backdrop-filter:bg-background/60 sticky top-0 z-40 h-(--header-h) border-b backdrop-blur">
      <div className="mx-auto flex h-full max-w-7xl items-center gap-6 px-4 lg:px-8">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          Etiqueta<span className="text-brand-ink">Ya</span>
        </Link>

        <NavigationMenu className="hidden md:flex">
          <NavigationMenuList>
            {NAV_GROUPS.map((group) => (
              <NavigationMenuItem key={group.label}>
                <NavigationMenuTrigger>{group.label}</NavigationMenuTrigger>
                <NavigationMenuContent>
                  <ul className="grid w-[26rem] gap-1 p-2">
                    {group.links.map((link) => (
                      <li key={link.href}>
                        <NavigationMenuLink
                          render={<Link href={link.href} />}
                          // Base UI sets aria-current and data-active from this.
                          active={pathname === link.href}
                          // The header persists across navigations, so close
                          // the popup when a link is followed.
                          closeOnClick
                          className="flex-col items-start gap-0.5"
                        >
                          <span className="font-medium">{link.label}</span>
                          <span className="text-muted-foreground text-xs">
                            {link.description}
                          </span>
                        </NavigationMenuLink>
                      </li>
                    ))}
                  </ul>
                </NavigationMenuContent>
              </NavigationMenuItem>
            ))}
          </NavigationMenuList>
        </NavigationMenu>

        <div className="ml-auto flex items-center gap-2.5">
          <CartButton />
          <UserMenu />
          <ModeToggle />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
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
              <nav aria-label="Menú principal" className="space-y-6 px-4 pb-6">
                {NAV_GROUPS.map((group) => (
                  <div key={group.label} className="space-y-2">
                    <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                      {group.label}
                    </p>
                    <ul className="space-y-1">
                      {group.links.map((link) => (
                        <li key={link.href}>
                          <Link
                            href={link.href}
                            onClick={() => setOpen(false)}
                            aria-current={
                              pathname === link.href ? "page" : undefined
                            }
                            className={cn(
                              "hover:bg-muted block rounded-lg px-3 py-2 transition-colors",
                              pathname === link.href && "bg-muted",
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
                      ))}
                    </ul>
                  </div>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
