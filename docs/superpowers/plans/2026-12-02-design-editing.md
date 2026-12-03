# Design Files and Editing from the Cart — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every uploaded design file gets an owner (signed-in user or an anonymous guest cookie) and a `design_file` row; only its owner can fetch it; custom-label cart lines can be edited in the configurator and saved back over the same line.

**Architecture:** A pure ownership core (`src/lib/design-files/access.ts`) plus server helpers (requester, guest cookie, lookup, claim) back two server actions (prepare/finish upload), the existing upload-token route, and two owner-checked GET routes (thumbnail, original). Cart items reference `designFileId`; the cart draws the label shape around the stored artwork thumbnail. A new `replace` cart operation and a configurator "edit mode" (`?editar=<lineId>`) complete the flow.

**Tech Stack:** Next.js 16 App Router (server actions, route handlers, `cookies()`), React 19, TypeScript, zod 4.6.7, Drizzle 0.45 (neon-http) on Neon, Better Auth 1.7.25, `@vercel/blob` 2.9.0 (`upload`, `handleUpload`, `get`, `head`), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-02-design-editing-design.md`

## Global Constraints

- One product-agnostic table `design_file`; product options stay in cart items (`kind` + `config`).
- Guest cookie `ey_guest`: random UUID, `HttpOnly`, `Secure` in production, `SameSite=Lax`, `Path=/`, max-age 1 year. Never logged or shown.
- Exactly one of `owner_user_id` / `owner_guest_id` is set. Access: session user = `owner_user_id`, or `ey_guest` = `owner_guest_id`. No access → 404 (never 403).
- Pathname is `designs/<id>.<ext>` (no random suffix, no overwrite).
- Stored thumbnail = the artwork only, longer side ≤ 256 px, ≤ `MAX_THUMBNAIL_CHARS` (20 000). The cart draws shape/material/margin around it.
- File download route headers: stored content type, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`, `Cache-Control: private, no-store`. Thumbnail route: `Cache-Control: private, max-age=86400`.
- New custom-label items use `design: { designFileId, fileName, format }`; legacy `design: { pathname, … }` items keep working (own thumbnail, no "Editar").
- Editing replaces the line in place (same id, position, line quantity).
- Blob token: `ETIQUETA_YA_DESIGNS_READ_WRITE_TOKEN` when `VERCEL_ENV === "production"`, else `ETIQUETA_YA_DESIGNS_STAGING_READ_WRITE_TOKEN`.
- UI copy is Spanish (es-MX). Never print secrets or `.env.local`.
- Migrations are additive only. Stage explicit file lists; commit trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Branch `feat/design-editing`.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/lib/db/design-file-schema.ts` | `design_file` table |
| `src/lib/design-files/access.ts` | pure: `Requester`, `canUseDesignFile`, `designFilePathname`, `GUEST_COOKIE`, `isGuestId` |
| `src/lib/design-files/server.ts` | server-only: `designsBlobToken`, `getRequester`, `ensureGuestId`, `findUsableDesignFile`, `usableDesignFileIds`, `claimGuestDesignFiles` |
| `src/lib/design-files/actions.ts` | `"use server"`: `prepareDesignUpload`, `finishDesignUpload` |
| `src/lib/design-files/upload.ts` | browser: `uploadDesignFile(file, asset, onProgress)` |
| `src/lib/design-files/thumbnail.ts` | browser: `makeArtworkThumbnail(asset)` (replaces `src/lib/cart/label-thumbnail.ts`) |
| `src/app/api/designs/upload/route.ts` | token route, now owner/row-checked |
| `src/app/api/design-files/[id]/route.ts` | owner-checked original download |
| `src/app/api/design-files/[id]/thumbnail/route.ts` | owner-checked thumbnail |
| `src/lib/cart/kinds/digital-label.ts` | design union (new/legacy), `label-art` image, `editable` |
| `src/lib/cart/ops.ts` | `replaceLine`; `diffLines` tracks config changes |
| `src/lib/cart/actions.ts` | design checks, claim on sign-in, `replaceCartItem` |
| `src/components/cart/cart-provider.tsx` | `replace(lineId, input)` |
| `src/components/cart/cart-line-image.tsx` | `label-art` SVG |
| `src/components/cart/cart-view.tsx` | "Editar" |
| `src/components/configurator/*` | new upload flow, edit mode |

---

### Task 1: `design_file` table and ownership helpers

**Files:**
- Create: `src/lib/db/design-file-schema.ts`, `src/lib/design-files/access.ts`, `src/lib/design-files/access.test.ts`, `src/lib/design-files/server.ts`, `drizzle/0003_*.sql` (generated)
- Modify: `src/lib/db/schema.ts`, `src/app/api/designs/upload/route.ts` (import `designsBlobToken` from server.ts instead of the local function)

**Interfaces:**
- Produces:
  - `designFile` table (Drizzle)
  - `access.ts`: `GUEST_COOKIE = "ey_guest"`, `isGuestId(v: unknown): v is string`, `interface Requester { userId: string | null; guestId: string | null }`, `canUseDesignFile(row: { ownerUserId: string | null; ownerGuestId: string | null }, who: Requester): boolean`, `designFilePathname(id: string, format: DesignFormat): string`
  - `server.ts`: `designsBlobToken(): string | undefined`, `getRequester(): Promise<Requester>`, `ensureGuestId(): Promise<string>`, `findUsableDesignFile(id: unknown, who: Requester): Promise<DesignFileRow | null>`, `usableDesignFileIds(ids: string[], who: Requester): Promise<Set<string>>` (only uploaded rows), `claimGuestDesignFiles(userId: string, guestId: string | null): Promise<void>`, `type DesignFileRow = typeof designFile.$inferSelect`

- [ ] **Step 1: Write the failing tests** — `src/lib/design-files/access.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { canUseDesignFile, designFilePathname, isGuestId } from "./access";

const userRow = { ownerUserId: "u1", ownerGuestId: null };
const guestRow = { ownerUserId: null, ownerGuestId: "6f1c1b2e-6a0d-4d7e-9a43-0b8f0c3f8a11" };

describe("canUseDesignFile", () => {
  it("lets the owning user in", () => {
    expect(canUseDesignFile(userRow, { userId: "u1", guestId: null })).toBe(true);
    expect(canUseDesignFile(userRow, { userId: "u1", guestId: guestRow.ownerGuestId })).toBe(true);
  });
  it("keeps other users and guests out of a user's file", () => {
    expect(canUseDesignFile(userRow, { userId: "u2", guestId: null })).toBe(false);
    expect(canUseDesignFile(userRow, { userId: null, guestId: guestRow.ownerGuestId })).toBe(false);
  });
  it("lets the owning guest browser in, even after sign-in", () => {
    expect(canUseDesignFile(guestRow, { userId: null, guestId: guestRow.ownerGuestId })).toBe(true);
    expect(canUseDesignFile(guestRow, { userId: "u1", guestId: guestRow.ownerGuestId })).toBe(true);
  });
  it("keeps other guests and anonymous requests out", () => {
    expect(canUseDesignFile(guestRow, { userId: null, guestId: "00000000-0000-4000-8000-000000000000" })).toBe(false);
    expect(canUseDesignFile(guestRow, { userId: null, guestId: null })).toBe(false);
    expect(canUseDesignFile({ ownerUserId: null, ownerGuestId: null }, { userId: null, guestId: null })).toBe(false);
  });
});

describe("designFilePathname / isGuestId", () => {
  it("builds designs/<id>.<ext>", () => {
    expect(designFilePathname("abc", "pdf")).toBe("designs/abc.pdf");
  });
  it("accepts only UUIDs as guest ids", () => {
    expect(isGuestId(guestRow.ownerGuestId)).toBe(true);
    expect(isGuestId("nope")).toBe(false);
    expect(isGuestId(undefined)).toBe(false);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `pnpm test src/lib/design-files`
Expected: FAIL — cannot resolve `./access`.

- [ ] **Step 3: Write `src/lib/design-files/access.ts`**

```ts
// Who may use an uploaded design file. Pure: shared by server code and tests.
import type { DesignFormat } from "@/lib/design-file/types";

/** Anonymous browser id for guests' uploads (an unguessable bearer value). */
export const GUEST_COOKIE = "ey_guest";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isGuestId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export interface Requester {
  userId: string | null;
  guestId: string | null;
}

export function canUseDesignFile(
  row: { ownerUserId: string | null; ownerGuestId: string | null },
  who: Requester,
): boolean {
  if (row.ownerUserId) return who.userId === row.ownerUserId;
  if (row.ownerGuestId) return who.guestId === row.ownerGuestId;
  return false;
}

export function designFilePathname(id: string, format: DesignFormat): string {
  return `designs/${id}.${format}`;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test src/lib/design-files`
Expected: PASS.

- [ ] **Step 5: Write `src/lib/db/design-file-schema.ts`** and re-export it

```ts
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

/** One uploaded artwork file (any product) and who owns it. */
export const designFile = pgTable(
  "design_file",
  {
    id: text("id").primaryKey(),
    ownerUserId: text("owner_user_id").references(() => user.id, {
      onDelete: "cascade",
    }),
    ownerGuestId: text("owner_guest_id"),
    /** designs/<id>.<ext> in the private Blob store. */
    pathname: text("pathname").notNull().unique(),
    fileName: text("file_name").notNull(),
    format: text("format").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    widthPx: integer("width_px"),
    heightPx: integer("height_px"),
    /** Artwork-only preview data URL (≤ MAX_THUMBNAIL_CHARS). */
    thumbnail: text("thumbnail"),
    /** Set once the browser's upload has finished. */
    uploadedAt: timestamp("uploaded_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("design_file_owner_user_id_idx").on(table.ownerUserId),
    index("design_file_owner_guest_id_idx").on(table.ownerGuestId),
    check(
      "design_file_one_owner",
      sql`(${table.ownerUserId} is null) <> (${table.ownerGuestId} is null)`,
    ),
  ],
);
```

Append to `src/lib/db/schema.ts`:

```ts

// Uploaded design files and their owners (src/lib/design-files).
export * from "./design-file-schema";
```

- [ ] **Step 6: Write `src/lib/design-files/server.ts`**

```ts
import "server-only";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { getSession } from "@/lib/auth/server";
import { getDb } from "@/lib/db";
import { designFile } from "@/lib/db/schema";
import {
  GUEST_COOKIE,
  canUseDesignFile,
  isGuestId,
  type Requester,
} from "./access";

export type DesignFileRow = typeof designFile.$inferSelect;

const ONE_YEAR_S = 60 * 60 * 24 * 365;

/**
 * Production deploys use the production store; everything else (Preview,
 * local dev) uses the staging store. Both tokens may be present on Vercel,
 * so pick by VERCEL_ENV rather than by which one exists.
 */
export function designsBlobToken(): string | undefined {
  return process.env.VERCEL_ENV === "production"
    ? process.env.ETIQUETA_YA_DESIGNS_READ_WRITE_TOKEN
    : process.env.ETIQUETA_YA_DESIGNS_STAGING_READ_WRITE_TOKEN;
}

/** The signed-in user and/or this browser's guest id. */
export async function getRequester(): Promise<Requester> {
  const session = await getSession();
  const guest = (await cookies()).get(GUEST_COOKIE)?.value;
  return {
    userId: session?.user.id ?? null,
    guestId: isGuestId(guest) ? guest : null,
  };
}

/** This browser's guest id, creating the cookie if needed (actions/routes only). */
export async function ensureGuestId(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(GUEST_COOKIE)?.value;
  if (isGuestId(existing)) return existing;
  const id = crypto.randomUUID();
  jar.set(GUEST_COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ONE_YEAR_S,
  });
  return id;
}

const idSchema = z.uuid();

/** The row, when `who` may use it; null otherwise (including bad ids). */
export async function findUsableDesignFile(
  id: unknown,
  who: Requester,
): Promise<DesignFileRow | null> {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return null;
  const [row] = await getDb()
    .select()
    .from(designFile)
    .where(eq(designFile.id, parsed.data))
    .limit(1);
  return row && canUseDesignFile(row, who) ? row : null;
}

/** The subset of `ids` that `who` may use and whose upload has finished. */
export async function usableDesignFileIds(
  ids: string[],
  who: Requester,
): Promise<Set<string>> {
  const valid = ids.filter((id) => idSchema.safeParse(id).success);
  if (valid.length === 0) return new Set();
  const rows = await getDb()
    .select({
      id: designFile.id,
      ownerUserId: designFile.ownerUserId,
      ownerGuestId: designFile.ownerGuestId,
    })
    .from(designFile)
    .where(and(inArray(designFile.id, valid), isNotNull(designFile.uploadedAt)));
  return new Set(rows.filter((r) => canUseDesignFile(r, who)).map((r) => r.id));
}

/** After sign-in: this browser's guest uploads now belong to the user. */
export async function claimGuestDesignFiles(
  userId: string,
  guestId: string | null,
): Promise<void> {
  if (!guestId) return;
  await getDb()
    .update(designFile)
    .set({ ownerUserId: userId, ownerGuestId: null })
    .where(eq(designFile.ownerGuestId, guestId));
}
```

In `src/app/api/designs/upload/route.ts`, delete the local `designsToken` function and import `designsBlobToken` from `@/lib/design-files/server` (call it where `designsToken()` was called). No other route change in this task.

- [ ] **Step 7: Generate and apply the migration to staging**

Run: `pnpm db:generate` — expect `drizzle/0003_<name>.sql` creating `design_file` with the FK (`ON DELETE cascade`), the unique pathname, both indexes and the `design_file_one_owner` check. Read it to confirm it only adds that table.

Run: `pnpm db:migrate` — expect "migrations applied successfully!" (staging).

- [ ] **Step 8: Verify and commit**

Run: `pnpm test && pnpm exec tsc --noEmit && pnpm lint && git status --porcelain drizzle`
Expected: pass; `drizzle/` shows only the new migration files.

```bash
git add src/lib/db/design-file-schema.ts src/lib/db/schema.ts src/lib/design-files/access.ts src/lib/design-files/access.test.ts src/lib/design-files/server.ts src/app/api/designs/upload/route.ts drizzle
git commit -m "feat(designs): design_file table and ownership helpers"
```

---

### Task 2: Owned upload flow (prepare → upload → finish) and artwork thumbnails

**Files:**
- Create: `src/lib/design-files/actions.ts`, `src/lib/design-files/upload.ts`, `src/lib/design-files/thumbnail.ts`
- Modify: `src/app/api/designs/upload/route.ts`

**Interfaces:**
- Consumes: Task 1 `server.ts`, `access.ts`; `DESIGN_CONTENT_TYPES` from `@/lib/cart/design-files`; `MAX_FILE_BYTES`; `MAX_THUMBNAIL_CHARS` from `@/lib/cart/types`; `DesignAsset`, `DesignFormat`.
- Produces:
  - `actions.ts`: `prepareDesignUpload(input: unknown): Promise<{ ok: true; id: string; pathname: string } | { ok: false }>`, `finishDesignUpload(id: unknown, meta: unknown): Promise<{ ok: boolean }>`
  - `thumbnail.ts`: `makeArtworkThumbnail(asset: DesignAsset): Promise<string | undefined>`
  - `upload.ts`: `uploadDesignFile(file: File, asset: DesignAsset, onProgress?: (pct: number) => void): Promise<string>` (resolves to the `designFileId`; throws on failure)

- [ ] **Step 1: Write `src/lib/design-files/actions.ts`**

```ts
"use server";

// Step 1 and 3 of an upload: create the owned row, then mark it uploaded.
// Step 2 (the bytes) goes from the browser straight to Blob through
// /api/designs/upload, which only allows the pathname of a row prepared here.
import { head } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { DESIGN_CONTENT_TYPES } from "@/lib/cart/design-files";
import { MAX_THUMBNAIL_CHARS } from "@/lib/cart/types";
import { MAX_FILE_BYTES } from "@/lib/configurator/options";
import { getDb } from "@/lib/db";
import { designFile } from "@/lib/db/schema";
import type { DesignFormat } from "@/lib/design-file/types";
import { designFilePathname } from "./access";
import {
  designsBlobToken,
  ensureGuestId,
  findUsableDesignFile,
  getRequester,
} from "./server";

const formats = Object.keys(DESIGN_CONTENT_TYPES) as [
  DesignFormat,
  ...DesignFormat[],
];

const prepareSchema = z.object({
  fileName: z.string().min(1).max(255),
  format: z.enum(formats),
  sizeBytes: z.number().int().positive().max(MAX_FILE_BYTES),
});

export async function prepareDesignUpload(
  input: unknown,
): Promise<{ ok: true; id: string; pathname: string } | { ok: false }> {
  const parsed = prepareSchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  try {
    const who = await getRequester();
    const ownerGuestId = who.userId ? null : await ensureGuestId();
    const id = crypto.randomUUID();
    const pathname = designFilePathname(id, parsed.data.format);
    await getDb().insert(designFile).values({
      id,
      ownerUserId: who.userId,
      ownerGuestId,
      pathname,
      fileName: parsed.data.fileName,
      format: parsed.data.format,
      sizeBytes: parsed.data.sizeBytes,
    });
    return { ok: true, id, pathname };
  } catch (error) {
    console.error("designs: could not prepare an upload:", error);
    return { ok: false };
  }
}

const finishSchema = z.object({
  widthPx: z.number().int().positive().optional(),
  heightPx: z.number().int().positive().optional(),
  thumbnail: z
    .string()
    .regex(/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/)
    .max(MAX_THUMBNAIL_CHARS)
    .optional(),
});

export async function finishDesignUpload(
  id: unknown,
  meta: unknown,
): Promise<{ ok: boolean }> {
  const parsed = finishSchema.safeParse(meta);
  if (!parsed.success) return { ok: false };
  try {
    const row = await findUsableDesignFile(id, await getRequester());
    if (!row) return { ok: false };
    // The bytes must really be there before the file can go in a cart.
    await head(row.pathname, { token: designsBlobToken() });
    await getDb()
      .update(designFile)
      .set({
        uploadedAt: new Date(),
        widthPx: parsed.data.widthPx ?? null,
        heightPx: parsed.data.heightPx ?? null,
        thumbnail: parsed.data.thumbnail ?? null,
      })
      .where(eq(designFile.id, row.id));
    return { ok: true };
  } catch (error) {
    console.error("designs: could not finish an upload:", error);
    return { ok: false };
  }
}
```

If `head` needs the full blob URL rather than the pathname for a private store in 2.9.0 (check `node_modules/@vercel/blob/dist/index.d.ts` and its README), use whatever form works and say so in the report.

- [ ] **Step 2: Make the token route row-checked** — `src/app/api/designs/upload/route.ts`

Replace the `onBeforeGenerateToken` body so it receives `(pathname, clientPayload)` and:

```ts
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const row = await findUsableDesignFile(
          clientPayload,
          await getRequester(),
        );
        // Only the exact file prepared for this browser/user, and only once.
        if (!row || row.pathname !== pathname || row.uploadedAt) {
          throw new RejectedPathError();
        }
        return {
          allowedContentTypes: [
            DESIGN_CONTENT_TYPES[row.format as DesignFormat],
          ],
          maximumSizeInBytes: MAX_FILE_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
        };
      },
```

Import `findUsableDesignFile`, `getRequester`, `designsBlobToken` from `@/lib/design-files/server` and `DesignFormat` from `@/lib/design-file/types`; drop the `isDesignPathname` import. Update the header comment: "Issues client-upload tokens only for a design_file row prepared by prepareDesignUpload for this requester (same pathname, not yet uploaded)." Keep the `RejectedPathError` 400 / generic 500 handling. Note the `handleUpload` upload-completed callback type never reaches this route (no `callbackUrl` is set).

- [ ] **Step 3: Write `src/lib/design-files/thumbnail.ts`**

```ts
// Browser only: a small preview of the artwork itself (not the label). The
// cart draws the label's shape, material and margin around it.
import { MAX_THUMBNAIL_CHARS } from "@/lib/cart/types";
import type { DesignAsset } from "@/lib/design-file/types";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Artwork image failed to load"));
    img.src = src;
  });
}

function encode(
  img: HTMLImageElement,
  widthPx: number,
  heightPx: number,
  longSide: number,
  type: "image/webp" | "image/png",
  quality?: number,
): string | undefined {
  const scale = Math.min(1, longSide / Math.max(widthPx, heightPx));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(widthPx * scale));
  canvas.height = Math.max(1, Math.round(heightPx * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(type, quality);
}

/** Undefined when the artwork can't be drawn or no encoding fits the cap. */
export async function makeArtworkThumbnail(
  asset: DesignAsset,
): Promise<string | undefined> {
  if (asset.kind !== "image") return undefined;
  try {
    const img = await loadImage(asset.src);
    const fits = (url: string | undefined): url is string =>
      url !== undefined && url.length <= MAX_THUMBNAIL_CHARS;
    const at = (side: number, type: "image/webp" | "image/png", q?: number) =>
      encode(img, asset.widthPx, asset.heightPx, side, type, q);
    const first = at(256, "image/webp", 0.8);
    if (!first) return undefined;
    if (first.startsWith("data:image/webp")) {
      for (const candidate of [first, at(256, "image/webp", 0.6), at(160, "image/webp", 0.6)]) {
        if (fits(candidate)) return candidate;
      }
      return undefined;
    }
    // No WebP encoding (Safari returns PNG): shrink instead.
    for (const side of [128, 96, 64]) {
      const png = at(side, "image/png");
      if (fits(png)) return png;
    }
    return undefined;
  } catch {
    return undefined;
  }
}
```

- [ ] **Step 4: Write `src/lib/design-files/upload.ts`**

```ts
// Browser only: prepare an owned design_file, upload the bytes to the private
// store, then record that it finished (with a small artwork preview).
import { upload } from "@vercel/blob/client";
import { DESIGN_CONTENT_TYPES } from "@/lib/cart/design-files";
import type { DesignAsset } from "@/lib/design-file/types";
import { finishDesignUpload, prepareDesignUpload } from "./actions";
import { makeArtworkThumbnail } from "./thumbnail";

const MULTIPART_FROM_BYTES = 8 * 1024 * 1024;

/** Resolves to the new design_file id; throws when any step fails. */
export async function uploadDesignFile(
  file: File,
  asset: DesignAsset,
  onProgress?: (percentage: number) => void,
): Promise<string> {
  const prepared = await prepareDesignUpload({
    fileName: asset.fileName,
    format: asset.format,
    sizeBytes: file.size,
  });
  if (!prepared.ok) throw new Error("Could not prepare the upload");
  const [, thumbnail] = await Promise.all([
    upload(prepared.pathname, file, {
      access: "private",
      handleUploadUrl: "/api/designs/upload",
      clientPayload: prepared.id,
      contentType: DESIGN_CONTENT_TYPES[asset.format],
      multipart: file.size >= MULTIPART_FROM_BYTES,
      onUploadProgress: ({ percentage }) => onProgress?.(percentage),
    }),
    makeArtworkThumbnail(asset),
  ]);
  const finished = await finishDesignUpload(prepared.id, {
    ...(asset.kind === "image"
      ? {
          widthPx: Math.max(1, Math.round(asset.widthPx)),
          heightPx: Math.max(1, Math.round(asset.heightPx)),
        }
      : {}),
    ...(thumbnail ? { thumbnail } : {}),
  });
  if (!finished.ok) throw new Error("Could not finish the upload");
  return prepared.id;
}
```

- [ ] **Step 5: Leave the old helpers for now**

The configurator still calls `uploadDesign` (`src/lib/cart/design-upload.ts`, which uses `designPathname`) and `makeLabelThumbnail` until Task 4 switches it to `uploadDesignFile`. Do not delete or change them in this task; Task 4 removes them. (Until then, adding a custom label from the configurator fails at the token route, because it no longer issues tokens for unprepared pathnames — expected mid-plan, fixed in Task 4.)

- [ ] **Step 6: Verify the flow against staging**

Run: `pnpm exec tsc --noEmit && pnpm lint && pnpm test`.

With the user's `pnpm dev` running on :3000 (do not restart it), check with a throwaway Playwright spec under `e2e/` (delete after; never commit):
1. Verify the route rejects unprepared uploads: `POST /api/designs/upload` with `{"type":"blob.generate-client-token","payload":{"pathname":"designs/x.pdf","multipart":false,"clientPayload":"not-a-uuid"}}` → 400 "Tipo de archivo no permitido."
2. The full prepare → upload → finish path is exercised end to end in Task 4 (configurator) and Task 7 (e2e).

- [ ] **Step 7: Commit**

```bash
git add src/lib/design-files/actions.ts src/lib/design-files/upload.ts src/lib/design-files/thumbnail.ts src/app/api/designs/upload/route.ts
git commit -m "feat(designs): owned upload flow and artwork thumbnails"
```

---

### Task 3: Owner-checked file and thumbnail routes

**Files:**
- Create: `src/app/api/design-files/[id]/route.ts`, `src/app/api/design-files/[id]/thumbnail/route.ts`, `src/lib/design-files/data-url.ts`, `src/lib/design-files/data-url.test.ts`

**Interfaces:**
- Consumes: Task 1 `findUsableDesignFile`, `getRequester`, `designsBlobToken`; `DESIGN_CONTENT_TYPES`.
- Produces: `GET /api/design-files/[id]`, `GET /api/design-files/[id]/thumbnail`; `parseImageDataUrl(url: string): { contentType: string; bytes: Uint8Array } | null`, `contentDisposition(fileName: string): string`.

- [ ] **Step 1: Failing tests** — `src/lib/design-files/data-url.test.ts`

```ts
import { describe, expect, it } from "vitest";
import { contentDisposition, parseImageDataUrl } from "./data-url";

describe("parseImageDataUrl", () => {
  it("decodes a base64 image data URL", () => {
    const parsed = parseImageDataUrl("data:image/webp;base64,AAEC");
    expect(parsed?.contentType).toBe("image/webp");
    expect(Array.from(parsed?.bytes ?? [])).toEqual([0, 1, 2]);
  });
  it("rejects anything else", () => {
    expect(parseImageDataUrl("data:text/html;base64,AAEC")).toBeNull();
    expect(parseImageDataUrl("javascript:alert(1)")).toBeNull();
    expect(parseImageDataUrl("data:image/svg+xml;base64,AAEC")).toBeNull();
  });
});

describe("contentDisposition", () => {
  it("always downloads, with an ASCII fallback and a UTF-8 name", () => {
    expect(contentDisposition("logo café.pdf")).toBe(
      `attachment; filename="logo cafe.pdf"; filename*=UTF-8''logo%20caf%C3%A9.pdf`,
    );
    expect(contentDisposition('a"b.pdf')).toContain('filename="a_b.pdf"');
  });
});
```

- [ ] **Step 2: Run to verify failure** — `pnpm test src/lib/design-files/data-url` → FAIL (module missing).

- [ ] **Step 3: Write `src/lib/design-files/data-url.ts`**

```ts
const DATA_URL = /^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/=]+)$/;

/** A stored thumbnail as bytes; only WebP/PNG/JPEG (never SVG or HTML). */
export function parseImageDataUrl(
  url: string,
): { contentType: string; bytes: Uint8Array } | null {
  const match = DATA_URL.exec(url);
  if (!match) return null;
  return {
    contentType: match[1],
    bytes: Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0)),
  };
}

/** `attachment` with an ASCII fallback name and the exact UTF-8 name. */
export function contentDisposition(fileName: string): string {
  const ascii = fileName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, "_")
    .replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
```

- [ ] **Step 4: Tests pass** — `pnpm test src/lib/design-files` → PASS.

- [ ] **Step 5: Thumbnail route** — `src/app/api/design-files/[id]/thumbnail/route.ts`

```ts
import { findUsableDesignFile, getRequester } from "@/lib/design-files/server";
import { parseImageDataUrl } from "@/lib/design-files/data-url";

const notFound = () => new Response(null, { status: 404 });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  try {
    const row = await findUsableDesignFile(id, await getRequester());
    const image = row?.thumbnail ? parseImageDataUrl(row.thumbnail) : null;
    if (!image) return notFound();
    return new Response(image.bytes, {
      headers: {
        "Content-Type": image.contentType,
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("design-files: thumbnail failed:", error);
    return notFound();
  }
}
```

- [ ] **Step 6: Original-file route** — `src/app/api/design-files/[id]/route.ts`

```ts
// The original upload, for its owner only (e.g. to edit it in the
// configurator). Always a download, sandboxed, never cached: SVGs can carry
// scripts and these are customers' private files.
import { get } from "@vercel/blob";
import { DESIGN_CONTENT_TYPES } from "@/lib/cart/design-files";
import type { DesignFormat } from "@/lib/design-file/types";
import { contentDisposition } from "@/lib/design-files/data-url";
import {
  designsBlobToken,
  findUsableDesignFile,
  getRequester,
} from "@/lib/design-files/server";

const notFound = () => new Response(null, { status: 404 });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  try {
    const row = await findUsableDesignFile(id, await getRequester());
    if (!row?.uploadedAt) return notFound();
    const blob = await get(row.pathname, {
      access: "private",
      token: designsBlobToken(),
      useCache: false,
    });
    if (!blob || blob.statusCode !== 200) return notFound();
    return new Response(blob.stream, {
      headers: {
        "Content-Type":
          DESIGN_CONTENT_TYPES[row.format as DesignFormat] ??
          "application/octet-stream",
        "Content-Disposition": contentDisposition(row.fileName),
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("design-files: download failed:", error);
    return notFound();
  }
}
```

- [ ] **Step 7: Verify** — `pnpm exec tsc --noEmit && pnpm lint && pnpm test`. With the running dev server: `curl -s -o /dev/null -w "%{http_code}" localhost:3000/api/design-files/6f1c1b2e-6a0d-4d7e-9a43-0b8f0c3f8a11` → 404; same for `/thumbnail`; `…/not-a-uuid` → 404. (Positive paths are covered by the Task 7 e2e.)

- [ ] **Step 8: Commit**

```bash
git add src/lib/design-files/data-url.ts src/lib/design-files/data-url.test.ts "src/app/api/design-files/[id]/route.ts" "src/app/api/design-files/[id]/thumbnail/route.ts"
git commit -m "feat(designs): owner-checked file and thumbnail routes"
```

---

### Task 4: Cart items reference design files

**Files:**
- Modify: `src/lib/cart/types.ts`, `src/lib/cart/kinds/digital-label.ts`, `src/lib/cart/kinds/kinds.test.ts`, `src/lib/cart/ops.ts`, `src/lib/cart/ops.test.ts`, `src/lib/cart/actions.ts`, `src/components/cart/cart-line-image.tsx`, `src/components/configurator/label-texture.ts` (export `BASE_COLORS` as `MATERIAL_COLORS`), `src/components/configurator/configurator.tsx` (use `uploadDesignFile`), `src/lib/cart/design-files.ts` + test (now delete `designPathname`)
- Delete: `src/lib/cart/design-upload.ts`, `src/lib/cart/label-thumbnail.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `types.ts`: `LineImage` gains `| { kind: "label-art"; designFileId: string; shape: ShapeId; material: MaterialId; widthIn: number; heightIn: number; marginIn: number; badge: string }`; `LineDescription` gains `editable?: boolean`.
  - `digital-label.ts`: `DesignFileRef = { designFileId: string; fileName: string; format: DesignFormat }`, `LegacyDesignRef` (today's `DesignRef`), `type DesignRef = DesignFileRef | LegacyDesignRef`, `isDesignFileRef(d: DesignRef): d is DesignFileRef`, `designFileIdOf(item: Pick<CartItem,"kind"|"config">): string | null`.
  - `ops.ts`: `replaceLine(items, id, input: NewCartItem): CartItem[]`; `diffLines(...).updates` items become `{ id: string; quantity: number; kind: ItemKind; config: unknown }` and include config changes.
  - `actions.ts`: `replaceCartItem(lineId: unknown, input: unknown): Promise<CartActionResult>`; `getCart`/`mergeGuestCart` claim guest designs; add/replace/merge check design ownership.

- [ ] **Step 1: Failing tests**

In `src/lib/cart/kinds/kinds.test.ts`, add (keep existing legacy cases passing):

```ts
const fileRef = {
  designFileId: "6f1c1b2e-6a0d-4d7e-9a43-0b8f0c3f8a11",
  fileName: "logo.pdf",
  format: "pdf",
} as const;
const newLabel = { kind: "digital-label", config: { ...labelConfig, design: fileRef } } as const;

describe("digital-label with a design file", () => {
  it("accepts the new shape and strips extras", () => {
    const parsed = parseNewItem({ ...newLabel, config: { ...newLabel.config, design: { ...fileRef, thumbnail: "x" } }, quantity: 1 });
    expect(parsed?.config).toEqual(newLabel.config);
  });
  it("rejects a non-UUID design file id", () => {
    expect(parseNewItem({ ...newLabel, config: { ...newLabel.config, design: { ...fileRef, designFileId: "x" } }, quantity: 1 })).toBeNull();
  });
  it("draws the label around the stored artwork and is editable", () => {
    const d = describeItem(newLabel);
    expect(d.editable).toBe(true);
    expect(d.image).toEqual({
      kind: "label-art",
      designFileId: fileRef.designFileId,
      shape: labelConfig.shape,
      material: labelConfig.material,
      widthIn: labelConfig.widthIn,
      heightIn: labelConfig.heightIn,
      marginIn: labelConfig.marginIn,
      badge: "PDF",
    });
  });
  it("legacy items are not editable", () => {
    expect(describeItem(label).editable).toBeFalsy();
  });
});
```

(`labelConfig` and `label` are the existing legacy fixtures in that file.)

In `src/lib/cart/ops.test.ts`, add:

```ts
describe("replaceLine", () => {
  it("keeps id, position, addedAt and quantity; swaps kind and config", () => {
    const items = [line("a", sheet()), line("b", label()), line("c", sheet(1))];
    items[1] = { ...items[1], quantity: 3 };
    const next = replaceLine(items, "b", { ...label(), config: { ...(label().config as object), widthIn: 4 } });
    expect(next.map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(next[1].quantity).toBe(3);
    expect(next[1].addedAt).toBe(items[1].addedAt);
    expect((next[1].config as { widthIn: number }).widthIn).toBe(4);
  });
  it("leaves the list alone when the id is unknown", () => {
    const items = [line("a", sheet())];
    expect(replaceLine(items, "zz", label())).toEqual(items);
  });
});
```

And change the existing `diffLines` expectation's `updates` to `[{ id: "a", quantity: 4, kind: "catalog", config: before[0].config }]`, plus add:

```ts
  it("reports config changes as updates", () => {
    const before = [line("a", label())];
    const after = [{ ...before[0], config: { ...(before[0].config as object), widthIn: 4 } }];
    expect(diffLines(before, after).updates).toEqual([
      { id: "a", quantity: 1, kind: "digital-label", config: after[0].config },
    ]);
  });
```

Import `replaceLine` in the test.

- [ ] **Step 2: Run to verify failures** — `pnpm test src/lib/cart` → the new tests FAIL.

- [ ] **Step 3: Types** — in `src/lib/cart/types.ts` add to `LineImage` the `label-art` member (import `MaterialId` type) and add `editable?: boolean` to `LineDescription` with the comment `/** The configurator can reopen this line ("Editar"). */`.

- [ ] **Step 4: `digital-label.ts`**

Replace `DesignRef`/`designSchema` with:

```ts
/** A design_file row (new items). fileName/format avoid a lookup for the line text. */
export interface DesignFileRef {
  designFileId: string;
  fileName: string;
  format: DesignFormat;
}

/** Items added before design_file existed: the blob pathname and an inline thumbnail. */
export interface LegacyDesignRef {
  pathname: string;
  fileName: string;
  format: DesignFormat;
  sizeBytes: number;
  widthPx?: number;
  heightPx?: number;
  thumbnail?: string;
}

export type DesignRef = DesignFileRef | LegacyDesignRef;

export function isDesignFileRef(design: DesignRef): design is DesignFileRef {
  return "designFileId" in design;
}

const formatSchema = z.enum(["pdf", "ai", "png", "jpg", "svg", "cdr"] satisfies DesignFormat[]);

const designFileRefSchema = z.object({
  designFileId: z.uuid(),
  fileName: z.string().min(1).max(255),
  format: formatSchema,
});

const legacyDesignSchema = z.object({
  pathname: z.string().max(500).refine(isDesignPathname),
  fileName: z.string().min(1).max(255),
  format: formatSchema,
  sizeBytes: z.number().int().positive().max(MAX_FILE_BYTES),
  widthPx: z.number().int().positive().optional(),
  heightPx: z.number().int().positive().optional(),
  thumbnail: z
    .string()
    .regex(/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/)
    .max(MAX_THUMBNAIL_CHARS)
    .optional(),
});

const designSchema = z.union([designFileRefSchema, legacyDesignSchema]);
```

In `describe`, compute the image:

```ts
    const image: LineImage = isDesignFileRef(design)
      ? {
          kind: "label-art",
          designFileId: design.designFileId,
          shape: config.shape,
          material: config.material,
          widthIn: config.widthIn,
          heightIn: config.heightIn,
          marginIn: config.marginIn,
          badge: design.format.toUpperCase(),
        }
      : design.thumbnail
        ? { kind: "thumbnail", src: design.thumbnail }
        : { kind: "label-shape", shape: config.shape, widthIn: config.widthIn, heightIn: config.heightIn, badge: design.format.toUpperCase() };
```

and return `{ title, image, details, editable: isDesignFileRef(design) }` (details unchanged). Also export:

```ts
/** The design file a cart item uses, for server ownership checks. */
export function designFileIdOf(item: { kind: string; config: unknown }): string | null {
  if (item.kind !== "digital-label") return null;
  const design = (item.config as { design?: DesignRef }).design;
  return design && isDesignFileRef(design) ? design.designFileId : null;
}
```

Note `z.union` returns the first matching member, and `z.object` strips unknown keys, so an object with both `designFileId` and `pathname` parses as the new shape.

- [ ] **Step 5: `ops.ts`** — add:

```ts
/** Swaps a line's product (kind + config) in place; id, position, addedAt and quantity stay. */
export function replaceLine(
  items: CartItem[],
  id: string,
  input: NewCartItem,
): CartItem[] {
  return items.map((item) =>
    item.id === id ? { ...item, kind: input.kind, config: input.config } : item,
  );
}
```

and change `diffLines` so updates are emitted when quantity **or** the serialized `kind`/`config` differ:

```ts
    updates: after
      .filter((item) => {
        const old = beforeById.get(item.id);
        return (
          old !== undefined &&
          (old.quantity !== item.quantity ||
            old.kind !== item.kind ||
            JSON.stringify(old.config) !== JSON.stringify(item.config))
        );
      })
      .map(({ id, quantity, kind, config }) => ({ id, quantity, kind, config })),
```

- [ ] **Step 6: `actions.ts`**

- In `save`, updates now `set({ quantity, kind, config })`.
- Change `mutate` to also hand the change function a `Requester` and to claim guest designs on load when asked. Concretely:

```ts
async function mutate(
  change: (items: CartItem[], who: Requester) => Promise<ChangeResult> | ChangeResult,
  options: { claimGuestDesigns?: boolean } = {},
): Promise<CartActionResult> {
  const who = await getRequester();
  if (!who.userId) return { ok: false, error: "unauthorized" };
  try {
    if (options.claimGuestDesigns) {
      await claimGuestDesignFiles(who.userId, who.guestId);
    }
    const before = await load(who.userId);
    const result = await change(before, who);
    if (!result.ok) return result;
    await save(who.userId, before, result.items);
    return { ok: true, items: result.items };
  } catch (error) {
    unstable_rethrow(error);
    console.error("cart: could not update the cart:", error);
    return { ok: false, error: "server" };
  }
}
```

(`type ChangeResult = { ok: true; items: CartItem[] } | { ok: false; error: CartError }`; import `getRequester`, `claimGuestDesignFiles`, `usableDesignFileIds` from `@/lib/design-files/server`, `designFileIdOf` from `./kinds/digital-label`. `getRequester` already reads the session, so `getSession` is no longer imported here.)

- A helper:

```ts
/** Whether every item's design file (if any) may be used by `who`. */
async function designsUsable(items: { kind: string; config: unknown }[], who: Requester) {
  const ids = items.map(designFileIdOf).filter((id): id is string => id !== null);
  const usable = await usableDesignFileIds(ids, who);
  return (item: { kind: string; config: unknown }) => {
    const id = designFileIdOf(item);
    return id === null || usable.has(id);
  };
}
```

- `getCart` → `mutate((items) => ({ ok: true, items }), { claimGuestDesigns: true })`.
- `addCartItem`: after parsing, `mutate(async (items, who) => (await designsUsable([item], who))(item) ? addLine(items, item, maker) : { ok: false, error: "invalid" })`.
- `mergeGuestCart`: `mutate(async (items, who) => { const ok = await designsUsable(incoming, who); return { ok: true, items: mergeLines(items, incoming.filter(ok), make).items }; }, { claimGuestDesigns: true })` — claiming runs before the check, so the guest's own uploads pass.
- New:

```ts
export async function replaceCartItem(
  lineId: unknown,
  input: unknown,
): Promise<CartActionResult> {
  const item = parseNewItem(input);
  if (typeof lineId !== "string" || !item) return { ok: false, error: "invalid" };
  return mutate(async (items, who) => {
    if (!items.some((line) => line.id === lineId)) return { ok: false, error: "invalid" };
    if (!(await designsUsable([item], who))(item)) return { ok: false, error: "invalid" };
    return { ok: true, items: replaceLine(items, lineId, item) };
  });
}
```

- [ ] **Step 7: `cart-line-image.tsx`** — export `BASE_COLORS` from `label-texture.ts` as `MATERIAL_COLORS` (rename at its definition; update its use there) and add a `label-art` branch:

```tsx
function LabelArt({ image }: { image: Extract<LineImage, { kind: "label-art" }> }) {
  const clipId = `art-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [failed, setFailed] = useState(false);
  const { widthIn: w, heightIn: h, marginIn: m } = image;
  const box = artBox(w, h, m);
  const pad = 0.02 * Math.max(w, h);
  return (
    <svg viewBox={`${-pad} ${-pad} ${w + 2 * pad} ${h + 2 * pad}`} className="size-full">
      <defs>
        <clipPath id={clipId}>
          <path d={artPath(image.shape, w, h, m)} />
        </clipPath>
      </defs>
      <path
        d={shapePath(image.shape, w, h)}
        fill={MATERIAL_COLORS[image.material]}
        className="stroke-border"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
      {failed ? (
        <text x={w / 2} y={h / 2} textAnchor="middle" dominantBaseline="central" className="fill-muted-foreground font-semibold" style={{ fontSize: Math.min(w, h) * 0.3 }}>
          {image.badge}
        </text>
      ) : (
        <image
          href={`/api/design-files/${image.designFileId}/thumbnail`}
          x={box.x}
          y={box.y}
          width={box.w}
          height={box.h}
          preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${clipId})`}
          onError={() => setFailed(true)}
        />
      )}
    </svg>
  );
}
```

Add `"use client"` to the file if not present (it now uses hooks), import `useId`, `useState`, `artBox`, `artPath`, `MATERIAL_COLORS`, and route `image.kind === "label-art"` to `<LabelArt image={image} />` in `Picture`. A 404 (no thumbnail, e.g. `.cdr`) triggers `onError`, which shows the shape with the badge.

- [ ] **Step 8: Configurator writes the new shape**

In `src/components/configurator/configurator.tsx` `addToCart`: replace the `Promise.all([uploadDesign(...), makeLabelThumbnail(...)])` block and the `DesignRef` construction with:

```ts
      const designFileId = await uploadDesignFile(file, asset, (pct) =>
        setBusyLabel(`Subiendo diseño… ${Math.round(pct)}%`),
      );
      const design: DesignFileRef = {
        designFileId,
        fileName: asset.fileName,
        format: asset.format,
      };
```

Update imports (`uploadDesignFile` from `@/lib/design-files/upload`, `DesignFileRef` type). Then delete `src/lib/cart/design-upload.ts` and `src/lib/cart/label-thumbnail.ts`, and delete `designPathname` (+ `MAX_NAME`) from `src/lib/cart/design-files.ts` and its tests from `design-files.test.ts` (keep `isDesignPathname` tests and add the `designs/<uuid>.pdf` case). `grep -rn "designPathname\|design-upload\|label-thumbnail\|makeLabelThumbnail" src e2e` must return nothing.

- [ ] **Step 9: Verify**

Run: `pnpm test && pnpm exec tsc --noEmit && pnpm lint && pnpm test:e2e` (whole e2e suite; reuses the running dev server — do not restart it).

Manual (throwaway Playwright spec under `e2e/`, deleted after, never committed): as a guest on `/etiquetas-digitales`, upload a generated PDF (`e2e/fixtures/make-pdf.ts`), click the visible "Agregar al carrito", open `/carrito`: the line's image is an SVG containing an `<image>` whose `href` is `/api/design-files/<uuid>/thumbnail`, and fetching that URL in the same page returns 200 with `image/webp` (or png). In a **new browser context**, fetching the same thumbnail URL and `/api/design-files/<uuid>` returns 404. Save a screenshot of the cart to the scratchpad and report its path.

- [ ] **Step 10: Commit**

```bash
git add src/lib/cart/types.ts src/lib/cart/kinds/digital-label.ts src/lib/cart/kinds/kinds.test.ts src/lib/cart/ops.ts src/lib/cart/ops.test.ts src/lib/cart/actions.ts src/components/cart/cart-line-image.tsx src/components/configurator/label-texture.ts src/components/configurator/configurator.tsx src/lib/cart/design-files.ts src/lib/cart/design-files.test.ts src/lib/cart/design-upload.ts src/lib/cart/label-thumbnail.ts
git commit -m "feat(cart): items reference owned design files"
```

---

### Task 5: `replace` in the cart provider and "Editar" in the cart

**Files:**
- Modify: `src/components/cart/cart-provider.tsx`, `src/components/cart/cart-view.tsx`

**Interfaces:**
- Consumes: Task 4 `replaceLine`, `replaceCartItem`, `LineDescription.editable`.
- Produces: `useCart().replace(lineId: string, input: NewCartItem): Promise<CartOpResult>`; "Editar" link `/etiquetas-digitales?editar=<lineId>` (accessible name "Editar").

- [ ] **Step 1: Provider** — add `replace` alongside `add`/`setQuantity`/`remove`, following their exact patterns:
  - not ready → `{ ok: false, message: CART_MESSAGES.loading }`;
  - guest: `const item = parseNewItem(input)`; invalid → `CART_MESSAGES.invalid`; `const current = parseStoredCart(readGuestCartRaw())`; unknown line → `CART_MESSAGES.invalid`; `writeGuestCart(replaceLine(current, lineId, item))` (a `false` return → `CART_MESSAGES.storageFull`);
  - signed in: `runAccount((items) => replaceLine(items, lineId, input), () => replaceCartItem(lineId, input))`.
  Add `replace` to `CartContextValue`, the `useMemo` value and its deps.

- [ ] **Step 2: Cart view** — in the line's controls row, before "Quitar", render for `description.editable`:

```tsx
{description.editable ? (
  <Link
    href={`/etiquetas-digitales?editar=${item.id}`}
    className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-muted-foreground")}
  >
    <PencilIcon aria-hidden />
    Editar
  </Link>
) : null}
```

(import `PencilIcon` from `lucide-react`, `cn` from `@/lib/utils`). Keep the row from overflowing at 390 px (`flex-wrap` on the controls group if needed).

- [ ] **Step 3: Verify** — `pnpm exec tsc --noEmit && pnpm lint && pnpm test && pnpm test:e2e`. Manual (throwaway spec, deleted): seed localStorage with a new-shape digital-label line (any UUID `designFileId`) and a legacy one; `/carrito` shows "Editar" only on the new-shape line, its href is `/etiquetas-digitales?editar=<that id>`, no horizontal scroll at 390 px.

- [ ] **Step 4: Commit**

```bash
git add src/components/cart/cart-provider.tsx src/components/cart/cart-view.tsx
git commit -m "feat(cart): replace lines and link custom labels to Editar"
```

---

### Task 6: Configurator edit mode

**Files:**
- Modify: `src/app/etiquetas-digitales/page.tsx`, `src/lib/configurator/state.ts` (+ `state.test.ts`), `src/components/configurator/use-configurator.ts`, `src/components/configurator/configurator.tsx`, `src/components/configurator/price-summary.tsx`
- Create: `src/components/configurator/use-edit-line.ts`

**Interfaces:**
- Consumes: Task 5 `useCart().replace`, `items`, `status`; Task 2 `uploadDesignFile`; `checkFile`, `loadDesign`; `isDesignFileRef`, `DigitalLabelConfig`.
- Produces: page passes `editLineId?: string` to `Configurator`; reducer action `{ type: "restore"; config: LabelConfig; asset: DesignAsset }`; `useConfigurator(...).restore(config: LabelConfig, file: File, asset: DesignAsset): void`; `useEditLine(editLineId, restore)` → `EditState = { status: "off" } | { status: "loading" } | { status: "missing" } | { status: "ready"; lineId: string; designFileId: string; file: File }`; `PriceSummary` gains `actionLabel?: string`.

- [ ] **Step 1: Reducer test (failing)** — `src/lib/configurator/state.test.ts`:

```ts
it("restore sets config and asset exactly, without refitting the size", () => {
  const asset = { kind: "image", fileName: "a.png", format: "png", src: "blob:x", widthPx: 100, heightPx: 400 } as const;
  const config = { ...initialState.config, widthIn: 3, heightIn: 2, shape: "oval" as const };
  const next = configuratorReducer({ ...initialState, fileError: "too-large", loadingFile: true }, { type: "restore", config, asset });
  expect(next.config).toEqual(config);
  expect(next.asset).toBe(asset);
  expect(next.fileError).toBeNull();
  expect(next.loadingFile).toBe(false);
});
```

Run `pnpm test src/lib/configurator/state` → FAIL.

- [ ] **Step 2: Reducer** — add `| { type: "restore"; config: LabelConfig; asset: DesignAsset }` to `ConfiguratorAction` and:

```ts
    case "restore":
      // Reopening a cart line: keep its saved size (unlike assetLoaded,
      // which fits the size to the artwork).
      return { ...state, config: action.config, asset: action.asset, fileError: null, loadingFile: false };
```

Run the test → PASS.

- [ ] **Step 3: `useConfigurator.restore`** — in `use-configurator.ts` add:

```ts
  const restore = useCallback(
    (config: LabelConfig, restoredFile: File, asset: DesignAsset) => {
      latestUpload.current++; // cancel any in-flight load
      dispatch({ type: "restore", config, asset });
      setFile(restoredFile);
    },
    [],
  );
```

and return it.

- [ ] **Step 4: `use-edit-line.ts`**

```ts
"use client";

import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-provider";
import {
  isDesignFileRef,
  type DigitalLabelConfig,
} from "@/lib/cart/kinds/digital-label";
import type { LabelConfig } from "@/lib/configurator/types";
import { checkFile } from "@/lib/design-file/check-file";
import { loadDesign } from "@/lib/design-file/load-design";
import type { DesignAsset } from "@/lib/design-file/types";

export type EditState =
  | { status: "off" }
  | { status: "loading" }
  | { status: "missing" }
  | { status: "ready"; lineId: string; designFileId: string; file: File };

/** Loads a cart line (and its original file) into the configurator, once. */
export function useEditLine(
  editLineId: string | undefined,
  restore: (config: LabelConfig, file: File, asset: DesignAsset) => void,
): EditState {
  const { items, status } = useCart();
  const [state, setState] = useState<EditState>(
    editLineId ? { status: "loading" } : { status: "off" },
  );
  const started = useRef(false);

  useEffect(() => {
    if (!editLineId || status !== "ready" || started.current) return;
    started.current = true;
    const item = items.find((i) => i.id === editLineId);
    const config = item?.kind === "digital-label" ? (item.config as DigitalLabelConfig) : null;
    if (!config || !isDesignFileRef(config.design)) {
      setState({ status: "missing" });
      return;
    }
    const { design, ...labelConfig } = config;
    void (async () => {
      try {
        const response = await fetch(`/api/design-files/${design.designFileId}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const file = new File([await response.blob()], design.fileName, {
          type: response.headers.get("Content-Type") ?? "",
        });
        const check = checkFile(file.name, file.size);
        if (!check.ok) throw new Error(check.error);
        const asset = await loadDesign(file, check.format);
        restore(labelConfig, file, asset);
        setState({ status: "ready", lineId: editLineId, designFileId: design.designFileId, file });
      } catch {
        setState({ status: "missing" });
      }
    })();
  }, [editLineId, status, items, restore]);

  return state;
}
```

(If the React lint rules object to `setState` in the effect's synchronous branch, move the `missing` decision into the async IIFE or derive it; keep behaviour.)

- [ ] **Step 5: Page passes the param** — `src/app/etiquetas-digitales/page.tsx`: accept `{ searchParams }: { searchParams: Promise<{ editar?: string | string[] }> }`, read `const { editar } = await searchParams`, and pass `editLineId={typeof editar === "string" ? editar : undefined}` to `<Configurator>`. Add `editLineId?: string` to `ConfiguratorProps`.

- [ ] **Step 6: Configurator edit mode** — in `configurator.tsx`:
  - `const { state, dispatch, uploadFile, quote, file, restore } = useConfigurator(...)`; `const edit = useEditLine(editLineId, restore)`; `const { add, replace, items, status } = useCart()`; `const router = useRouter()`.
  - Busy while loading: treat `edit.status === "loading"` like `busyLabel` for locking the options fieldset and disabling the button (`busyLabel ?? (edit.status === "loading" ? "Cargando tu diseño…" : null)` as the effective busy label).
  - Above the options (inside the right column, before `OptionsPanel`), render:
    - `loading`: `<p role="status" className="text-muted-foreground text-sm">Cargando tu diseño…</p>`
    - `ready`: a bar `<div className="bg-muted/50 flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"><span>Editando un producto de tu carrito</span><Link href="/carrito" className="font-medium underline underline-offset-4">Cancelar</Link></div>`
    - `missing`: `<div role="status" className="rounded-lg border px-3 py-2 text-sm">No encontramos este diseño en tu carrito. <Link href="/etiquetas-digitales" className="font-medium underline underline-offset-4">Empezar un diseño nuevo</Link></div>`
  - In `addToCart`, when `edit.status === "ready"`: skip the cart-full check; reuse the file when unchanged:

```ts
      const designFileId =
        edit.status === "ready" && file === edit.file
          ? edit.designFileId
          : await uploadDesignFile(file, asset, (pct) =>
              setBusyLabel(`Subiendo diseño… ${Math.round(pct)}%`),
            );
      const input = {
        kind: "digital-label" as const,
        config: { ...state.config, design: { designFileId, fileName: asset.fileName, format: asset.format } },
        quantity: 1,
      };
      const result =
        edit.status === "ready" ? await replace(edit.lineId, input) : await add(input);
      if (result.ok && edit.status === "ready") {
        router.push("/carrito");
        return;
      }
```

    (keep the existing feedback handling for the add path and for errors).
  - Pass `actionLabel={edit.status === "ready" ? "Actualizar carrito" : undefined}` to both `PriceSummary`s.
- `price-summary.tsx`: add `actionLabel?: string` and render `{busyLabel ?? actionLabel ?? "Agregar al carrito"}`.

- [ ] **Step 7: Verify** — `pnpm test && pnpm exec tsc --noEmit && pnpm lint && pnpm test:e2e`.

- [ ] **Step 8: Commit**

```bash
git add src/app/etiquetas-digitales/page.tsx src/lib/configurator/state.ts src/lib/configurator/state.test.ts src/components/configurator/use-configurator.ts src/components/configurator/use-edit-line.ts src/components/configurator/configurator.tsx src/components/configurator/price-summary.tsx
git commit -m "feat(configurator): edit a cart line in place"
```

---

### Task 7: End-to-end test and docs

**Files:**
- Create: `e2e/design-editing.spec.ts`
- Modify: `CLAUDE.md`

- [ ] **Step 1: e2e** — `e2e/design-editing.spec.ts` (real uploads to the staging store; skipped in CI, which has no Blob token):

```ts
import { expect, test } from "@playwright/test";
import { makePdf } from "./fixtures/make-pdf";

test.skip(!!process.env.CI, "Uploads need the staging Blob token (local only).");

test("a guest edits a custom label from the cart", async ({ page, browser }) => {
  await page.goto("/etiquetas-digitales");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "editar.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(288, 288),
  });
  await expect(page.getByTestId("file-card").getByText("editar.pdf")).toBeVisible();
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  await expect(page.getByText("Agregado al carrito.").filter({ visible: true })).toBeVisible({ timeout: 30_000 });

  await page.goto("/carrito");
  const line = page.getByTestId("cart-line");
  await expect(line).toHaveCount(1);
  const thumb = line.locator("image").first();
  const href = await thumb.getAttribute("href");
  expect(href).toMatch(/^\/api\/design-files\/[0-9a-f-]{36}\/thumbnail$/);
  const fileUrl = href!.replace(/\/thumbnail$/, "");

  await line.getByRole("link", { name: "Editar" }).click();
  await expect(page.getByText("Editando un producto de tu carrito")).toBeVisible({ timeout: 30_000 });
  const width = page.getByLabel("Ancho (in)");
  await width.fill("2");
  await width.press("Enter");
  await page.getByRole("button", { name: "Actualizar carrito" }).filter({ visible: true }).click();

  await expect(page).toHaveURL(/\/carrito$/, { timeout: 30_000 });
  await expect(page.getByTestId("cart-line")).toHaveCount(1);
  await expect(page.getByTestId("cart-line")).toContainText("2 in ×");

  // Another browser (no cookie, no session) can't fetch the file.
  const other = await browser.newContext();
  const stranger = await other.request.get(`http://localhost:3000${fileUrl}`);
  expect(stranger.status()).toBe(404);
  const strangerThumb = await other.request.get(`http://localhost:3000${href}`);
  expect(strangerThumb.status()).toBe(404);
  await other.close();
});
```

If labels/test ids differ (e.g. the width input's label, the size text format "2 in × 2 in"), adjust the selectors to the real UI without weakening what is checked, and say so in the report.

Run: `pnpm test:e2e e2e/design-editing.spec.ts` → PASS; then the whole suite.

- [ ] **Step 2: Docs** — in `CLAUDE.md`, following its structure: add `design_file` (owner = user or `ey_guest` cookie; only the owner can fetch `/api/design-files/[id]` and its `/thumbnail`; uploads go prepare → upload → finish; designs move to the account on the first cart load after sign-in), cart items referencing `designFileId` (legacy inline-pathname items still render, not editable), editing via `/etiquetas-digitales?editar=<lineId>`, and the new paths in the repo layout (`src/lib/design-files/`, `src/app/api/design-files/`). Remove mentions of `label-thumbnail`/`design-upload` if present.

- [ ] **Step 3: Verify and commit** — `pnpm exec prettier --check CLAUDE.md e2e/design-editing.spec.ts && pnpm lint`.

```bash
git add e2e/design-editing.spec.ts CLAUDE.md
git commit -m "test(designs): guest edits a label from the cart; docs"
```

---

## Manual verification after all tasks (with the user)

1. Guest: add a custom label → cart shows the label shape with the artwork → "Editar" → change shape and quantity → "Actualizar carrito" → same line updated.
2. Sign in with that cart → line still there with its picture → on another device, "Editar" loads the design.
3. Open the cart thumbnail URL in a private window → 404.
4. A legacy line (added before this change) still shows its picture and has no "Editar".
