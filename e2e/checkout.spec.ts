import { expect, test } from "@playwright/test";
import { makePdf } from "./fixtures/make-pdf";

// Needs the staging Blob token and Stripe test keys (local only).
test.skip(!!process.env.CI, "Needs Blob and Stripe test keys (local only).");

test("a guest pays for a custom label on Stripe", async ({ page }) => {
  await page.goto("/etiquetas-para-productos");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "pagar.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(288, 288),
  });
  await expect(
    page.getByTestId("file-card").getByText("pagar.pdf"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  await expect(
    page.getByText("Agregado al carrito.").filter({ visible: true }),
  ).toBeVisible({ timeout: 30_000 });

  await page.goto("/carrito");
  const pay = page.getByRole("button", { name: /^Pagar \$/ });
  await expect(pay).toBeEnabled();
  await pay.click();
  await expect(page).toHaveURL(/^https:\/\/checkout\.stripe\.com\//, {
    timeout: 30_000,
  });
});

test("an order page is not found for anyone else", async ({ page }) => {
  const response = await page.goto(`/pedido/${crypto.randomUUID()}`);
  expect(response?.status()).toBe(404);
  const bad = await page.goto("/pedido/not-a-uuid");
  expect(bad?.status()).toBe(404);
});
