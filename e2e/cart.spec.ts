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

test("an empty cart offers the catalog", async ({ page }) => {
  await open(page, "/carrito");
  await expect(page.getByText("Tu carrito está vacío.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver productos" })).toBeVisible();
});

test("an order above Stripe's maximum asks the customer to contact us", async ({
  page,
}) => {
  // Every blank-sheet format at the maximum quantity: well over $1,000,000.
  const items = LASER_FORMAT_IDS.map((variantId) => ({
    id: `big-${variantId}`,
    kind: "catalog",
    config: { slug: "hojas-laser", variantId, packSheets: 100 },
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
