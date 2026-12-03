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

const PREFIX = "designs/";

/** A pathname the upload route accepts: directly under designs/, known format. */
export function isDesignPathname(pathname: string): boolean {
  if (!pathname.startsWith(PREFIX)) return false;
  const name = pathname.slice(PREFIX.length);
  if (name.includes("/") || name.includes("..")) return false;
  return checkFile(name, 0).ok;
}
