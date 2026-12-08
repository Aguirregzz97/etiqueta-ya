# Planilla Zoom, Emails Round Two, Search and Sharing — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zoom and pan on the digital planilla preview; PNG email thumbnails and a refund email; titles, descriptions, generated share images, sitemap and robots.

**Architecture:** Zoom is a pure clamp/step module plus a hook and a wrapper around `SheetPreview` (which multiplies its sharp-copy size by the zoom). The thumbnail route converts with `sharp`. Refunds join the customer emails through `sendsEmail` and a `refunded` copy. SEO uses Next's metadata API (`metadataBase`, title template, `opengraph-image.tsx` with `next/og`, `robots.ts`, `sitemap.ts`).

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 6, sharp, next/og, Vitest, Playwright.

Spec: `docs/superpowers/specs/2026-12-08-zoom-emails-seo-design.md`.

## Global Constraints

- Customer copy Spanish (Mexico); code English.
- Zoom levels exactly 1, 2, 4; pan clamped so the sheet covers the view; reset on view switch, new design, size/shape change.
- Thumbnails: PNG, fit inside 128 × 128, never enlarged; token check unchanged; unreadable → 404.
- Refund email copy: subject "Reembolsamos tu pedido EY-…", message "Te devolvimos ‹total›. Puede tardar de 5 a 10 días hábiles en verse en tu tarjeta."
- Search engines allowed only when `VERCEL_ENV === "production"`.
- `src/components/ui/` is vendored. No other new dependencies besides `sharp` (direct).
- **Git:** leave uncommitted; the shipping workflow commits after review and approval.
- Checks: `pnpm test`, `pnpm lint`, `pnpm format:check`, `npx tsc --noEmit`, `pnpm build`, `pnpm test:e2e`.

---

### Task 1: Zoom math

**Files:** Create `src/lib/configurator/zoom.ts`, `src/lib/configurator/zoom.test.ts`.

**Interfaces — produces:**
```ts
export const ZOOM_LEVELS = [1, 2, 4] as const;
export type Zoom = (typeof ZOOM_LEVELS)[number];
export interface View { zoom: Zoom; x: number; y: number } // translate in CSS px
export function stepZoom(zoom: Zoom, dir: 1 | -1): Zoom;
/** Keeps the zoomed content (size w × h at zoom 1) covering a w × h view. */
export function clampPan(view: View, w: number, h: number): View;
/** Zoom to `zoom` keeping the point (px, py) of the view under the pointer. */
export function zoomAt(view: View, zoom: Zoom, px: number, py: number, w: number, h: number): View;
```

- [ ] **Step 1: Tests**

```ts
import { describe, expect, it } from "vitest";
import { clampPan, stepZoom, zoomAt } from "./zoom";

describe("zoom", () => {
  it("steps through 1, 2, 4 and stops at the ends", () => {
    expect(stepZoom(1, 1)).toBe(2);
    expect(stepZoom(2, 1)).toBe(4);
    expect(stepZoom(4, 1)).toBe(4);
    expect(stepZoom(4, -1)).toBe(2);
    expect(stepZoom(1, -1)).toBe(1);
  });

  it("keeps the sheet covering the view", () => {
    // At 2× the content is 800 × 600 in a 400 × 300 view: x in [-400, 0].
    expect(clampPan({ zoom: 2, x: 50, y: 10 }, 400, 300)).toEqual({ zoom: 2, x: 0, y: 0 });
    expect(clampPan({ zoom: 2, x: -999, y: -999 }, 400, 300)).toEqual({ zoom: 2, x: -400, y: -300 });
    expect(clampPan({ zoom: 1, x: -20, y: 5 }, 400, 300)).toEqual({ zoom: 1, x: 0, y: 0 });
  });

  it("keeps the point under the pointer when zooming", () => {
    const v = zoomAt({ zoom: 1, x: 0, y: 0 }, 2, 100, 50, 400, 300);
    // The content point under (100, 50) was (100, 50); at 2× it is at
    // 200 + x, so x = -100 (and y = -50).
    expect(v).toEqual({ zoom: 2, x: -100, y: -50 });
  });
});
```

- [ ] **Step 2:** `pnpm vitest run src/lib/configurator/zoom.test.ts` → FAIL.
- [ ] **Step 3: Implement**

```ts
// Zoom and pan of the planilla preview, as numbers. Pure.
export const ZOOM_LEVELS = [1, 2, 4] as const;
export type Zoom = (typeof ZOOM_LEVELS)[number];
export interface View { zoom: Zoom; x: number; y: number }

export function stepZoom(zoom: Zoom, dir: 1 | -1): Zoom {
  const i = ZOOM_LEVELS.indexOf(zoom) + dir;
  return ZOOM_LEVELS[Math.min(ZOOM_LEVELS.length - 1, Math.max(0, i))];
}

export function clampPan(view: View, w: number, h: number): View {
  const clamp = (v: number, min: number) => Math.min(0, Math.max(min, v));
  return {
    zoom: view.zoom,
    x: clamp(view.x, w - w * view.zoom),
    y: clamp(view.y, h - h * view.zoom),
  };
}

export function zoomAt(view: View, zoom: Zoom, px: number, py: number, w: number, h: number): View {
  // The content point under the pointer, at zoom 1.
  const cx = (px - view.x) / view.zoom;
  const cy = (py - view.y) / view.zoom;
  return clampPan({ zoom, x: px - cx * zoom, y: py - cy * zoom }, w, h);
}
```
(`Math.min(0, …)` turns `-0` into `0`? `Math.min(0, -0)` is `-0`; use `|| 0` on the results if `toEqual` complains: `x: clamp(...) || 0`.)

- [ ] **Step 4:** tests PASS. **Step 5:** leave uncommitted.

---

### Task 2: Zoom on the planilla

**Files:** Create `src/components/configurator/zoomable.tsx`; modify `src/components/configurator/sheet-preview.tsx` (`zoom` prop), `src/components/configurator/preview-panel.tsx`; test `e2e/configurator.spec.ts`.

**Interfaces:** `SheetPreview` gains `zoom?: number` (default 1). `Zoomable({ resetKey, children: (zoom) => ReactNode })` renders the transformed wrapper and the controls.

- [ ] **Step 1: e2e**

```ts
test("the planilla zooms and gets sharper up close", async ({ page }) => {
  await openConfigurator(page);
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 3000; c.height = 2000;
    const x = c.getContext("2d")!; x.fillStyle = "#234"; x.fillRect(0, 0, 3000, 2000);
    return c.toDataURL("image/png").split(",")[1];
  });
  await upload(page, { name: "grande.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") });
  await expect(page.getByTestId("preview-stage").locator("image")).toHaveAttribute("href", /^blob:/);
  const width = page.getByLabel("Ancho (in)");
  await width.fill("1.5"); await width.press("Enter");
  await page.getByRole("button", { name: "Planilla", exact: true }).click();
  const size = async () => {
    const href = await page.getByTestId("sheet-preview").locator("image").getAttribute("href");
    return page.evaluate(async (src) => { const i = new Image(); i.src = src!; await i.decode(); return Math.max(i.naturalWidth, i.naturalHeight); }, href);
  };
  const before = await size();
  await expect(page.getByRole("button", { name: "Alejar" })).toBeDisabled();
  await page.getByRole("button", { name: "Acercar" }).click();
  await page.getByRole("button", { name: "Acercar" }).click();
  await expect(page.getByRole("button", { name: "Restablecer zoom" })).toHaveText("400 %");
  await expect(page.getByTestId("zoom-layer")).toHaveAttribute("style", /scale\(4\)/);
  await expect.poll(size).toBeGreaterThan(before);
  await page.getByRole("button", { name: "Restablecer zoom" }).click();
  await expect(page.getByTestId("zoom-layer")).toHaveAttribute("style", /scale\(1\)/);
});
```

- [ ] **Step 2:** run → FAIL (no controls).
- [ ] **Step 3: `zoomable.tsx`** (client):
  - state `view: View` (start `{ zoom: 1, x: 0, y: 0 }`), a ref to the viewport div, its size via `useSize` from `src/lib/design-file/sharp-src.ts`;
  - reset to the start view when `resetKey` changes (`useEffect` on it);
  - viewport `div` (`relative h-full w-full overflow-hidden touch-none`, `cursor-grab` / `active:cursor-grabbing` only when zoom > 1);
  - inner `div` `data-testid="zoom-layer"` with `style={{ transform: \`translate(${x}px, ${y}px) scale(${zoom})\`, transformOrigin: "0 0" }}` containing `children(view.zoom)`;
  - pointer drag: on `pointerdown` (zoom > 1) capture, on `pointermove` with one pointer `setView(v => clampPan({ ...v, x: v.x + dx, y: v.y + dy }, w, h))`; two pointers → pinch: when the distance ratio crosses 1.25 / 0.8 step the zoom with `zoomAt` at the midpoint;
  - `wheel` listener registered with `{ passive: false }` in an effect: when `ctrlKey || metaKey`, `preventDefault()` and step by `-sign(deltaY)` at the pointer with `zoomAt`;
  - controls bottom right (`absolute right-3 bottom-3`, the same pill style as the "Etiqueta | Planilla" toggle): `Button size="icon-sm" variant="ghost" aria-label="Alejar"` with `MinusIcon` (disabled at 1), a `Button size="sm" variant="ghost" aria-label="Restablecer zoom"` showing `${zoom * 100} %` (sets the start view), `aria-label="Acercar"` with `PlusIcon` (disabled at 4). Buttons zoom at the view's center.
- [ ] **Step 4: wire it**
  - `sheet-preview.tsx`: add `zoom = 1` prop; `pxPerIn = Math.min(...) * useDevicePixelRatio() * zoom`.
  - `preview-panel.tsx`: in sheet mode render
    ```tsx
    <Zoomable resetKey={`${state.asset?.kind === "image" ? state.asset.src : "none"}|${config.shape}|${config.widthIn}|${config.heightIn}`}>
      {(zoom) => <SheetPreview config={config} asset={state.asset} layout={layout} showGuides={state.showGuides} zoom={zoom} />}
    </Zoomable>
    ```
    Switching to "Etiqueta" unmounts it, which resets it. Move the "N por planilla" badge so it doesn't collide with the controls (it is bottom left; controls bottom right — fine).
- [ ] **Step 5:** `npx tsc --noEmit && pnpm exec playwright test e2e/configurator.spec.ts` → PASS. Leave uncommitted.

---

### Task 3: PNG email thumbnails

**Files:** `package.json` (add `sharp`), modify `src/app/api/pedidos/[id]/lineas/[posicion]/miniatura/route.ts`, `e2e/admin.spec.ts`.

- [ ] **Step 1:** `pnpm add sharp@0.35.5` (the version Next already resolves). Check `pnpm peers check` stays clean.
- [ ] **Step 2: e2e** — in "email thumbnails need the order's token", attach a **WebP** thumbnail (make it in the browser: `canvas.toDataURL("image/webp")` via `page.evaluate` after `page.goto("/")`) and assert `content-type` is `image/png` and the body starts with the PNG signature (`\x89PNG`).
- [ ] **Step 3:** run → FAIL (`image/webp`).
- [ ] **Step 4: route** — after `parseImageDataUrl`:
```ts
import sharp from "sharp";
…
const png = await sharp(image.bytes)
  .resize(128, 128, { fit: "inside", withoutEnlargement: true })
  .png()
  .toBuffer();
return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" } });
```
  (the existing `catch` turns a sharp failure into 404). Add `export const runtime = "nodejs";` for clarity.
- [ ] **Step 5:** run → PASS. Leave uncommitted.

---

### Task 4: Refund email

**Files:** `src/lib/orders/stages.ts` (+ test), `src/lib/orders/customer-email.ts` (+ test), `src/lib/orders/notify.ts`, `src/lib/orders/admin-actions.ts`, `src/components/admin/order-status-panel.tsx`, `src/lib/orders/email-preview.ts`, `e2e/admin.spec.ts`.

- [ ] **Step 1: Tests**
  - `stages.test.ts`: `expect(sendsEmail("refund")).toBe(true)`; `undo` still false.
  - `customer-email.test.ts`:
```ts
it("tells the customer about a refund", () => {
  const { subject, html, text } = renderCustomerEmail(order, "refunded", opts);
  expect(subject).toBe("Reembolsamos tu pedido EY-1042");
  expect(text).toContain("Te devolvimos $1,234.00");
  expect(text).toContain("5 a 10 días hábiles");
  expect(html).not.toContain("Recibido");
  expect(html).toContain("Ver mi pedido");
});
```
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement**
  - `stages.ts`: `return kind === "paid" || kind === "advance" || kind === "refund";`.
  - `customer-email.ts`: `export type EmailStage = Stage;` (all stages). For `refunded`: copy `{ subject: (l) => \`Reembolsamos tu pedido ${l}\`, heading: "Reembolsamos tu pedido", message: \`Te devolvimos ${total}. Puede tardar de 5 a 10 días hábiles en verse en tu tarjeta.\` }`; skip `progressBar`/`progressText`, the next box and the product list.
  - `notify.ts` `sendStageEmail`: drop the `event.stage === "refunded"` early return.
  - `admin-actions.ts` `move`: send the email for `kind === "advance" || kind === "refund"` (today only advance): `if (kind !== "advance" && kind !== "refund") return { ok: true };`.
  - `order-status-panel.tsx` `refund()`: on ok "Marcado como reembolsado. Le avisamos al cliente por correo."; on `emailFailed` "Marcado como reembolsado. El correo al cliente no se envió."; undo `doneText`: "Se quitó el reembolso. El cliente ya recibió el correo del reembolso." (when the email failed: "Se quitó el reembolso.").
  - `email-preview.ts`: add `{ stage: "refunded", name: () => "Al cliente · Reembolso" }`.
  - Check the admin "Reenviar" button for events covers refund (it uses `sendsEmail` / `isResendableEvent`, so it does).
- [ ] **Step 4: e2e** — in `e2e/admin.spec.ts` where a refund is marked today, expect "Le avisamos al cliente por correo"; in the preview test, expect the "Al cliente · Reembolso" iframe.
- [ ] **Step 5:** `pnpm vitest run src/lib/orders && pnpm exec playwright test e2e/admin.spec.ts` → PASS. Leave uncommitted.

---

### Task 5: Titles, descriptions, robots, sitemap, noindex

**Files:** Create `src/lib/site-url.ts` (+ test), `src/app/robots.ts`, `src/app/sitemap.ts`; modify `src/app/layout.tsx` and every page with `title: "… · EtiquetaYa"` (tienda, pedido/[id], admin/ajustes, admin/pedidos/[id]/correos, etiquetas-para-productos, cuenta, etiquetas-en-hoja, admin/layout, carrito, `src/components/catalog/product-route.tsx`).

**Interfaces:** `siteUrl(env?: NodeJS.ProcessEnv): string` (no trailing slash); `isProduction(env?): boolean`.

- [ ] **Step 1: Tests** (`site-url.test.ts`)
```ts
expect(siteUrl({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "etiquetaya.com", VERCEL_URL: "x.vercel.app" })).toBe("https://etiquetaya.com");
expect(siteUrl({ VERCEL_ENV: "preview", VERCEL_URL: "x.vercel.app" })).toBe("https://x.vercel.app");
expect(siteUrl({})).toBe("http://localhost:3000");
```
- [ ] **Step 2:** FAIL → **Step 3: implement** `site-url.ts`, then:
  - `layout.tsx` metadata: `metadataBase: new URL(siteUrl())`, `title: { default: "EtiquetaYa · Etiquetas personalizadas en Monterrey", template: "%s · EtiquetaYa" }`, `description` (keep or write: "Etiquetas para productos y en hoja carta con tu diseño, impresas en Monterrey y enviadas a todo México."), `openGraph: { type: "website", locale: "es_MX", siteName: "EtiquetaYa" }`, `twitter: { card: "summary_large_image" }`.
  - Every page: drop the ` · EtiquetaYa` suffix from `title` (the template adds it); label pages already use `labelKind().name`; Tienda: `title: "Imprime tus etiquetas tú mismo"`; products: `title: product.name`.
  - `robots: { index: false, follow: false }` in the metadata of `/carrito`, `/cuenta`, `/pedido/[id]` and `src/app/admin/layout.tsx`.
  - `robots.ts`: production → `{ rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/carrito", "/cuenta", "/pedido"] }, sitemap: \`${siteUrl()}/sitemap.xml\` }`; else `{ rules: { userAgent: "*", disallow: "/" } }`.
  - `sitemap.ts`: `["", "/etiquetas-para-productos", "/etiquetas-en-hoja", "/tienda", ...PRODUCTS.map(p => \`/${p.slug}\`)]` → `{ url: siteUrl() + path, changeFrequency: "weekly" }`.
- [ ] **Step 4: e2e** (`e2e/site.spec.ts`):
```ts
test("search engines: robots, sitemap and noindex", async ({ page, request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/etiquetas-para-productos");
  expect(sitemap).toContain("/hojas-laser");
  await page.goto("/carrito");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await page.goto("/etiquetas-en-hoja");
  await expect(page).toHaveTitle("Etiquetas en hoja carta · EtiquetaYa");
});
```
- [ ] **Step 5:** PASS (fix e2e that assert old titles with `toHaveTitle`, if any: `grep -rn "toHaveTitle" e2e`). Leave uncommitted.

---

### Task 6: Share images

**Files:** Create `src/lib/og/card.tsx`; `opengraph-image.tsx` in `src/app/`, `src/app/etiquetas-para-productos/`, `src/app/etiquetas-en-hoja/`, `src/app/tienda/`, and each product folder (`hojas-laser`, `rollos-termicos`, `ribbons`, `impresoras`, `software`).

**Interfaces:** `ogCard({ title, subtitle, art }: { title: string; subtitle: string; art: "planilla" | "sheet" | "roll" | "printer" | "software" | "ribbon" | "home" }): ImageResponse`; `export const OG_SIZE = { width: 1200, height: 630 }`.

- [ ] **Step 1: e2e**
```ts
test("pages share a generated image", async ({ page, request }) => {
  await page.goto("/etiquetas-para-productos");
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(og).toContain("/etiquetas-para-productos/opengraph-image");
  const res = await request.get(new URL(og!).pathname + new URL(og!).search);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
  await page.goto("/hojas-laser");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
});
```
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: `card.tsx`** — `new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", background: "#2955d3", color: "#fff", padding: 72, fontFamily: "sans-serif" }}>…</div>, OG_SIZE)`: left column flex-direction column: "EtiquetaYa" (32 px, bold, the "Ya" in `#bfe9fb`), the title (76 px, 800, max 2 lines), the subtitle (32 px, opacity .9, max 2 lines), footer "Impresas en Monterrey · Envíos a todo México" (26 px) above an 8 px `#2ebbe8` bar at the bottom of the card; right column a white rounded panel (360 × 440) with the art drawn as flex boxes (satori supports flex divs, borders, border-radius; no SVG filters): planilla = 2 × 4 grid of rounded colored labels; sheet = 3 × 8 grid of light-blue rectangles; roll = a circle plus a strip of two labels; printer = rounded body with a label coming out; software = window bar + barcode stripes; ribbon = two circles joined; home = planilla + sheet side by side, smaller.
- [ ] **Step 4: route files**, e.g. `src/app/etiquetas-para-productos/opengraph-image.tsx`:
```tsx
import { labelKind } from "@/lib/label-kinds";
import { OG_SIZE, ogCard } from "@/lib/og/card";
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = labelKind("digital").name;
export default function Image() {
  const k = labelKind("digital");
  return ogCard({ title: k.name, subtitle: k.promise, art: "planilla" });
}
```
  Home: title "¿Para qué es tu etiqueta?", subtitle the site description, art "home". Hoja: `labelKind("laser")`, art "sheet". Tienda: "Imprime tus etiquetas tú mismo", "Hojas, impresoras y rollos para imprimir tus propias etiquetas.", art "printer". Products: `getProduct(slug).name` / `.tagline`, art from `product.art` (`sheet`, `roll`, `ribbon`, `printer`, `software`).
- [ ] **Step 5:** PASS; open two images in the browser (`/opengraph-image`, `/hojas-laser/opengraph-image`) and look at them. Leave uncommitted.

---

### Task 7: Docs and the full suite

- [ ] CLAUDE.md: planilla zoom (`zoom.ts`, `zoomable.tsx`, the copy follows the zoom); thumbnail route answers PNG via `sharp`; refunds email the customer (`sendsEmail("refund")`, refund copy, toast); SEO (`site-url.ts`, title template, `opengraph-image.tsx` per page via `src/lib/og/card.tsx`, robots only indexes production, sitemap, noindex pages). Repo layout lines for the new files.
- [ ] `pnpm test && pnpm lint && pnpm format:check && npx tsc --noEmit && pnpm build && pnpm test:e2e` → green.
- [ ] Leave uncommitted; hand over to the shipping workflow.
