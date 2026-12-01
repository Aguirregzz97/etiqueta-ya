import Link from "next/link";
import { CONTACT, NAV_GROUPS } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm sm:grid-cols-3 lg:px-8">
        <div className="space-y-2">
          <p className="font-semibold">EtiquetaYa</p>
          <p className="text-muted-foreground">Monterrey, Nuevo León</p>
          {CONTACT.email ? (
            <p className="text-muted-foreground">{CONTACT.email}</p>
          ) : null}
          {CONTACT.whatsapp ? (
            <p className="text-muted-foreground">WhatsApp {CONTACT.whatsapp}</p>
          ) : null}
        </div>
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-2">
            <p className="font-semibold">{group.label}</p>
            <ul className="space-y-1">
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                  >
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
