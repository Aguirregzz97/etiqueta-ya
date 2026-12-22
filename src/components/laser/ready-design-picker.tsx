"use client";

import { ChevronDownIcon, SparklesIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";
import type { LaserFormatId } from "@/lib/laser/formats";
import { readyDesignDataUrl } from "@/lib/laser/ready-design-svg";
import {
  READY_DESIGNS,
  drawReady,
  readyFormatFor,
  type ReadyDesign,
} from "@/lib/laser/ready-designs";
import { cn } from "@/lib/utils";

/**
 * "¿No tienes diseño? Usa uno listo": the ready-made designs, each drawn
 * in the current format when it suits (else in its own first format, which
 * picking it switches to, and faded with "En otro tamaño"). The order never
 * changes.
 */
export function ReadyDesignPicker({
  formatId,
  selectedId,
  grayscale = false,
  disabled,
  error = null,
  onPick,
}: {
  formatId: LaserFormatId;
  /** The ready design on screen, if any. */
  selectedId: string | null;
  /** "Blanco y negro": thumbnails in grays, as they'd print. */
  grayscale?: boolean;
  /** The last pick failed ("No pudimos cargar este diseño…"). */
  error?: string | null;
  disabled?: boolean;
  onPick: (design: ReadyDesign) => void;
}) {
  // Always in the same order, so nothing jumps when the format changes;
  // those made for other sizes are marked (and faded) instead.
  const cards = useMemo(
    () =>
      READY_DESIGNS.map((design) => {
        const drawing = drawReady(design, readyFormatFor(design, formatId));
        return {
          design,
          suits: design.formats.includes(formatId),
          src: readyDesignDataUrl(drawing),
          ratio: drawing.widthIn / drawing.heightIn,
        };
      }),
    [formatId],
  );

  // Closed by default (one line under the upload); open with a ready-made
  // design on screen, so another is one click away.
  const [open, setOpen] = useState(selectedId !== null);
  const listId = useId();
  const selectedName = READY_DESIGNS.find((d) => d.id === selectedId)?.name;

  return (
    <section className="space-y-2" data-testid="ready-designs">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className="hover:bg-muted/50 focus-visible:ring-ring/50 -mx-2 flex w-[calc(100%+1rem)] items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-sm font-medium outline-none focus-visible:ring-3"
        data-testid="ready-designs-toggle"
      >
        <SparklesIcon className="text-brand size-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          ¿No tienes diseño? Usa uno listo
          {!open && selectedName ? (
            <span className="text-muted-foreground font-normal">
              {" "}
              · Usando «{selectedName}»
            </span>
          ) : null}
        </span>
        <ChevronDownIcon
          className={cn(
            "text-muted-foreground size-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>
      {open ? (
        <div id={listId} className="space-y-2">
          <p className="text-muted-foreground text-xs text-pretty">
            Con líneas para escribir a mano. Se imprimen igual que un diseño
            tuyo.
          </p>
          <ReadyDesignList
            cards={cards}
            selectedId={selectedId}
            grayscale={grayscale}
            disabled={disabled}
            onPick={onPick}
          />
          {error ? (
            <p role="alert" className="text-destructive text-xs">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function ReadyDesignList({
  cards,
  selectedId,
  grayscale,
  disabled,
  onPick,
}: {
  cards: {
    design: ReadyDesign;
    suits: boolean;
    src: string;
    ratio: number;
  }[];
  selectedId: string | null;
  grayscale: boolean;
  disabled?: boolean;
  onPick: (design: ReadyDesign) => void;
}) {
  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cards.map(({ design, suits, src, ratio }) => {
          const selected = design.id === selectedId;
          return (
            <li key={design.id}>
              <button
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() => onPick(design)}
                className={cn(
                  "hover:border-brand focus-visible:ring-ring/50 bg-muted/30 flex h-full w-full flex-col items-center gap-1.5 rounded-lg border p-2 text-center transition-colors outline-none focus-visible:ring-3 disabled:opacity-60",
                  selected && "border-brand bg-brand/5 ring-brand/30 ring-2",
                )}
              >
                <span
                  className={cn(
                    "flex h-14 w-full items-center justify-center",
                    !suits && "opacity-55",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG data URL */}
                  <img
                    src={src}
                    alt=""
                    className={cn(
                      "max-h-full max-w-full rounded-sm border bg-white shadow-xs",
                      grayscale && "grayscale",
                    )}
                    style={{ aspectRatio: ratio }}
                  />
                </span>
                <span className="text-xs leading-tight font-medium">
                  {design.name}
                </span>
                {suits ? null : (
                  <span className="text-muted-foreground text-[11px] leading-tight">
                    En otro tamaño
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
