import { expect, test } from "@playwright/test";

test("a use chip leads to its page, which opens the designer with its options", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("list", { name: "Etiquetas para productos: ideal para" })
    .getByRole("link", { name: "Velas" })
    .click();
  await expect(page).toHaveURL(/\/etiquetas-para-velas$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Etiquetas para velas" }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Etiquetas para velas · EtiquetaYa");
  const picks = page.getByTestId("use-page-picks");
  for (const option of ["BOPP blanco", "Laminado mate", "Círculo"])
    await expect(picks).toContainText(option);

  await page.getByTestId("use-page-cta").click();
  await expect(page).toHaveURL(
    /\/etiquetas-para-productos\?material=bopp&acabado=mate&forma=circulo$/,
  );
  for (const option of ["BOPP blanco", "Laminado mate", "Círculo"])
    await expect(
      page.getByRole("button", { name: option, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
});

test("a laser use page picks the format and the print", async ({ page }) => {
  await page.goto("/etiquetas-para-regalos");
  await expect(page.getByTestId("use-page-picks")).toContainText(
    "2⅝ × 1″, 30 por hoja",
  );
  await page.getByTestId("use-page-cta").click();
  await expect(page).toHaveURL(
    /\/etiquetas-en-hoja\?formato=30&impresion=color$/,
  );
  await page.waitForLoadState("networkidle");
  // The print choice shows once there's a design: a ready-made one.
  await page.getByTestId("ready-designs-toggle").click();
  await page
    .getByTestId("ready-designs")
    .getByRole("button", { name: /De \/ Para/ })
    .click();
  await expect(page.getByTestId("laser-format-30")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByTestId("laser-print-color")).toHaveAttribute(
    "aria-checked",
    "true",
  );

  // The header's link to the same designer keeps the design in progress.
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Etiquetas en hoja carta" })
    .first()
    .click();
  await expect(page).toHaveURL(/\/etiquetas-en-hoja$/);
  await expect(page.getByTestId("file-card")).toContainText("(EtiquetaYa).pdf");
  await expect(page.getByTestId("laser-format-30")).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("use pages are in the sitemap; other addresses are not found", async ({
  page,
  request,
}) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/etiquetas-para-salsas</loc>");
  expect(sitemap).toContain("/etiquetas-de-precios</loc>");

  const missing = await page.goto("/etiquetas-para-nada");
  expect(missing?.status()).toBe(404);
  // Their share images too: only the use pages have one here.
  const card = await request.get("/etiquetas-para-salsas/opengraph-image/card");
  expect(card.status()).toBe(200);
  expect(card.headers()["content-type"]).toContain("image/png");
  for (const path of [
    "/etiquetas-para-nada/opengraph-image/card",
    "/cuenta/opengraph-image/card",
  ])
    expect((await request.get(path)).status(), path).toBe(404);
});
