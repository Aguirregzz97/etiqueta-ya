import { expect, test, type Page } from "@playwright/test";
import { LASER_FORMAT_IDS } from "../src/lib/laser/formats";

async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

const cartLink = (page: Page) =>
  page.getByRole("banner").getByRole("link", { name: "Carrito" });

test("a guest adds a product and manages it in the cart", async ({ page }) => {
  await open(page, "/hojas-laser");
  await expect(cartLink(page)).toBeVisible();

  const add = page.getByRole("button", { name: "Agregar al carrito" });
  await add.click();
  await expect(page.getByText("Agregado al carrito.")).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveText("1");
  await add.click();
  await expect(page.getByTestId("cart-count")).toHaveText("2");

  await page.getByRole("link", { name: "Ver carrito" }).click();
  await expect(page).toHaveURL(/\/carrito$/);
  const line = page.getByTestId("cart-line");
  await expect(line).toHaveCount(1);
  await expect(line).toContainText("Hojas de etiquetas para tu impresora");
  await expect(line).not.toContainText("Precio por confirmar");
  await expect(line.getByTestId("line-quantity")).toHaveText("2");

  await line.getByRole("button", { name: "Restar uno" }).click();
  await expect(line.getByTestId("line-quantity")).toHaveText("1");
  await expect(page.getByTestId("cart-count")).toHaveText("1");

  await line.getByRole("button", { name: "Quitar" }).click();
  await expect(page.getByText("Tu carrito está vacío.")).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveCount(0);
});

test("different variants are separate lines and survive a reload", async ({
  page,
}) => {
  await open(page, "/hojas-laser");
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  await expect(page.getByTestId("cart-count")).toHaveText("1");
  // Pick another format (second variant chip), then add it.
  const chips = page.getByRole("group").first().getByRole("button");
  await chips.nth(1).click();
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  await expect(page.getByTestId("cart-count")).toHaveText("2");

  await open(page, "/carrito");
  await expect(page.getByTestId("cart-line")).toHaveCount(2);
  await page.reload();
  await expect(page.getByTestId("cart-line")).toHaveCount(2);
});

test("public pages don't send the browser private settings", async ({
  request,
}) => {
  const read = async (path: string) => {
    const response = await request.get(path);
    expect(response.ok(), path).toBe(true);
    return response.text();
  };
  // `pnpm dev` with ENV=local sends the real costs, for "Desglose de costos".
  const costsShown = (await read("/hojas-laser")).includes(
    "Desglose de costos",
  );
  // Each page, and the priced sections it must send (home and Tienda draw
  // their prices on the server).
  const pages: [string, string[]][] = [
    ["/", []],
    ["/carrito", ["laser", "hojasLaser"]],
    ["/tienda", []],
    ["/hojas-laser", ["hojasLaser"]],
    ["/etiquetas-en-hoja", ["laser"]],
    ["/etiquetas-para-productos", []],
  ];
  for (const [path, expected] of pages) {
    const html = await read(path);
    // Order emails, the sender's address and the invoice keys.
    for (const field of ["notifyEmails", "originPostalCode", "globalFrom"]) {
      expect(html.includes(field), `${path} sends ${field}`).toBe(false);
    }
    // Laser and blank-sheet margins are already inside the price they send
    // (the digital section still has its own, for the live price).
    if (costsShown) continue;
    const sent = html.replaceAll("\\", "");
    for (const section of ["laser", "hojasLaser"]) {
      const found = [
        ...sent.matchAll(new RegExp(`"${section}":\\{("[^{}]*)`, "g")),
      ].map(([, fields]) => fields);
      // None where expected means the data changed shape: update this test.
      if (expected.includes(section)) {
        expect(found.length, `${path} sends ${section}`).toBeGreaterThan(0);
      }
      for (const fields of found) {
        for (const rate of ["utilidad", "comision"]) {
          expect(fields, `${path}: ${section}`).toMatch(
            new RegExp(`"${rate}":0(?![.\\d])`),
          );
        }
      }
    }
  }
});

test("an empty cart offers the catalog", async ({ page }) => {
  await open(page, "/carrito");
  await expect(page.getByText("Tu carrito está vacío.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver productos" })).toBeVisible();
});

/**
 * Today's blank-sheet pack (an Ajustes setting) and its price, as the
 * product page shows them, so tests don't assume a size.
 */
async function sheetPack(page: Page) {
  await open(page, "/hojas-laser");
  const box = page.getByTestId("product-price").locator("..");
  await expect(box).toContainText(/Paquete de [\d,]+ hojas/);
  const text = await box.innerText();
  const num = (s: string) => Number(s.replace(/,/g, ""));
  return {
    sheets: num(text.match(/Paquete de ([\d,]+) hojas/)![1]),
    priceMxn: num(text.match(/\$([\d,]+\.\d{2})/)![1]),
  };
}

const MAX_CHECKOUT_MXN = 999_999.99;

test("an order above Stripe's maximum asks the customer to contact us", async ({
  page,
}) => {
  // Every blank-sheet format at the maximum quantity, in today's pack (an
  // older pack size would make the lines unavailable, with no total).
  const pack = await sheetPack(page);
  // Fail loudly rather than skip: a silent skip would stop testing the notice.
  expect(
    pack.priceMxn * 999 * LASER_FORMAT_IDS.length,
    "Today's pack price can't reach Stripe's maximum with 999 of each format: raise the cart in this test",
  ).toBeGreaterThan(MAX_CHECKOUT_MXN);
  const items = LASER_FORMAT_IDS.map((variantId) => ({
    id: `big-${variantId}`,
    kind: "catalog",
    config: { slug: "hojas-laser", variantId, packSheets: pack.sheets },
    quantity: 999,
    addedAt: "2026-12-01T00:00:00.000Z",
  }));
  await page.addInitScript((raw) => {
    localStorage.setItem("etiquetaya:cart:v1", raw);
  }, JSON.stringify(items));
  await open(page, "/carrito");
  await expect(page.getByTestId("cart-line")).toHaveCount(
    LASER_FORMAT_IDS.length,
  );
  const notice = page.getByTestId("large-order");
  if (await page.getByText("Finalizar compra · Próximamente").isVisible()) {
    // No Stripe key here: checkout is off, so the notice never shows.
    await expect(notice).toHaveCount(0);
    return;
  }
  await expect(notice).toContainText("$999,999.99");
  await expect(page.getByRole("button", { name: /^Pagar/ })).toHaveCount(0);
});

test("shipping is priced with the address when paying; the choice survives a reload", async ({
  page,
}) => {
  await open(page, "/hojas-laser");
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  await expect(page.getByTestId("cart-count")).toHaveText("1");
  await open(page, "/carrito");

  const total = page.getByTestId("cart-subtotal");
  const pickupTotal = await total.textContent();

  await page.getByRole("radio", { name: /Envío a domicilio/ }).check();
  await expect(page.getByTestId("cart-shipping")).toHaveText(
    "Se calcula con tu dirección al pagar",
  );
  await expect(page.getByText("Total sin envío")).toBeVisible();
  // No shipping in the total until the address is known.
  await expect(total).toHaveText(pickupTotal ?? "");

  await page.reload();
  await expect(
    page.getByRole("radio", { name: /Envío a domicilio/ }),
  ).toBeChecked();

  await page.getByRole("radio", { name: /Recoger en Monterrey/ }).check();
  await expect(page.getByTestId("cart-shipping")).toHaveCount(0);
  await expect(page.getByText("Total sin envío")).toHaveCount(0);
});

test("the cart says card data goes to Stripe, never to us", async ({
  page,
}) => {
  await open(page, "/hojas-laser");
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  await expect(page.getByTestId("cart-count")).toHaveText("1");
  await open(page, "/carrito");
  // Only where online payment is on (Stripe keys configured).
  if ((await page.getByRole("button", { name: "Ir a pagar" }).count()) === 0)
    return;
  await expect(page.getByTestId("card-safety")).toContainText(
    "EtiquetaYa nunca los ve ni los guarda",
  );
});
