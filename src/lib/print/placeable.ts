// Which design formats the print file can place by itself. Pure.
import type { DesignFormat } from "@/lib/design-file/types";

/** PDF and AI (with PDF content) as vector pages, PNG and JPG as images. */
export function placeable(format: DesignFormat): boolean {
  return (
    format === "pdf" || format === "ai" || format === "png" || format === "jpg"
  );
}
