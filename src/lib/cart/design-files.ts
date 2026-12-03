import { checkFile } from "@/lib/design-file/check-file";
import type { DesignFormat } from "@/lib/design-file/types";

/**
 * Content type sent with each upload. The browser's own `file.type` is
 * unreliable for .ai/.cdr (often empty), so the client always sends these and
 * the upload route allows exactly these.
 */
export const DESIGN_CONTENT_TYPES: Record<DesignFormat, string> = {
  pdf: "application/pdf",
  ai: "application/postscript",
  png: "image/png",
  jpg: "image/jpeg",
  svg: "image/svg+xml",
  cdr: "application/x-cdr",
};

/**
 * Whether a stored blob's content type is the expected one, ignoring case and
 * parameters such as `; charset=utf-8` that storage may add.
 */
export function mediaTypeMatches(actual: string, expected: string): boolean {
  return actual.split(";")[0].trim().toLowerCase() === expected.toLowerCase();
}

const PREFIX = "designs/";

/** A pathname the upload route accepts: directly under designs/, known format. */
export function isDesignPathname(pathname: string): boolean {
  if (!pathname.startsWith(PREFIX)) return false;
  const name = pathname.slice(PREFIX.length);
  if (name.includes("/") || name.includes("..")) return false;
  return checkFile(name, 0).ok;
}

const DESIGN_FILE_PATHNAME =
  /^designs\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.[a-z]+$/i;

/** The `designs/<uuid>.<ext>` form that belongs to a design_file row. */
export function isDesignFilePathname(pathname: string): boolean {
  return DESIGN_FILE_PATHNAME.test(pathname);
}
