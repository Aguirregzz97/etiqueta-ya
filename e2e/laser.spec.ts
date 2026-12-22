import { expect, test } from "@playwright/test";
import { noStaging } from "./fixtures/env";
import { makePdf } from "./fixtures/make-pdf";
import { confirmDesignReview } from "./fixtures/review";

test.skip(
  noStaging,
  "Uploads need the staging Blob token (local, or the Staging tests workflow).",
);

test("a 3:2 design matches 1½ × 1 and goes to the cart in color", async ({
  page,
}) => {
  await page.goto("/etiquetas-en-hoja");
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
  // Back on a format that fits, the question goes away (the design fills
  // it); the choice is kept for the other shapes, and their cards say so.
  await page.getByTestId("laser-format-30").click();
  await page
    .getByTestId("fit-note")
    .getByRole("radio", { name: /Que llene la etiqueta/ })
    .click();
  await expect(page.getByTestId("laser-format-80")).toContainText("Se recorta");
  await page.getByTestId("laser-format-50").click();
  await expect(page.getByTestId("fit-note")).toHaveCount(0);
  await expect(page.getByTestId("laser-format-80")).toContainText("Se recorta");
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
  await confirmDesignReview(page);
  await expect(
    page.getByText("Agregado al carrito.").filter({ visible: true }),
  ).toBeVisible({ timeout: 30_000 });

  await page.goto("/carrito");
  const line = page.getByTestId("cart-line");
  await expect(line).toContainText("Etiquetas en hoja carta");
  await expect(line).toContainText("A color");
  await expect(line).toContainText("2,050 etiquetas (41 hojas)");

  await line.getByRole("link", { name: "Editar" }).click();
  await expect(page).toHaveURL(/\/etiquetas-en-hoja\?editar=/);
  await expect(page.getByTestId("laser-format-50")).toHaveAttribute(
    "aria-checked",
    "true",
    { timeout: 30_000 },
  );
});

test("a square design on a wide label offers whole or filled", async ({
  page,
}) => {
  await page.goto("/etiquetas-en-hoja?formato=30");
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
  await page.goto("/etiquetas-en-hoja");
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
  await page.goto("/etiquetas-en-hoja");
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
  await page.goto("/etiquetas-en-hoja");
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
  await page.goto("/etiquetas-en-hoja?formato=30");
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

test("a PDF with no background stays transparent, not black", async ({
  page,
}) => {
  await page.goto("/etiquetas-en-hoja");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "sin-fondo.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144, 1, { transparent: true }),
  });
  await expect(page.getByTestId("file-card")).toBeVisible();
  // The preview image the loader made: mostly see-through, a little black.
  const pixels = await page.evaluate(async () => {
    const img = document.querySelector(
      '[data-testid="file-card"] img',
    ) as HTMLImageElement;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let clear = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 10) clear++;
    return clear / (d.length / 4);
  });
  // The bar covers 1/16 of the page; the rest must stay transparent.
  expect(pixels).toBeGreaterThan(0.9);
});

test("a new design gets its best format again, even after picking one", async ({
  page,
}) => {
  await page.goto("/etiquetas-en-hoja");
  await page.waitForLoadState("networkidle");
  const input = page.getByTestId("file-input");
  const checked = (id: string) =>
    expect(page.getByTestId(`laser-format-${id}`)).toHaveAttribute(
      "aria-checked",
      "true",
    );
  await input.setInputFiles({
    name: "tres-dos.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144),
  });
  await expect(page.getByTestId("file-card")).toContainText("tres-dos.pdf");
  await checked("50");
  // The customer picks another format for this design…
  await page.getByTestId("laser-format-30").click();
  await checked("30");
  // …then switches to a long, thin design: it fits 80 por hoja best.
  await input.setInputFiles({
    name: "largo.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(252, 72),
  });
  await expect(page.getByTestId("file-card")).toContainText("largo.pdf");
  await checked("80");
  // The link follows, so a reload or a shared URL opens the same format.
  await expect(page).toHaveURL(/formato=80/);
});

test("a format picked before uploading still applies to the first design", async ({
  page,
}) => {
  await page.goto("/etiquetas-en-hoja");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("laser-format-30").click();
  await page.getByTestId("file-input").setInputFiles({
    name: "tres-dos.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144),
  });
  await expect(page.getByTestId("file-card")).toContainText("tres-dos.pdf");
  await expect(page.getByTestId("laser-format-30")).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("a format from the link applies to the first design", async ({ page }) => {
  await page.goto("/etiquetas-en-hoja?formato=30");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "tres-dos.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144),
  });
  await expect(page.getByTestId("file-card")).toContainText("tres-dos.pdf");
  await expect(page.getByTestId("laser-format-30")).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("the pixelation warning says how big the image should be", async ({
  page,
}) => {
  await page.goto("/etiquetas-en-hoja?formato=1");
  await page.waitForLoadState("networkidle");
  // 1×1 red PNG: far too small for a full letter sheet.
  await page.getByTestId("file-input").setInputFiles({
    name: "chica.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  // Square image shown whole on 8½ × 11″: its width sets the size.
  await expect(page.getByTestId("low-resolution")).toContainText(
    "Usa una imagen de al menos 1,275 × 1,275 px o un PDF.",
  );
});

test("a file without a preview doesn't use up the link's format", async ({
  page,
}) => {
  await page.goto("/etiquetas-en-hoja?formato=30");
  await page.waitForLoadState("networkidle");
  const input = page.getByTestId("file-input");
  await input.setInputFiles({
    name: "logo.cdr",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("not really a cdr"),
  });
  await expect(page.getByTestId("file-card")).toContainText("logo.cdr");
  await input.setInputFiles({
    name: "tres-dos.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144),
  });
  await expect(page.getByTestId("file-card")).toContainText("tres-dos.pdf");
  await expect(page.getByTestId("laser-format-30")).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("the sheet view zooms and gets sharper up close", async ({ page }) => {
  await page.goto("/etiquetas-en-hoja");
  await page.waitForLoadState("networkidle");
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 3000;
    c.height = 2000;
    const x = c.getContext("2d")!;
    x.fillStyle = "#234";
    x.fillRect(0, 0, 3000, 2000);
    return c.toDataURL("image/png").split(",")[1];
  });
  await page.getByTestId("file-input").setInputFiles({
    name: "grande.png",
    mimeType: "image/png",
    buffer: Buffer.from(b64, "base64"),
  });
  await expect(page.getByTestId("file-card")).toContainText("grande.png");
  const size = async () => {
    const href = await page
      .getByTestId("laser-sheet")
      .locator("image")
      .first()
      .getAttribute("href");
    return page.evaluate(async (src) => {
      const img = new Image();
      img.src = src!;
      await img.decode();
      return Math.max(img.naturalWidth, img.naturalHeight);
    }, href);
  };
  // The shrunk copy replaces the 3000 px original once it's made.
  await expect.poll(size).toBeLessThan(3000);
  const before = await size();
  await expect(page.getByRole("button", { name: "Alejar" })).toBeDisabled();
  const zoomIn = page.getByRole("button", { name: "Acercar" });
  const level = page.getByRole("button", { name: "Restablecer zoom" });
  // 50 % per step: 150 %, then on to 400 % (where + stops).
  await zoomIn.click();
  await expect(level).toHaveText("150 %");
  for (let i = 0; i < 5; i++) await zoomIn.click();
  await expect(level).toHaveText("400 %");
  await expect(zoomIn).toBeDisabled();
  await expect(page.getByTestId("zoom-layer")).toHaveAttribute(
    "style",
    /scale\(4\)/,
  );
  await expect.poll(size).toBeGreaterThan(before);
  // "Una etiqueta" has no zoom.
  await page.getByRole("button", { name: "Una etiqueta" }).click();
  await expect(page.getByRole("button", { name: "Acercar" })).toHaveCount(0);
});

test("big enough orders drop the cargo por trabajo", async ({ page }) => {
  await page.goto("/etiquetas-en-hoja?formato=30");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("file-input").setInputFiles({
    name: "logo.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(189, 72),
  });
  await expect(page.getByTestId("file-card")).toContainText("logo.pdf");
  const note = page.getByTestId("waiver-note").filter({ visible: true });
  // Whatever threshold staging has saved (on by default).
  await expect(note).toHaveText(
    /^Sin cargo por trabajo desde \$[\d,]+\.\d\d antes de IVA$/,
  );
  // 30,000 labels: 1,000 sheets, far past $1,500 before IVA.
  await page.getByTestId("laser-sheets-custom").click();
  const labels = page.getByLabel("Cantidad de etiquetas");
  await labels.fill("30000");
  await labels.press("Enter");
  await expect(note).toHaveText("Sin cargo por trabajo");
  await expect(
    page
      .getByText("Cargo por trabajo", { exact: true })
      .filter({ visible: true }),
  ).toHaveCount(0);
});
