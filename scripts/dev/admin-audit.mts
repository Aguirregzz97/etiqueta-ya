// Dev check for the admin pages (local only, staging database): seeds a
// few orders in every stage, opens each admin page as an owner at desktop
// and phone width, saves a screenshot and Impeccable's detector findings
// for each, prints a one-line summary per finding, then deletes the seeded
// rows. Needs `pnpm dev` running and `.env.local`.
//
//   pnpm exec tsx scripts/dev/admin-audit.mts <out-dir> [--dark] [page-name ...]
//
// The detector is the installed Impeccable plugin's (newest version), or
// IMPECCABLE_BIN when set.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { chromium } from "@playwright/test";
import { neon } from "@neondatabase/serverless";
import {
  cleanup,
  seedPaidOrder,
  seedShipment,
  setStage,
  signInAs,
} from "../../e2e/fixtures/db";

// Flags anywhere; the first other argument is the folder, the rest pages.
const args = process.argv.slice(2);
const dark = args.includes("--dark");
const [out, ...pageNames] = args.filter((a) => !a.startsWith("--"));
const only = new Set(pageNames);
if (!out)
  throw new Error("usage: admin-audit.mts <out-dir> [--dark] [page ...]");

/** The newest installed Impeccable's CLI (versions sorted numerically). */
function findImpeccable(): string {
  if (process.env.IMPECCABLE_BIN) return process.env.IMPECCABLE_BIN;
  const base = `${homedir()}/.claude/plugins/cache/impeccable/impeccable`;
  const versions = existsSync(base)
    ? readdirSync(base).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true }),
      )
    : [];
  const bin = versions.length
    ? `${base}/${versions.at(-1)}/skills/impeccable/scripts/impeccable`
    : "";
  if (!bin || !existsSync(bin))
    throw new Error(
      "Impeccable's CLI not found: install the plugin or set IMPECCABLE_BIN.",
    );
  return bin;
}
const IMPECCABLE = findImpeccable();
mkdirSync(out, { recursive: true });
const BASE = "http://localhost:3000";
const db = neon(process.env.DATABASE_URL!);
const created = { userIds: [] as string[], orderIds: [] as string[] };
const billing = JSON.stringify({
  rfc: "EKU9003173C9",
  legalName: "ESCUELA KEMPER URGATE",
  zip: "42501",
  taxSystem: "601",
  cfdiUse: "G03",
  email: "",
});

const browser = await chromium.launch({
  args: ["--remote-debugging-port=9333"],
});
try {
  // A real custom label line: the print block shows its facts and files.
  const digitalLine = {
    kind: "digital-label",
    title: "Etiquetas personalizadas",
    config: {
      material: "satin-gloss",
      laminate: "none",
      shape: "rounded",
      widthIn: 3,
      heightIn: 2,
      unit: "in",
      labels: 500,
      design: {
        designFileId: randomUUID(),
        fileName: "logo.pdf",
        format: "pdf",
      },
    },
  };
  const make = async (stage: string, ship = false, label = false) => {
    const o = await seedPaidOrder({
      shipping: ship ? { postalCode: "64000" } : undefined,
      line: digitalLine,
    });
    created.orderIds.push(o.orderId);
    if (stage !== "new") await setStage(o.orderId, stage);
    if (label)
      await seedShipment(o.orderId, { trackingNumber: `AUD-${o.number}` });
    return o;
  };
  const fresh = await make("new");
  await make("new", true);
  await make("in_production");
  const tracked = await make("in_production", true, true);
  await make("ready");
  await make("ready", true, true);
  const delivered = await make("delivered");
  await db`update "order" set billing = ${billing}::jsonb where id = ${delivered.orderId}`;
  await db`insert into order_event (id, order_id, kind, stage, created_at)
    values (${randomUUID()}, ${delivered.orderId}, 'advance', 'delivered', now() - interval '1 day')`;
  const refunded = await make("refunded");
  void refunded;

  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: dark ? "dark" : "light",
  });
  created.userIds.push((await signInAs(ctx, "owner")).userId);
  const page = await ctx.newPage();
  const pages: [string, string][] = [
    ["pedidos", "/admin/pedidos"],
    ["pedidos-entregados", "/admin/pedidos?etapa=delivered"],
    ["pedidos-reembolsados", "/admin/pedidos?etapa=refunded"],
    ["pedido-new", `/admin/pedidos/${fresh.orderId}`],
    ["pedido-tracked", `/admin/pedidos/${tracked.orderId}`],
    ["recolecciones", "/admin/recolecciones"],
    ["facturacion", "/admin/facturacion"],
    ["ajustes", "/admin/ajustes"],
  ];
  for (const [name, path] of pages) {
    if (only.size > 0 && !only.has(name)) continue;
    for (const [w, h] of [
      [1440, 1000],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
      const shot = `${out}/${name}-${w}${dark ? "-dark" : ""}`;
      await page.screenshot({ path: `${shot}.png`, fullPage: true });
      let findings: {
        antipattern: string;
        severity: string;
        snippet?: string;
      }[] = [];
      try {
        const json = execFileSync(
          IMPECCABLE,
          ["detect", "--cdp", "9333", "--target", path.split("?")[0], "--json"],
          { encoding: "utf8", timeout: 120_000 },
        );
        findings = JSON.parse(json);
      } catch (error) {
        const e = error as { stdout?: string; message: string };
        try {
          findings = JSON.parse(e.stdout ?? "[]");
        } catch {
          console.log(
            `${name}-${w}: detector failed: ${e.message.slice(0, 120)}`,
          );
        }
      }
      writeFileSync(`${shot}.json`, JSON.stringify(findings, null, 1));
      for (const f of findings)
        console.log(
          `${name}-${w} | ${f.antipattern} ${f.severity} | ${(f.snippet ?? "").slice(0, 110)}`,
        );
    }
  }
} finally {
  await browser.close();
  await cleanup(created);
  console.log(`done: seeded rows deleted (${created.orderIds.length} orders)`);
}
