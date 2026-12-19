import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PHOTOS,
  isPhoto,
  showPhotoPlaceholders,
  type PhotoSlot,
} from "./photos";

const slots: PhotoSlot[] = [
  PHOTOS.hero,
  PHOTOS.productos,
  PHOTOS.hoja,
  ...PHOTOS.planillas.map((p) => p.photo),
  ...PHOTOS.enProducto,
  ...Object.values(PHOTOS.tienda).filter((s): s is PhotoSlot => !!s),
];

describe("photos", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("points every photo at a file that exists, with alt text", () => {
    for (const slot of slots) {
      if (!isPhoto(slot)) continue;
      expect(existsSync(join("public", slot.src)), slot.src).toBe(true);
      expect(slot.alt.length).toBeGreaterThan(10);
    }
  });

  it("says what to photograph for every missing shot", () => {
    for (const slot of slots)
      if (!isPhoto(slot)) expect(slot.shot.length).toBeGreaterThan(10);
  });

  it("shows placeholders only in previews and local development", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(showPhotoPlaceholders()).toBe(false);
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(showPhotoPlaceholders()).toBe(true);
    vi.stubEnv("VERCEL_ENV", "development");
    expect(showPhotoPlaceholders()).toBe(true);
    // Not on Vercel: only `pnpm dev`; a production build stays clean.
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("NODE_ENV", "development");
    expect(showPhotoPlaceholders()).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(showPhotoPlaceholders()).toBe(false);
  });
});
