# Laser Print File Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff download a letter-size PDF for each laser-label line, laid out on its format.

**Architecture:** Move the design-embedding helpers of `planilla-pdf.ts` into `src/lib/print/design-art.ts` (adding a contain fit); a new `laser-sheet-pdf.ts` places the design in every label rect; checkout freezes the laser layout in `order_line.print_spec`; a staff route and the admin `PrintFiles` box serve it.

Spec: `docs/superpowers/specs/2026-12-07-laser-print-file-design.md`

## Global Constraints

- **Do not commit** (shipping-changes). No migration (reuse `print_spec`).
- Before done: `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`, `pnpm test:e2e`.

- [ ] Task 1: `design-art.ts` (designArt, displayedSize, drawFitted(page, art, box, fit), drawPlaceholder) extracted from `planilla-pdf.ts`; planilla tests still pass.
- [ ] Task 2: laser print spec (`laserPrintSpecOf`, `laserForLine`) + freeze in `buildOrderLines` + tests.
- [ ] Task 3: `buildLaserSheetPdf({ format, fit, design })` + tests (page, one XObject, PrintScaling, contain/cover).
- [ ] Task 4: `getLaserPrintSource`, route `hoja.pdf`, `PrintFiles` laser box, e2e (staff download, customer 404), CLAUDE.md.
