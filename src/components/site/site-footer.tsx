import Link from "next/link";
import { PRODUCTS } from "@/lib/catalog/products";
import { CONTACT, NAV_LINKS } from "@/lib/site";
import { BrandLogo } from "./brand-logo";
import { PickupPlace } from "./pickup-place";

// Phones: each link a 44 px row, so a thumb lands on the right one.
const linkClass =
  "text-muted-foreground hover:text-foreground transition-colors max-sm:inline-flex max-sm:min-h-11 max-sm:items-center";

const COLUMNS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Crea tu etiqueta",
    links: NAV_LINKS.filter((l) => l.href !== "/tienda"),
  },
  {
    title: "Tienda",
    links: [
      { href: "/tienda", label: "Ver toda la tienda" },
      ...PRODUCTS.map((p) => ({ href: `/${p.slug}`, label: p.name })),
    ],
  },
  {
    title: "Mi cuenta",
    links: [
      { href: "/cuenta", label: "Mis pedidos" },
      { href: "/cuenta/disenos", label: "Mis diseños" },
    ],
  },
];

export function SiteFooter() {
  return (
    // Hidden on staff pages, which show AdminHeader (globals.css).
    <footer data-site-footer className="border-t">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div className="space-y-2">
          <BrandLogo className="mb-3 h-7" />
          <PickupPlace />
          <p className="text-muted-foreground text-xs">
            Aquí recoges tus pedidos.
          </p>
          {CONTACT.email ? (
            <p className="text-muted-foreground">{CONTACT.email}</p>
          ) : null}
          {CONTACT.whatsapp ? (
            <p className="text-muted-foreground">WhatsApp {CONTACT.whatsapp}</p>
          ) : null}
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title} className="space-y-2">
            <p className="font-semibold">{col.title}</p>
            <ul className="space-y-1 max-sm:space-y-0">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className={linkClass}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="text-muted-foreground mx-auto max-w-7xl px-4 pb-8 text-xs lg:px-8">
        DinLabel es una marca de terceros.
      </p>
    </footer>
  );
}
