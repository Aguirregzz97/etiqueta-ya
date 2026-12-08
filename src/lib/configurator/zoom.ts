// Zoom and pan of the planilla preview, as numbers. Pure.
/** 100 % to 400 % in 50 % steps. */
export const ZOOM_LEVELS = [1, 1.5, 2, 2.5, 3, 3.5, 4] as const;
export type Zoom = (typeof ZOOM_LEVELS)[number];

/** The zoom and the content's offset in the view, in CSS pixels. */
export interface View {
  zoom: Zoom;
  x: number;
  y: number;
}

export const START_VIEW: View = { zoom: 1, x: 0, y: 0 };

export function stepZoom(zoom: Zoom, dir: 1 | -1): Zoom {
  const i = ZOOM_LEVELS.indexOf(zoom) + dir;
  return ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, Math.max(0, i))];
}

/**
 * Keeps the zoomed content (w × h at zoom 1, the view's size) covering the
 * w × h view: no empty space past its edges.
 */
export function clampPan(view: View, w: number, h: number): View {
  // `|| 0` turns -0 into 0.
  const clamp = (v: number, min: number) => Math.min(0, Math.max(min, v)) || 0;
  return {
    zoom: view.zoom,
    x: clamp(view.x, w - w * view.zoom),
    y: clamp(view.y, h - h * view.zoom),
  };
}

/** Zooms to `zoom` keeping the view's point (px, py) under the pointer. */
export function zoomAt(
  view: View,
  zoom: Zoom,
  px: number,
  py: number,
  w: number,
  h: number,
): View {
  const cx = (px - view.x) / view.zoom;
  const cy = (py - view.y) / view.zoom;
  return clampPan({ zoom, x: px - cx * zoom, y: py - cy * zoom }, w, h);
}
