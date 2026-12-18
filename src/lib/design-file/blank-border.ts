// Finds a blank frame (white or transparent) around a design, such as the
// empty bleed area a CorelDRAW or Illustrator export leaves outside the
// label. We print designs as uploaded, so that frame prints as a white
// border; the digital configurator warns about it. The measuring is pure;
// `measureBlankBorder` reads the pixels in the browser.

/** Blank strip on each side, as a fraction of the image's width/height. */
export interface BlankBorder {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * A channel this light (0–255) counts as white paper: close to pure white,
 * so a pale gray or cream background bled to the edge isn't a "border",
 * yet above JPEG's noise around white.
 */
const WHITE_MIN = 250;
/** Alpha below this counts as transparent (prints as bare label). */
const ALPHA_MAX = 16;
/** Share of a row or column that may be non-blank (JPEG noise, specks). */
const NOISE_SHARE = 0.002;
/** Side of the copy we read the pixels from. */
const SAMPLE_PX = 800;

function isBlank(data: Uint8ClampedArray | Uint8Array, i: number): boolean {
  if (data[i + 3] < ALPHA_MAX) return true;
  return (
    data[i] >= WHITE_MIN && data[i + 1] >= WHITE_MIN && data[i + 2] >= WHITE_MIN
  );
}

/**
 * The blank strip on each side of RGBA pixels; null when the whole image is
 * blank (nothing to warn about).
 */
export function findBlankBorder(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): BlankBorder | null {
  const rowBlank = (y: number) => {
    const allowed = Math.floor(width * NOISE_SHARE);
    let marks = 0;
    for (let x = 0; x < width; x++) {
      if (!isBlank(data, (y * width + x) * 4) && ++marks > allowed) {
        return false;
      }
    }
    return true;
  };
  const colBlank = (x: number) => {
    const allowed = Math.floor(height * NOISE_SHARE);
    let marks = 0;
    for (let y = 0; y < height; y++) {
      if (!isBlank(data, (y * width + x) * 4) && ++marks > allowed) {
        return false;
      }
    }
    return true;
  };

  let top = 0;
  while (top < height && rowBlank(top)) top++;
  if (top === height) return null;
  // Every scan stays inside the image: rows and columns allow different
  // amounts of noise, so a row with ink can sit in columns that all read
  // blank (a 1 px rule). No column with ink: no frame to speak of.
  let bottom = 0;
  while (bottom < height - top && rowBlank(height - 1 - bottom)) bottom++;
  let left = 0;
  while (left < width && colBlank(left)) left++;
  if (left === width) return null;
  let right = 0;
  while (right < width - left && colBlank(width - 1 - right)) right++;

  return {
    top: top / height,
    right: right / width,
    bottom: bottom / height,
    left: left / width,
  };
}

const MM_PER_IN = 25.4;

/**
 * Millimetres of each blank strip that end up on the printed label: the
 * digital configurator cover-fits the design to the label (centered), so on
 * the overflowing axis part of the strip is trimmed away.
 */
export function printedBorderMm(
  border: BlankBorder,
  image: { widthPx: number; heightPx: number },
  widthIn: number,
  heightIn: number,
): BlankBorder {
  const ratio = image.widthPx / image.heightPx;
  const drawnW = Math.max(widthIn, heightIn * ratio);
  const drawnH = drawnW / ratio;
  const trimX = (drawnW - widthIn) / 2;
  const trimY = (drawnH - heightIn) / 2;
  const mm = (fraction: number, drawn: number, trim: number) =>
    Math.max(0, fraction * drawn - trim) * MM_PER_IN;
  return {
    top: mm(border.top, drawnH, trimY),
    right: mm(border.right, drawnW, trimX),
    bottom: mm(border.bottom, drawnH, trimY),
    left: mm(border.left, drawnW, trimX),
  };
}

/** Narrower than this and a side reads as the cut, not as a border. */
export const MIN_BORDER_MM = 0.5;

/**
 * The printed white frame worth warning about: blank on all four sides of
 * the label, at least MIN_BORDER_MM each. Returns its narrowest and widest
 * side in mm, or null.
 */
export function whiteFrameMm(
  printed: BlankBorder,
): { min: number; max: number } | null {
  const sides = [printed.top, printed.right, printed.bottom, printed.left];
  const min = Math.min(...sides);
  if (min < MIN_BORDER_MM) return null;
  return { min, max: Math.max(...sides) };
}

/** "de 3 mm" or "de 2 a 6 mm", whole millimetres, at least 1. */
export function frameWidthText({ min, max }: { min: number; max: number }) {
  const lo = Math.max(1, Math.round(min));
  const hi = Math.max(1, Math.round(max));
  return lo === hi ? `de ${lo} mm` : `de ${lo} a ${hi} mm`;
}

const measured = new Map<string, Promise<BlankBorder | null>>();

/**
 * Reads the design's pixels (browser only); cached per image URL. A failed
 * read answers null but isn't kept, so the next look tries again.
 */
export function measureBlankBorder(src: string): Promise<BlankBorder | null> {
  let found = measured.get(src);
  if (!found) {
    found = readBorder(src).catch(() => {
      measured.delete(src);
      return null;
    });
    measured.set(src, found);
  }
  return found;
}

/** Forgets the measurement of `src` (when its preview is replaced). */
export function releaseBlankBorder(src: string): void {
  measured.delete(src);
}

async function readBorder(src: string): Promise<BlankBorder | null> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("image failed to load"));
    el.src = src;
  });
  const naturalW = img.naturalWidth || 1000;
  const naturalH = img.naturalHeight || 1000;
  const scale = Math.min(1, SAMPLE_PX / Math.max(naturalW, naturalH));
  const width = Math.max(1, Math.round(naturalW * scale));
  const height = Math.max(1, Math.round(naturalH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no 2d context");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);
  return findBlankBorder(
    ctx.getImageData(0, 0, width, height).data,
    width,
    height,
  );
}
