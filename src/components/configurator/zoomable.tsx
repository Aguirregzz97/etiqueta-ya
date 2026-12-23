"use client";

import { MinusIcon, PlusIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  START_VIEW,
  clampPan,
  stepZoom,
  zoomAt,
  type View,
  type Zoom,
} from "@/lib/configurator/zoom";
import { useSize } from "@/lib/design-file/sharp-src";
import type { DesignAsset } from "@/lib/design-file/types";
import { cn } from "@/lib/utils";

/** Wheel/pinch pixels per 50 % zoom step (one mouse notch is ~100). */
const WHEEL_STEP = 60;

/**
 * Zoom (100 % to 400 % in 50 % steps) and pan around its content: buttons, Ctrl/⌘ + wheel
 * and pinch zoom at the pointer, drag pans while zoomed. `children` gets
 * the zoom so it can draw sharper copies. Back to 100 % when `resetKey`
 * changes.
 */
export function Zoomable({
  resetKey,
  children,
}: {
  resetKey: string;
  children: (zoom: Zoom) => ReactNode;
}) {
  const [ref, size] = useSize<HTMLDivElement>();
  const [view, setView] = useState<View>(START_VIEW);
  const [lastKey, setLastKey] = useState(resetKey);
  if (lastKey !== resetKey) {
    // A new design or layout: start over (adjusting state during render).
    setLastKey(resetKey);
    setView(START_VIEW);
  }
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<number | null>(null);
  // Read by handlers and the wheel listener, which outlive a render.
  const sizeRef = useRef(size);
  useEffect(() => {
    sizeRef.current = size;
  }, [size]);

  const local = (clientX: number, clientY: number) => {
    const rect = ref.current?.getBoundingClientRect();
    return rect
      ? { x: clientX - rect.left, y: clientY - rect.top }
      : { x: 0, y: 0 };
  };
  const step = (dir: 1 | -1, px?: number, py?: number) =>
    setView((v) => {
      const { width: w, height: h } = sizeRef.current;
      const next = stepZoom(v.zoom, dir);
      return next === v.zoom
        ? v
        : zoomAt(v, next, px ?? w / 2, py ?? h / 2, w, h);
    });

  // Ctrl/⌘ + wheel zooms (a plain wheel keeps scrolling the page). Passive
  // listeners can't preventDefault, so it's registered by hand.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // A trackpad pinch (and a fine wheel) sends many tiny events: add them
    // up and step 50 % only past WHEEL_STEP, one step per threshold.
    let pending = 0;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      // Lines and pages (Firefox, some mice) count as one notch each.
      const delta =
        e.deltaMode === WheelEvent.DOM_DELTA_PIXEL
          ? e.deltaY
          : Math.sign(e.deltaY) * WHEEL_STEP;
      if (delta === 0) return;
      // A change of direction starts over.
      if (Math.sign(delta) !== Math.sign(pending)) pending = 0;
      pending += delta;
      if (Math.abs(pending) < WHEEL_STEP) return;
      const dir = pending < 0 ? 1 : -1;
      pending = 0;
      const rect = el.getBoundingClientRect();
      step(dir, e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [ref]);

  // Clamped for the panel's current size: a bigger panel (rotation, resize)
  // never shows space past the sheet.
  const shown = clampPan(view, size.width, size.height);
  const zoomed = shown.zoom > 1;
  return (
    <div className="absolute inset-0">
      <div
        ref={ref}
        className={cn(
          "absolute inset-0 overflow-hidden",
          // At 100 % a one-finger swipe scrolls the page (pinch still
          // reaches us); zoomed, every touch pans.
          zoomed ? "touch-none" : "touch-pan-y",
          zoomed && "cursor-grab active:cursor-grabbing",
        )}
        onPointerDown={(e) => {
          pointers.current.set(e.pointerId, local(e.clientX, e.clientY));
          // Captured, its pointerup always comes back here (no stale point
          // to be mistaken for a second finger later).
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const prev = pointers.current.get(e.pointerId);
          if (!prev) return;
          const now = local(e.clientX, e.clientY);
          pointers.current.set(e.pointerId, now);
          const { width: w, height: h } = sizeRef.current;
          if (pointers.current.size === 2) {
            // Pinch: step the zoom when the fingers spread or close enough.
            const [a, b] = [...pointers.current.values()];
            const dist = Math.hypot(a.x - b.x, a.y - b.y);
            pinch.current ??= dist;
            const ratio = dist / pinch.current;
            if (ratio > 1.25 || ratio < 0.8) {
              step(ratio > 1 ? 1 : -1, (a.x + b.x) / 2, (a.y + b.y) / 2);
              pinch.current = dist;
            }
            return;
          }
          if (!zoomed) return;
          setView((v) => {
            // From what's shown (already fitted to the current size).
            const from = clampPan(v, w, h);
            return clampPan(
              {
                ...from,
                x: from.x + now.x - prev.x,
                y: from.y + now.y - prev.y,
              },
              w,
              h,
            );
          });
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          if (pointers.current.size < 2) pinch.current = null;
        }}
        onLostPointerCapture={(e) => {
          pointers.current.delete(e.pointerId);
          if (pointers.current.size < 2) pinch.current = null;
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          if (pointers.current.size < 2) pinch.current = null;
        }}
      >
        <div
          data-testid="zoom-layer"
          className="h-full w-full"
          style={{
            transform: `translate(${shown.x}px, ${shown.y}px) scale(${shown.zoom})`,
            transformOrigin: "0 0",
          }}
        >
          {children(shown.zoom)}
        </div>
      </div>
      <div
        role="group"
        aria-label="Zoom"
        className="bg-background/80 absolute right-3 bottom-3 flex items-center gap-0.5 rounded-full border p-0.5 shadow-sm backdrop-blur"
      >
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="rounded-full"
          aria-label="Alejar"
          disabled={view.zoom === 1}
          onClick={() => step(-1)}
        >
          <MinusIcon />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="min-w-14 rounded-full px-2 tabular-nums"
          // The visible level is part of the name (voice control says what
          // it sees): "150 %, restablecer zoom".
          aria-label={`${Math.round(view.zoom * 100)} %, restablecer zoom`}
          onClick={() => setView(START_VIEW)}
        >
          {Math.round(view.zoom * 100)} %
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          className="rounded-full"
          aria-label="Acercar"
          disabled={view.zoom === 4}
          onClick={() => step(1)}
        >
          <PlusIcon />
        </Button>
      </div>
    </div>
  );
}

/**
 * Identifies a design for `resetKey`: any new upload (image or not, e.g. a
 * CDR placeholder) changes it.
 */
export function designKey(asset: DesignAsset | null): string {
  if (!asset) return "none";
  return asset.kind === "image"
    ? asset.src
    : `${asset.kind}:${asset.fileName}:${asset.format}`;
}
