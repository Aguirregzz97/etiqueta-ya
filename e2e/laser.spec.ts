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
    "✓ Cabe perfecto",
  );
  await expect(page.getByTestId("laser-format-50")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  // The shape matches: no fit question.
  await expect(page.getByTestId("fit-note")).toHaveCount(0);
  // A crop picked on another format doesn't follow back to one that fits:
  // the question goes away and so does the crop.
  await page.getByTestId("laser-format-30").click();
  await page
    .getByTestId("fit-note")
    .getByRole("radio", { name: /Que llene la etiqueta/ })
    .click();
  await expect(page.getByTestId("laser-format-80")).toContainText("Se recorta");
  await page.getByTestId("laser-format-50").click();
  await expect(page.getByTestId("fit-note")).toHaveCount(0);
  await expect(page.getByTestId("laser-format-80")).toContainText(
    "Quedan bordes",
  );
  await expect(page.getByTestId("preview-caption")).toHaveText(
    "Hoja carta · 50 etiquetas",
  );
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

test("a square design on a wide label offers whole or filled", async ({
  page,
}) => {
  await page.goto("/etiquetas-laser?formato=30");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "cuadrado.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(288, 288),
  });
  await page.getByTestId("laser-format-30").click();
  const note = page.getByTestId("fit-note");
  await expect(note).toContainText(
    "Tu diseño no tiene la misma forma que la etiqueta de 2⅝ × 1",
  );
  await expect(
    note.getByRole("radio", { name: /Que se vea completo/ }),
  ).toContainText("Queda espacio en blanco a los lados.");
  await note.getByRole("radio", { name: /Que llene la etiqueta/ }).click();
  await expect(page.getByTestId("laser-format-80")).toContainText("Se recorta");
});

test("a file without a preview still shows on the sheet", async ({ page }) => {
  await page.goto("/etiquetas-laser");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "logo.cdr",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("not really a cdr"),
  });
  await expect(page.getByTestId("file-card")).toContainText("logo.cdr");
  await expect(
    page.getByTestId("laser-sheet").getByTestId("sheet-file-badge"),
  ).toContainText("CDR · sin vista previa");
});

test("the designer speaks in sheets and shapes, not ratios", async ({
  page,
}) => {
  await page.goto("/etiquetas-laser");
  await page.waitForLoadState("networkidle");
  // The template is the selected format's, before and after uploading.
  await expect(page.getByTestId("template-link")).toContainText("1½ × 1″");
  await page.getByTestId("file-input").setInputFiles({
    name: "wide.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(400, 100),
  });
  await expect(page.getByTestId("file-card")).toBeVisible();
  await expect(page.getByTestId("template-link")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/\d(\.\d+)? : \d/);
  // Every card draws the design in each of its labels.
  for (const n of [1, 2, 30, 50, 80]) {
    const sheet = page.getByTestId(`laser-format-${n}`).locator("svg");
    await expect(sheet.locator("use")).toHaveCount(n);
  }
  await page.getByTestId("laser-format-30").click();
  const note = page.getByTestId("fit-note");
  await expect(note).toContainText("no tiene la misma forma");
  await expect(
    note.getByRole("radio", { name: /Que se vea completo/ }),
  ).toBeVisible();
  await expect(
    note.getByRole("radio", { name: /Que llene la etiqueta/ }),
  ).toBeVisible();
  // The preview starts on the sheet and can zoom into one label.
  const caption = page.getByTestId("preview-caption");
  await expect(caption).toHaveText("Hoja carta · 30 etiquetas");
  await page.getByRole("button", { name: "Una etiqueta" }).click();
  await expect(caption).toHaveText("Una etiqueta · 2⅝ × 1″ · ampliada");
  await page.getByRole("button", { name: "Hoja", exact: true }).click();
  await expect(caption).toHaveText("Hoja carta · 30 etiquetas");
});

test("the size guide explains shapes and the exact size of every format", async ({
  page,
}) => {
  await page.goto("/etiquetas-laser");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "logo-3x2.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144),
  });
  await expect(page.getByTestId("file-card")).toBeVisible();
  await page.getByTestId("size-guide-link").click();
  const guide = page.getByTestId("size-guide");
  await expect(guide).toContainText("¿Cómo hago que mi diseño encaje?");
  await expect(guide).toContainText(
    "Una etiqueta de 1½ × 1″ es 1.5 veces más ancha que alta.",
  );
  await expect(guide).toContainText(
    "✓ Tu diseño ya tiene la forma de esta etiqueta.",
  );
  await expect(guide.getByTestId("guide-row-30")).toContainText("788 × 300 px");
  await expect(guide.getByTestId("guide-row-50")).toContainText("✓ Tu diseño");
  await expect(guide.getByTestId("guide-row-30")).not.toContainText(
    "✓ Tu diseño",
  );
  await page.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);

  // From the fit box, for a format the design doesn't match.
  await page.getByTestId("laser-format-30").click();
  await page.getByTestId("fit-help-link").click();
  await expect(guide).toContainText(
    "Tu diseño es más alto que la etiqueta: hazlo más ancho o recorta arriba y abajo.",
  );
});

test("the preview shows the sheet's and the label's measures", async ({
  page,
}) => {
  await page.goto("/etiquetas-laser?formato=30");
  await page.waitForLoadState("networkidle");
  const measures = page.getByTestId("measures");
  const measure = (label: string) =>
    measures.locator(`[data-measure="${label}"]`);
  await expect(measure("8½″")).toHaveCount(1);
  await expect(measure("11″")).toHaveCount(1);
  await expect(measure("2⅝″")).toHaveCount(1);
  await expect(measure("1″")).toHaveCount(1);

  const toggle = page.getByRole("button", { name: "Medidas" });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(measures).toHaveCount(0);
  await toggle.click();

  await page.getByRole("button", { name: "Una etiqueta" }).click();
  await expect(page.getByTestId("measured-label")).toBeVisible();
  await expect(measure("2⅝″")).toHaveCount(1);
  await expect(measure("8½″")).toHaveCount(0);
  // Before a design, the enlarged label still says what goes there.
  await expect(page.getByTestId("label-placeholder")).toContainText(
    "Tu diseño",
  );

  // Half sheets are as wide as the sheet: 8½″ is measured once.
  await page.getByRole("button", { name: "Hoja", exact: true }).click();
  await page.getByTestId("laser-format-2").click();
  await expect(measure("8½″")).toHaveCount(1);
  await expect(measure("5½″")).toHaveCount(1);
});
