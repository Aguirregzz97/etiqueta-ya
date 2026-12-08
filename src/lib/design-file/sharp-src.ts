"use client";

// Sharp previews of a design drawn many times at small sizes (the laser
// sheets and the digital planilla): measure how big each copy is on screen
// and draw a copy shrunk to that size (downscale.ts) instead of letting the
// browser shrink the full image with its cheap, pixel-skipping filter.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { downscaledUrl, previewLevel } from "./downscale";

/**
 * `src`, or a copy shrunk for drawing at `neededPx` (the image's longest side
 * on screen, in device pixels): the original until the copy is ready.
 */
export function useSharpSrc(
  src: string | null,
  neededPx: number,
): string | null {
  const level = src ? previewLevel(neededPx) : null;
  const [made, setMade] = useState<{ key: string; url: string | null }>();
  const key = `${src}@${level}`;
  useEffect(() => {
    if (!src || level === null) return;
    let live = true;
    void downscaledUrl(src, level).then((url) => {
      if (live) setMade({ key, url });
    });
    return () => {
      live = false;
    };
  }, [src, level, key]);
  return made?.key === key && made.url ? made.url : src;
}

function subscribeDpr(onChange: () => void) {
  // Zoom or another screen changes the ratio; re-subscribe at each value.
  let query: MediaQueryList | null = null;
  const listen = () => {
    query?.removeEventListener("change", listen);
    query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener("change", listen);
    onChange();
  };
  query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  query.addEventListener("change", listen);
  return () => query?.removeEventListener("change", listen);
}

/** Device pixels per CSS pixel, kept current across zoom and screens. */
export function useDevicePixelRatio(): number {
  return useSyncExternalStore(
    subscribeDpr,
    () => window.devicePixelRatio || 1,
    () => 1,
  );
}

/** The element's width in CSS pixels (0 until measured). */
export function useWidth<T extends Element>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * The element's size in CSS pixels (0 × 0 until measured). For an SVG that
 * letterboxes its viewBox, the drawn scale is the smaller of width/viewW and
 * height/viewH.
 */
export function useSize<T extends Element>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

/**
 * The longest side, in device pixels, that an image is drawn at inside a
 * w × h label at `pxPerIn` (0 when unknown).
 */
export function neededImagePx(
  image: { widthPx: number; heightPx: number } | null,
  w: number,
  h: number,
  pxPerIn: number,
  fit: "cover" | "contain",
): number {
  if (!image || image.widthPx <= 0 || image.heightPx <= 0) return 0;
  const sx = (w * pxPerIn) / image.widthPx;
  const sy = (h * pxPerIn) / image.heightPx;
  const scale = fit === "cover" ? Math.max(sx, sy) : Math.min(sx, sy);
  return Math.max(image.widthPx, image.heightPx) * scale;
}
