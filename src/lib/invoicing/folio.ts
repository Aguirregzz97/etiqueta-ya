// An invoice's folio as staff see it ("A-12"). Pure.

/** "A-12" from Facturapi's series and folio number; null without a number. */
export const folioOf = (f: {
  series?: string | null;
  folio_number?: number | null;
}) =>
  f.folio_number
    ? `${f.series ?? ""}${f.series ? "-" : ""}${f.folio_number}`
    : null;
