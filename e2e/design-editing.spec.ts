import { expect, test } from "@playwright/test";
import { noStaging } from "./fixtures/env";
import { makePdf } from "./fixtures/make-pdf";
import { confirmDesignReview } from "./fixtures/review";

// Uploads write to the staging Blob store, which CI has no token for.
test.skip(
  noStaging,
  "Uploads need the staging Blob token (local, or the Staging tests workflow).",
);

test("a guest edits a custom label from the cart", async ({
  page,
  browser,
}) => {
  const baseURL = test.info().project.use.baseURL;
  await page.goto("/etiquetas-para-productos");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "editar.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(288, 288),
  });
  await expect(
    page.getByTestId("file-card").getByText("editar.pdf"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Agregar al carrito" }).click();
  await confirmDesignReview(page);
  await expect(
    page.getByText("Agregado al carrito.").filter({ visible: true }),
  ).toBeVisible({ timeout: 30_000 });

  await page.goto("/carrito");
  const line = page.getByTestId("cart-line");
  await expect(line).toHaveCount(1);
  const thumb = line.locator("image").first();
  const href = await thumb.getAttribute("href");
  expect(href).toMatch(/^\/api\/design-files\/[0-9a-f-]{36}\/thumbnail$/);
  const fileUrl = href!.replace(/\/thumbnail$/, "");
  await expect(line).toContainText("4 in × 4 in");

  await line.getByRole("link", { name: "Editar" }).click();
  await expect(
    page.getByText("Editando un producto de tu carrito"),
  ).toBeVisible({ timeout: 30_000 });
  const width = page.getByLabel("Ancho (in)");
  await width.fill("2");
  await width.press("Enter");
  await page
    .getByRole("button", { name: "Actualizar carrito" })
    .filter({ visible: true })
    .click();
  await confirmDesignReview(page);

  await expect(page).toHaveURL(/\/carrito$/, { timeout: 30_000 });
  await expect(page.getByTestId("cart-line")).toHaveCount(1);
  // The rounded shape doesn't lock the aspect ratio, so only the width changes.
  await expect(page.getByTestId("cart-line")).toContainText(
    "Redondeada · 2 in × 4 in",
  );

  // Positive control: the owner's cookie fetches both URLs, so the 404s
  // below prove the owner check, not a broken or mistyped route.
  const owner = await page.request.get(fileUrl);
  expect(owner.status()).toBe(200);
  const ownerThumb = await page.request.get(href!);
  expect(ownerThumb.status()).toBe(200);

  // Another browser (no cookie, no session) can't fetch the file.
  const other = await browser.newContext({ baseURL });
  const stranger = await other.request.get(fileUrl);
  expect(stranger.status()).toBe(404);
  const strangerThumb = await other.request.get(href!);
  expect(strangerThumb.status()).toBe(404);
  await other.close();
});
