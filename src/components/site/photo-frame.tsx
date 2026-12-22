// Server only: placeholders depend on VERCEL_ENV, which the browser can't
// read (a client import would show them in production).
import "server-only";
import { CameraIcon } from "lucide-react";
import Image from "next/image";
import { isPhoto, showPhotoPlaceholders, type PhotoSlot } from "@/lib/photos";
import { cn } from "@/lib/utils";

/**
 * A small "Foto pendiente" mark for a spot that shows a drawing until its
 * photo exists (the Tienda's products); nothing in production or once the
 * slot has its photo. Place it in a `relative` box.
 */
export function PhotoPendingBadge({ slot }: { slot: PhotoSlot | undefined }) {
  if (!slot || isPhoto(slot) || !showPhotoPlaceholders()) return null;
  return (
    <span
      data-testid="photo-pending"
      title={`Foto pendiente: ${slot.shot}`}
      className="bg-background/90 text-muted-foreground absolute top-2 left-2 z-10 inline-flex items-center gap-1 rounded-full border border-dashed px-2 py-0.5 text-[11px] font-semibold"
    >
      <CameraIcon className="size-3" aria-hidden />
      Foto pendiente
    </span>
  );
}

/**
 * One photo slot, filling its box (give it the size and corners). A missing
 * shot shows a labeled placeholder in previews and local development, else
 * `children` (the slot's own drawing, sized by the caller), else nothing.
 */
export function PhotoFrame({
  slot,
  sizes,
  priority = false,
  decorative = false,
  className,
  children,
}: {
  slot: PhotoSlot;
  sizes: string;
  priority?: boolean;
  /** Inside a link or button: the placeholder stays out of its name. */
  decorative?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  if (!isPhoto(slot)) {
    if (!showPhotoPlaceholders()) return <>{children}</>;
    return (
      <div
        data-testid="photo-placeholder"
        aria-hidden={decorative || undefined}
        className={cn(
          "bg-muted/60 text-muted-foreground flex flex-col items-center justify-center gap-2 border-2 border-dashed p-4 text-center",
          className,
        )}
      >
        <CameraIcon className="size-5" aria-hidden />
        <p className="text-xs font-semibold tracking-wide uppercase">
          Foto pendiente
        </p>
        <p className="max-w-64 text-sm text-pretty">{slot.shot}</p>
      </div>
    );
  }
  return (
    <div className={cn("bg-muted overflow-hidden", className)}>
      <Image
        src={slot.src}
        alt={slot.alt}
        width={slot.width}
        height={slot.height}
        sizes={sizes}
        priority={priority}
        className="size-full object-cover"
        style={slot.focus ? { objectPosition: slot.focus } : undefined}
      />
    </div>
  );
}
