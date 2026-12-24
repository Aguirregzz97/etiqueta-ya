import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { LabelKindInfo } from "@/lib/label-kinds";
import { usoHref } from "@/lib/label-uses";
import { SECONDARY_BUTTON } from "@/components/site/secondary-button";
import type { PhotoSlot } from "@/lib/photos";
import { cn } from "@/lib/utils";
import { PhotoFrame } from "./photo-frame";

/** The picture across the card's top, flush with its edges. */
const photoBox =
  "-mx-5 -mt-5 aspect-[16/9] rounded-t-2xl sm:-mx-6 sm:-mt-6 lg:aspect-[21/9]";

/** One door on the home hero: what it's for, how it's made, and the way in. */
export function KindCard({
  info,
  art,
  photo,
  primary = false,
}: {
  info: LabelKindInfo;
  art: React.ReactNode;
  /**
   * A photo slot across the card's top (the side drawing then hides; with
   * no photo yet the drawing fills that slot instead).
   */
  photo?: PhotoSlot;
  primary?: boolean;
}) {
  return (
    <article className="bg-card flex flex-col gap-4 rounded-2xl border p-5 shadow-xs sm:p-6">
      {photo ? (
        <PhotoFrame
          slot={photo}
          sizes="(min-width: 1280px) 600px, (min-width: 768px) 50vw, 100vw"
          className={photoBox}
        >
          {/* No photo yet: the card's drawing, in the same box. */}
          <div
            className={cn(
              photoBox,
              "bg-muted/50 flex items-center justify-center p-6",
            )}
          >
            <div className="w-40">{art}</div>
          </div>
        </PhotoFrame>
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
        {info.uses.map(({ label, icon: Icon, page }) => (
          <li key={label}>
            <Link
              href={usoHref(page)}
              className="bg-muted/50 hover:border-brand-ink/40 hover:text-brand-ink inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm transition-colors"
            >
              <Icon className="text-brand-ink size-3.5" aria-hidden />
              {label}
            </Link>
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
