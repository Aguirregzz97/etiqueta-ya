import { expect, test } from "@playwright/test";
import { makePdf } from "./fixtures/make-pdf";

test.skip(
  !!process.env.CI,
  "Uploads need the staging Blob token (local only).",
);

test("a 3:2 design matches 1½ × 1 and goes to the cart in color", async ({
  page,
}) => {
  await page.goto("/etiquetas-laser");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "logo-3x2.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144),
  });
  await expect(page.getByTestId("file-card")).toContainText("logo-3x2.pdf");
  await expect(page.getByTestId("laser-format-50")).toContainText(
    "✓ Encaja mejor",
  );
  await expect(page.getByTestId("laser-format-50")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByTestId("fit-note")).toContainText(
    "✓ Tu diseño tiene la proporción correcta.",
  );
  // A new design shows the whole sheet in the chosen format.
  await expect(page.getByRole("button", { name: "Hoja" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("preview-caption")).toHaveText(
    "Hoja carta · 50 etiquetas",
  );
  await expect(page.getByTestId("design-ratio")).toContainText(
    "Tu diseño3 : 2",
  );
  await expect(
    page.getByTestId("laser-format-50").getByTestId("ideal-ratio"),
  ).toHaveAttribute("data-match", "true");
  await expect(
    page.getByTestId("laser-format-30").getByTestId("ideal-ratio"),
  ).not.toHaveAttribute("data-match");
  await page.getByRole("radio", { name: /A color/ }).click();
  await page.getByTestId("laser-sheets-custom").click();
  await page.getByLabel("Cantidad de etiquetas").fill("2010");
  await page.getByLabel("Cantidad de etiquetas").press("Enter");
  await expect(
    page.getByText("Te entregamos 2,050 etiquetas en 41 hojas"),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Agregar al carrito" })
    .filter({ visible: true })
    .click();
  await expect(
    page.getByText("Agregado al carrito.").filter({ visible: true }),
  ).toBeVisible({ timeout: 30_000 });

  await page.goto("/carrito");
  const line = page.getByTestId("cart-line");
  await expect(line).toContainText("Etiquetas láser personalizadas");
  await expect(line).toContainText("A color");
  await expect(line).toContainText("2,050 etiquetas (41 hojas)");

  await line.getByRole("link", { name: "Editar" }).click();
  await expect(page).toHaveURL(/\/etiquetas-laser\?editar=/);
  await expect(page.getByTestId("laser-format-50")).toHaveAttribute(
    "aria-checked",
    "true",
    { timeout: 30_000 },
  );
});

test("a square design on a wide label explains borders and cropping", async ({
  page,
}) => {
  await page.goto("/etiquetas-laser?formato=30");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "cuadrado.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(288, 288),
  });
  await expect(page.getByTestId("design-ratio")).toContainText(
    "Formato cuadrado",
  );
  await page.getByTestId("laser-format-30").click();
  await expect(page.getByTestId("fit-note")).toContainText(
    "Tu archivo es cuadrado: quedarán bordes a los lados.",
  );
  await page.getByRole("radio", { name: "Llenar y recortar" }).click();
  await expect(page.getByTestId("fit-note")).toContainText(
    "Tu archivo es cuadrado: se recortará arriba y abajo.",
  );
});
