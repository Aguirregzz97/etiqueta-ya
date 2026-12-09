# Job Charge Waiver and Per-Product Tienda Settings — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Drop the cargo por trabajo when a custom label line's labels reach a configurable amount ($1,500 before IVA, digital and laser), tell customers about it, and move the Tienda's utilidad/comisión into a per-product "hojas" section.

**Architecture:** New settings fields with defaults and an upgrade of old stored Tienda data; both quote functions compute the waiver and report it; `PriceLines` callers in the designers add a hint line; catalog pricing and the Ajustes tabs read `tienda.hojasLaser`.

**Tech Stack:** Next.js 16, TypeScript 6, zod, Vitest, Playwright.

Spec: `docs/superpowers/specs/2026-12-08-job-charge-waiver-tienda-sections-design.md`.

## Global Constraints

- Threshold: MXN before IVA, default 1500, 0 = off; per custom label line; compares the labels amount without the charge (`round2(price × sheets × rate)`), `>=`.
- Laser: one threshold for B/N and color.
- Old stored versions (flat `tienda.utilidad`, `comision`, `laserSheetUsd`, `laserPackSheets`) must keep their values via the upgrade.
- Customer hint: "Sin cargo por trabajo desde $1,500" below the threshold (non-zero charge, threshold on); "Sin cargo por trabajo" when waived; nothing otherwise.
- **Git:** leave uncommitted (shipping workflow).
- Checks: `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`, `pnpm test:e2e`.

---

### Task 1: Settings — waiver fields, Tienda per product, upgrade, history labels

**Files:** `src/lib/settings/schema.ts` (+ `schema.test.ts`), `src/lib/settings/diff.ts` (+ `diff.test.ts`).

- [ ] **Tests** (`schema.test.ts`):
```ts
it("defaults the waiver to $1,500 and the sheets section to today's values", () => {
  expect(DEFAULT_SETTINGS.digital.waiveFixedFromMxn).toBe(1500);
  expect(DEFAULT_SETTINGS.laser.waiveFixedFromMxn).toBe(1500);
  expect(DEFAULT_SETTINGS.tienda.hojasLaser).toEqual({ utilidad: 0, comision: 0.08, sheetUsd: 0.39, packSheets: 100 });
});
it("rejects a negative waiver", () => {
  const bad = structuredClone(DEFAULT_SETTINGS);
  bad.digital.waiveFixedFromMxn = -1;
  expect(validateSettings(bad).ok).toBe(false);
});
it("reads an old flat Tienda into the sheets section", () => {
  const s = readStoredSettings({ tienda: { utilidad: 0.2, comision: 0.05, laserSheetUsd: 0.5, laserPackSheets: 50 } });
  expect(s?.tienda.hojasLaser).toEqual({ utilidad: 0.2, comision: 0.05, sheetUsd: 0.5, packSheets: 50 });
});
```
  Update existing tests that build `tienda: { utilidad, … }` objects to the new shape.
- [ ] **Implement**:
  - `DigitalSettings.waiveFixedFromMxn: number`, `LaserSettings.waiveFixedFromMxn: number`; defaults 1500; zod: reuse the `fixedMxn` validator (0–100,000, centavos).
  - `TiendaSettings = { hojasLaser: ProfitRates & { sheetUsd: number; packSheets: number } }`; default from today's values; zod `tienda: z.object({ hojasLaser: z.object({ utilidad: pct, comision: pct, sheetUsd, packSheets: count(10_000) }).superRefine(ratesRule) })`.
  - `readStoredSettings`: before `merge`, `raw = upgradeTienda(raw)`:
```ts
/** Versions saved before per-product Tienda sections: move the flat fields. */
function upgradeTienda(raw: Record<string, unknown>): Record<string, unknown> {
  const t = raw.tienda as Record<string, unknown> | undefined;
  if (!t || typeof t !== "object" || "hojasLaser" in t) return raw;
  const hojasLaser: Record<string, unknown> = {};
  if ("utilidad" in t) hojasLaser.utilidad = t.utilidad;
  if ("comision" in t) hojasLaser.comision = t.comision;
  if ("laserSheetUsd" in t) hojasLaser.sheetUsd = t.laserSheetUsd;
  if ("laserPackSheets" in t) hojasLaser.packSheets = t.laserPackSheets;
  return { ...raw, tienda: { hojasLaser } };
}
```
  - `diff.ts`: add "Digital · sin cargo desde", "Láser · sin cargo desde" (`money`), and replace the four Tienda rows with "Tienda · hojas · utilidad / comisión / costo por hoja / hojas por paquete" reading `s.tienda.hojasLaser.*`.
- [ ] `pnpm vitest run src/lib/settings` → PASS (fix compile errors elsewhere in Task 3). Leave uncommitted.

---

### Task 2: Quotes apply the waiver

**Files:** `src/lib/configurator/pricing.ts`, `src/lib/laser/pricing.ts`, their tests.

- [ ] **Tests**: for each quote, with `fixedMxn: 150`:
  - threshold 1500, labels amount below → `fixedMxn === 150`, `fixedWaived === false`, `waiveFromMxn === 1500`;
  - enough sheets that the labels amount ≥ 1500 → `fixedMxn === 0`, `fixedWaived === true`, `subtotal` equals the labels amount;
  - threshold 0 → never waived, `waiveFromMxn === null`.
  (Pick sheet counts with a fixed `mxnPerUsd` so amounts are known; assert `pricePartsOf(quote)` still sums to the total.)
- [ ] **Implement** (both files the same way):
```ts
const products = round2(<sale price per sheet> * sheets * rate);
const threshold = settings.waiveFixedFromMxn > 0 ? settings.waiveFixedFromMxn : null;
const fixedWaived = threshold !== null && fixedMxn > 0 && products >= threshold;
const fixed = fixedWaived ? 0 : fixedMxn;
const subtotal = round2(products + fixed);
```
  Return `fixedMxn: fixed`, `waiveFromMxn: threshold`, `fixedWaived` (add to `Quote` and `LaserQuote`).
- [ ] `pnpm vitest run src/lib` → PASS. Leave uncommitted.

---

### Task 3: Tienda readers

**Files:** `src/lib/catalog/products.ts`, `src/lib/cart/kinds/catalog.ts`, `src/lib/catalog/actions.ts`, `src/components/catalog/tienda-cost-breakdown.tsx`, tests (`products.test.ts`, `kinds.test.ts`).

- [ ] Replace `tienda.laserSheetUsd` → `tienda.hojasLaser.sheetUsd`, `tienda.laserPackSheets` → `tienda.hojasLaser.packSheets`, and the rates passed to `listPriceMxn` / `saleUsd` → `tienda.hojasLaser`.
- [ ] Variants with `priceUsd` (none today): no Tienda section → `null` ("Precio por confirmar"), with a comment.
- [ ] Update tests' settings objects; `npx tsc --noEmit && pnpm vitest run src/lib` → PASS. Leave uncommitted.

---

### Task 4: Ajustes tabs

**Files:** `src/components/admin/settings/digital-tab.tsx`, `laser-tab.tsx`, `tienda-tab.tsx`.

- [ ] Digital: `NumberField label="Sin cargo por trabajo desde" unit="MXN"` bound to `waiveFixedFromMxn` (error key `digital.waiveFixedFromMxn`), help "Si las etiquetas de un producto suman esto o más (antes de IVA), no se cobra el cargo por trabajo. 0 = siempre se cobra.", placed after "Cargo por trabajo".
- [ ] Laser: same field once, after the B/N and color charges (`laser.waiveFixedFromMxn`).
- [ ] Tienda: a section titled "Hojas de etiquetas para tu impresora" with Utilidad, Comisión, Costo por hoja (USD), Hojas por paquete bound to `tienda.hojasLaser.*` (error keys `tienda.hojasLaser.*`); keep the pack-size note.
- [ ] `npx tsc --noEmit` → clean. Leave uncommitted.

---

### Task 5: Customer hint

**Files:** `src/components/pricing/waiver-note.tsx` (new), `src/components/configurator/price-summary.tsx`, `src/components/laser/laser-designer.tsx`.

- [ ] `WaiverNote({ quote }: { quote: { fixedWaived: boolean; waiveFromMxn: number | null; fixedMxn: number } })`: waived → `<p>Sin cargo por trabajo</p>` (emerald, small, check icon); else if `waiveFromMxn !== null && fixedMxn > 0` → `<p>Sin cargo por trabajo desde {formatPrice(waiveFromMxn)}</p>` (muted, small); else `null`. `data-testid="waiver-note"`.
- [ ] Render it right after `PriceLines` in both designers.
- [ ] Leave uncommitted.

---

### Task 6: e2e, docs, full suite

- [ ] `e2e/laser.spec.ts`: after uploading, `waiver-note` reads "Sin cargo por trabajo desde $1,500.00"; pick "Otra cantidad" with enough labels to pass $1,500 → "Sin cargo por trabajo" and the breakdown has no "Cargo por trabajo".
- [ ] `e2e/settings.spec.ts`: the digital and laser tabs show "Sin cargo por trabajo desde"; the Tienda tab shows "Hojas de etiquetas para tu impresora".
- [ ] CLAUDE.md: waiver (fields, rule, hint) in the laser pricing paragraph and Admin settings; Tienda per-product (`tienda.hojasLaser`, upgrade of old versions) in Admin settings and "Blank laser sheets".
- [ ] Full suite green. Leave uncommitted.
