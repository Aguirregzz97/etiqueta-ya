import Image from "next/image";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { LabelKindInfo } from "@/lib/label-kinds";
import { SECONDARY_BUTTON } from "@/components/site/secondary-button";
import type { StandInPhoto } from "@/lib/stand-in-photos";
import { cn } from "@/lib/utils";

/** One door on the home hero: what it's for, how it's made, and the way in. */
export function KindCard({
  info,
  art,
  photo,
  primary = false,
}: {
  info: LabelKindInfo;
  art: React.ReactNode;
  /** The kind on a real product, across the card's top (art then hides). */
  photo?: StandInPhoto;
  primary?: boolean;
}) {
  return (
    <article className="bg-card flex flex-col gap-4 rounded-2xl border p-5 shadow-xs sm:p-6">
      {photo ? (
        <div className="bg-muted -mx-5 -mt-5 aspect-[16/9] overflow-hidden rounded-t-2xl sm:-mx-6 sm:-mt-6 lg:aspect-[21/9]">
          <Image
            src={photo.src}
            alt={photo.alt}
            width={photo.width}
            height={photo.height}
            sizes="(min-width: 1280px) 600px, (min-width: 768px) 50vw, 100vw"
            priority
            className="size-full object-cover"
          />
        </div>
      ) : null}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <span className="bg-brand/10 text-brand-ink inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold">
            {info.tag}
          </span>
          <h2 className="text-2xl font-semibold tracking-tight">{info.name}</h2>
          <p className="text-muted-foreground text-pretty">{info.summary}</p>
        </div>
        {photo ? null : (
          <div className="hidden w-24 shrink-0 sm:block">{art}</div>
        )}
      </div>
      <ul
        className="flex flex-wrap gap-1.5"
        aria-label={`${info.name}: ideal para`}
      >
        {info.uses.map(({ label, icon: Icon }) => (
          <li
            key={label}
            className="bg-muted/50 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm"
          >
            <Icon className="text-brand-ink size-3.5" aria-hidden />
            {label}
          </li>
        ))}
      </ul>
      <p className="bg-muted/60 rounded-xl px-3 py-2 text-sm text-pretty">
        {info.how}
      </p>
      <Link
        href={info.href}
        className={cn(
          buttonVariants({
            size: "lg",
            variant: primary ? "default" : "outline",
          }),
          !primary && SECONDARY_BUTTON,
          "mt-auto h-11 self-start px-5 text-base",
        )}
      >
        {info.cta}
      </Link>
    </article>
  );
}
