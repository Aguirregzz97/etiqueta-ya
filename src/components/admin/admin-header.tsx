import { StoreIcon } from "lucide-react";
import Link from "next/link";
import { ModeToggle } from "@/components/mode-toggle";
import { UserMenu } from "@/components/site/user-menu";

/**
 * The admin's own slim bar: the brand marked "Panel", a way back to the
 * store, the account menu and the theme. Rendered by the admin layout only
 * once the visitor is confirmed staff; its `data-admin-header` hides the
 * store's header and footer (globals.css), so anyone else who opens an
 * /admin link gets the store's 404 with the store's header and footer.
 */
export function AdminHeader() {
  return (
    <header
      data-admin-header
      className="bg-background/80 supports-backdrop-filter:bg-background/60 sticky top-0 z-40 h-(--header-h) border-b backdrop-blur"
    >
      <div className="mx-auto flex h-full max-w-7xl items-center gap-3 px-4 lg:px-8">
        <Link
          href="/admin/pedidos"
          className="focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 rounded-md text-lg font-semibold tracking-tight outline-none focus-visible:ring-3"
        >
          <span>
            Etiqueta<span className="text-brand-ink">Ya</span>
          </span>
          <span className="bg-muted text-muted-foreground rounded-md px-1.5 py-0.5 text-xs font-medium tracking-normal">
            Panel
          </span>
        </Link>
        <div className="ml-auto flex items-center gap-3 lg:gap-2.5 max-lg:[&>*]:relative max-lg:[&>*]:after:absolute max-lg:[&>*]:after:-inset-1.5">
          <Link
            href="/"
            aria-label="Ver tienda"
            className="text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring inline-flex size-8 items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors outline-none focus-visible:ring-3 sm:size-auto sm:px-3 sm:py-1.5"
          >
            <StoreIcon aria-hidden className="size-4" />
            {/* Phones: the icon alone. */}
            <span className="hidden sm:inline">Ver tienda</span>
          </Link>
          <UserMenu />
          <ModeToggle />
        </div>
      </div>
    </header>
  );
}
