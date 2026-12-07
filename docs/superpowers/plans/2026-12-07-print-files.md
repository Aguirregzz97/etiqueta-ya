# Print Files Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff download a planilla PDF and a Shark-compatible PLT cut file for every digital-label line of an order.

**Architecture:** Pure modules in `src/lib/print/` (frame + marks, shape outlines, layout of a line on the page, PLT writer) feed a pdf-lib PDF builder; two staff-only route handlers serve the files; the admin order page links them; a `bleedMm` digital setting.

**Tech Stack:** pdf-lib 1.17.1 (new, MIT), Next.js route handlers, Vercel Blob, vitest, Playwright.

Spec: `docs/superpowers/specs/2026-12-07-print-files-design.md`

## Global Constraints

- Units: page inches internally; PLT 40 units/mm; PDF points (72/in).
- Marks: Ø 5 mm, centers 10 mm from each edge; mark distance 16472 × 10376 units.
- PLT header text exactly `CR;NAME<name>;SIZE<n>Bytes;COR<n>;SC1;MN4;MK1;MR1;TB25;16472,10376,400,400;CT1;` + 1025 spaces; `SIZE` = length − 7; ends `PU16472,0;!PG;END;`.
- Bleed default 1 mm; 0 ≤ bleed ≤ gap/2.
- **Do not commit** (shipping-changes).
- Before done: `pnpm test`, `pnpm test:db`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`, `pnpm test:e2e`.

### Task 1: Frame, marks and outlines (pure)

- [ ] `src/lib/print/frame.ts`: `PAGE_IN` by orientation, `MARK = { diameterMm: 5, insetMm: 10 }`, `UNITS_PER_MM = 40`, `toCutter(pageXIn, pageYIn, orientation): [x, y]` (rounded), `markCentersIn(orientation)`, `arrowIn(orientation)` (from/to points).
- [ ] `src/lib/print/outline.ts`: `labelOutline(shape, w, h, grow = 0, maxStepIn = 0.25/25.4): [x, y][]` closed polyline in label-local inches (top-left origin; grow offsets outward); `placeOutline(points, placement, ox, oy, w)` applying the 90° clockwise turn for rotated placements.
- [ ] Tests: example-3 point `PD12,644` ↔ page (421.5 mm, 26.1 mm) landscape; portrait mapping consistent with the landscape one rotated; outlines closed, extents equal w×h (+2·grow), ellipse points on the ellipse.

### Task 2: PLT writer

- [ ] `src/lib/print/plt.ts`: `writePlt(name, outlines: [x, y][][]  /* cutter units */): string`.
- [ ] Tests: header fields, `COR`, `SIZE`, 1025 spaces, `IN;PA;`, each outline `PU p0;PD p0;…;PD p0;PU p0;`, ending; name sanitizing.

### Task 3: Layout of a line + bleed setting

- [ ] `src/lib/print/line-layout.ts`: `printLayout(config, digitalSettings)` → `{ orientation, pageIn, origin: {ox, oy}, placements, perSheet, sheets }` (sheets via the existing quote/label-count logic for `config.labels`); `marksClear(layout)` (printable area ≥ 12.5 mm from edges).
- [ ] Settings: `DigitalSettings.bleedMm` (default 1), validation `0 ≤ bleedMm ≤ labelGapMm / 2` ("El sangrado no puede pasar de la mitad de la separación."), field in `digital-tab.tsx` ("Sangrado", unit mm), `diff.ts` entry.
- [ ] Tests for both.

### Task 4: Planilla PDF

- [ ] `pnpm add pdf-lib@1.17.1`.
- [ ] `src/lib/print/planilla-pdf.ts` (server-only): `buildPlanillaPdf({ layout, config, bleedIn, design: { format, bytes } | null }): Promise<Uint8Array>` — page, marks, arrow, artwork per spec (embed once; per placement push state → CTM (translate, rotate for turned placements) → clip path → draw cover-fitted → pop), placeholder for unsupported/failed designs.
- [ ] Test: from a tiny generated PNG and a pdf-lib-made one-page PDF, the result reparses, page size matches orientation, and contains one image/form XObject.

### Task 5: Routes and admin box

- [ ] Server helper `getPrintSource(orderId, position)` (paid order, digital-label line, its design row).
- [ ] Routes `src/app/api/admin/pedidos/[id]/lineas/[posicion]/planilla.pdf/route.ts` and `corte.plt/route.ts` (staff via `getStaff`, else 404; `Cache-Control: private, no-store`; `Content-Disposition` attachment).
- [ ] Admin detail: `PrintFiles` box under each digital-label line: two links, "Imprime N planillas", warning when `!marksClear`.

### Task 6: Verify, E2E, docs

- [ ] Overlay check: generate files for a test line locally and draw the PLT over the PDF render; they must line up.
- [ ] E2E (`e2e/admin.spec.ts`): seeded paid order with a digital-label line → staff downloads `.plt` (starts `CR;NAME`, ends `!PG;END;`) and `.pdf` (`%PDF`); a customer gets 404.
- [ ] CLAUDE.md: a "Print files" paragraph; full check; leave uncommitted.
