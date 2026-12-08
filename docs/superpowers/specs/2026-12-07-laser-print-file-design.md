# Laser label print file

Date: 2026-12-07
Status: approved design, not yet implemented

## Goal

For each laser-label line of a paid order, staff download one letter-size PDF
to print on the pre-cut sheets: the customer's design in every label of the
chosen format, placed as the preview showed it. No marks or cut file.

## Design

- Admin order page: under each laser line, "Hoja (PDF)" and "Imprime N hojas ·
  Blanco y negro / Color" plus "Imprime al 100 % (tamaño real), sin ajustar a
  la página". Route (staff only, 404 otherwise):
  `/api/admin/pedidos/[id]/lineas/[posicion]/hoja.pdf`, file
  `EY-<n>-<pos+1> <title> BN|Color.pdf`.
- PDF: one 8½ × 11″ page; for every label rect of the format (with the line's
  layout), the design clipped to the label (rounded corners included) and
  fitted like the preview: `fit` contain (whole) or cover (fills), centered.
  Same design handling as the digital planilla (PDF/AI vector with crop box
  and /Rotate, PNG/JPG with EXIF turn; others get "Colocar diseño
  manualmente"; unreadable design → 503). The PDF asks viewers not to scale
  when printing (ViewerPreferences /PrintScaling /None).
- Frozen layout: checkout stores on the laser line's `order_line.print_spec`
  `{ layout: { marginTopIn, marginLeftIn, gapXIn, gapYIn }, minSheets }` from
  the settings it was priced with. Print files use it; older lines use
  today's settings and the box says so. Sheets = the laser quote's sheets.
- B/N: no color conversion; the box and the file name say "Blanco y negro" /
  "BN" so staff set the printer.
- Out of scope: printer safe margin, X/Y offset (after test prints).

## Testing

Unit: PDF page size, one embedded design for N labels, PrintScaling None,
contain vs cover placement; laser print spec freeze and fallback. E2E: staff
download, customer 404.
