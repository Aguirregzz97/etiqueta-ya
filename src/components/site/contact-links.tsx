import { CONTACT } from "@/lib/site";

/** The shop's email and WhatsApp as links; nothing when neither is set. */
export function ContactLinks() {
  const whatsapp = CONTACT.whatsapp?.replace(/\D/g, "");
  if (!CONTACT.email && !whatsapp) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {CONTACT.email ? (
        <a
          href={`mailto:${CONTACT.email}`}
          className="text-brand-ink font-medium underline-offset-4 hover:underline"
        >
          {CONTACT.email}
        </a>
      ) : null}
      {whatsapp ? (
        <a
          href={`https://wa.me/${whatsapp}`}
          target="_blank"
          rel="noreferrer"
          className="text-brand-ink font-medium underline-offset-4 hover:underline"
        >
          WhatsApp {CONTACT.whatsapp}
        </a>
      ) : null}
    </div>
  );
}
