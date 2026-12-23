// "Mis diseños" (/cuenta/disenos): the designs of an account's custom-label
// orders, newest first, one per design file, each with the order line it
// was last ordered on (for "Pedir de nuevo"). The grouping happens in SQL
// (`listDesignsForUser`); this shapes the result. Pure.

export interface DesignLineRow {
  orderId: string;
  orderNumber: number;
  /** Paid (or placed) at: the newest comes first. */
  placedAt: Date;
  kind: string;
  config: unknown;
  position: number;
}

export interface MyDesign {
  designFileId: string;
  fileName: string;
  /** The newest order line that used it. */
  latest: DesignLineRow;
  /** Orders it was on. */
  orders: number;
}

/** The line's design file, for lines saved with one (not older inline ones). */
export function designOf(
  config: unknown,
): { id: string; fileName: string } | null {
  const design = (config as { design?: unknown } | null)?.design;
  if (!design || typeof design !== "object") return null;
  const { designFileId, fileName } = design as Record<string, unknown>;
  return typeof designFileId === "string" && designFileId
    ? {
        id: designFileId,
        fileName: typeof fileName === "string" ? fileName : "Diseño",
      }
    : null;
}

/**
 * The designs from each design file's newest line (one row per file) and
 * how many orders used each, newest first. Rows that aren't custom labels
 * or have no design file are skipped.
 */
export function myDesignsFrom(
  newest: DesignLineRow[],
  orderCounts: Map<string, number>,
): MyDesign[] {
  return newest
    .flatMap((row) => {
      if (row.kind !== "digital-label" && row.kind !== "laser-label") return [];
      const design = designOf(row.config);
      if (!design) return [];
      return [
        {
          designFileId: design.id,
          fileName: design.fileName,
          latest: row,
          orders: orderCounts.get(design.id) ?? 1,
        },
      ];
    })
    .sort(
      (a, b) =>
        b.latest.placedAt.getTime() - a.latest.placedAt.getTime() ||
        b.latest.position - a.latest.position,
    );
}
