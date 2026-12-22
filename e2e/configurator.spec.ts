import { expect, test, type Page } from "@playwright/test";
import { makePdf } from "./fixtures/make-pdf";

// 1x1 red PNG.
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
const png = () => ({
  name: "logo.png",
  mimeType: "image/png",
  buffer: Buffer.from(PNG_BASE64, "base64"),
});

// Wait for hydration so the file input's onChange handler is attached.
async function openConfigurator(page: Page) {
  await page.goto("/etiquetas-para-productos");
  await page.waitForLoadState("networkidle");
}

// The desktop bar and the phone card both render a total; one is hidden.
const visibleTotal = (page: Page) =>
  page.getByTestId("price-total").filter({ visible: true });

const upload = (
  page: Page,
  file: Parameters<ReturnType<Page["getByTestId"]>["setInputFiles"]>[0],
) => page.getByTestId("file-input").setInputFiles(file);

test("a slightly smaller size that fits more per planilla is offered and applied", async ({
  page,
}) => {
  await openConfigurator(page);
  // No price without a design, so no suggestion either.
  await expect(page.getByTestId("cheaper-size")).toHaveCount(0);
  await upload(page, png());
  await expect(page.getByTestId("file-card")).toBeVisible();

  // Search the sizes near 3.8 × 2.2 in for one the tip fires on (it depends
  // on today's Ajustes), so the test doesn't pin a price.
  const width = page.getByLabel("Ancho (in)");
  const height = page.getByLabel("Alto (in)");
  const tip = page.getByTestId("cheaper-size");
  let found = false;
  for (const [w, h] of [
    ["3.79", "2.17"],
    ["3.3", "2.17"],
    ["2.6", "1.7"],
    ["1", "3"],
    ["1", "1.5"],
  ]) {
    await width.fill(w);
    await width.press("Enter");
    await height.fill(h);
    await height.press("Enter");
    // The size is committed (the summary renders with it) before checking.
    await expect(width).toHaveValue(w);
    await expect(height).toHaveValue(h);
    await expect(page.getByTestId("quantity-summary")).toContainText(
      "por planilla",
    );
    if (await tip.isVisible()) {
      found = true;
      break;
    }
  }
  expect(found, "no tested size gets a cheaper-size tip").toBe(true);

  const summary = page.getByTestId("quantity-summary");
  const perSheet = async () =>
    Number((await summary.innerText()).match(/\((\d+) por planilla/)![1]);
  const before = await perSheet();
  const promised = Number(
    (await tip.innerText()).match(/caben (\d+) por planilla/)![1],
  );
  expect(promised).toBeGreaterThan(before);
  await tip.getByRole("button", { name: /^Usar/ }).click();
  await expect.poll(perSheet).toBe(promised);
});

test("adding asks to review the design first", async ({ page }) => {
  await openConfigurator(page);
  await upload(page, {
    name: "revisar.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144),
  });
  await expect(page.getByTestId("file-card")).toBeVisible();
  await page
    .getByRole("button", { name: "Agregar al carrito" })
    .filter({ visible: true })
    .click();

  const dialog = page.getByTestId("design-review");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Revisa tu diseño")).toBeVisible();
  await expect(dialog).toContainText("3 in × 2 in");
  await expect(dialog).toContainText("Total con IVA");
  await expect(dialog.getByTestId("design-review-confirm")).toBeEnabled();

  // The label first; the planilla on demand, with every label on it.
  const preview = dialog.getByTestId("design-review-preview");
  await expect(preview).toHaveAttribute("data-view", "label");
  await expect(preview.getByTestId("preview-stage")).toBeVisible();
  await dialog.getByRole("button", { name: "Planilla" }).click();
  await expect(preview.getByTestId("sheet-preview")).toBeVisible();

  // "Seguir editando" leaves without adding; the next review starts on the
  // label again.
  await dialog.getByRole("button", { name: "Seguir editando" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("cart-count")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Agregar al carrito" })
    .filter({ visible: true })
    .click();
  await expect(
    page.getByTestId("design-review").getByTestId("design-review-preview"),
  ).toHaveAttribute("data-view", "label");
});

test("configure a label from upload to add-to-cart button", async ({
  page,
}) => {
  await openConfigurator(page);
  await expect(page.getByTestId("preview-stage")).toBeVisible();

  // 4 × 6 in page (72 pt per inch).
  await upload(page, {
    name: "diseno.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(288, 432),
  });
  await expect(
    page.getByTestId("file-card").getByText("diseno.pdf"),
  ).toBeVisible();
  await expect(page.getByLabel("Ancho (in)")).toHaveValue("4");
  await expect(page.getByLabel("Alto (in)")).toHaveValue("6");

  const total = visibleTotal(page);
  let previous = await total.textContent();
  for (const option of ["BOPP blanco", "Laminado mate", "Círculo"]) {
    await page.getByRole("button", { name: option, exact: true }).click();
    await expect(total).not.toHaveText(previous ?? "");
    previous = await total.textContent();
  }

  // A circle's quick sizes are diameters.
  await expect(
    page.getByRole("button", { name: "4 × 2 in", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Ø 2 in", exact: true }).click();
  await expect(page.getByLabel("Diámetro (in)")).toHaveValue("2");
  await expect(
    page.getByRole("button", { name: "Ø 2 in", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(total).not.toHaveText(previous ?? "");
  previous = await total.textContent();

  const labelsInput = page.getByLabel("¿Cuántas etiquetas necesitas?");
  await labelsInput.fill("5000");
  await labelsInput.press("Enter");
  await expect(total).not.toHaveText(previous ?? "");

  await expect(
    page.getByRole("button", { name: "Agregar al carrito" }),
  ).toBeEnabled();
});

test("no price or add before a design, then whole sheets in pesos", async ({
  page,
}) => {
  await openConfigurator(page);
  await expect(page.getByTestId("quantity-summary")).toHaveText(
    "Recibes 1,008 etiquetas en 48 planillas (21 por planilla).",
  );
  await expect(
    page.getByTestId("price-needs-design").filter({ visible: true }),
  ).toHaveText("Sube tu diseño para ver el precio.");
  await expect(page.getByTestId("price-total")).toHaveCount(0);
  await expect(
    page
      .getByRole("button", { name: "Agregar al carrito" })
      .filter({ visible: true }),
  ).toBeDisabled();

  await upload(page, {
    name: "diseno.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144),
  });
  // The rate depends on Banxico (dev) or the fallback (CI), so check the shape only.
  await expect(visibleTotal(page)).toHaveText(/^\$\d{1,3}(,\d{3})*\.\d{2}$/);
  await expect(
    page.getByTestId("price-lines").filter({ visible: true }),
  ).toContainText("Cargo por trabajo");
});

test("small orders snap up to the 10-sheet minimum", async ({ page }) => {
  await openConfigurator(page);
  const input = page.getByLabel("¿Cuántas etiquetas necesitas?");
  await input.fill("10");
  await input.press("Enter");
  await expect(input).toHaveValue("210");
  await expect(page.getByTestId("quantity-minimum")).toHaveText(
    "Mínimo para esta medida: 10 planillas (210 etiquetas).",
  );
});

test("leaving the quantity field keeps the customer's request", async ({
  page,
}) => {
  await openConfigurator(page);
  const input = page.getByLabel("¿Cuántas etiquetas necesitas?");
  await input.fill("10");
  await input.press("Enter");
  await expect(input).toHaveValue("210");
  await expect(page.getByTestId("quantity-minimum")).toBeVisible();
  await input.focus();
  await input.press("Tab");
  const width = page.getByLabel("Ancho (in)");
  await width.fill("4");
  await width.press("Enter");
  const height = page.getByLabel("Alto (in)");
  await height.fill("6");
  await height.press("Enter");
  // The request stayed at 10, so the order sits on the 4x6 minimum.
  await expect(page.getByTestId("quantity-minimum")).toBeVisible();
  await expect(page.getByTestId("quantity-summary")).toContainText(
    /en 10 planillas/,
  );
});

test("typing exactly the shown minimum counts as a request", async ({
  page,
}) => {
  await openConfigurator(page);
  const input = page.getByLabel("¿Cuántas etiquetas necesitas?");
  await input.fill("10");
  await input.press("Enter");
  await expect(input).toHaveValue("210");
  // Retype like a customer: select all, then type digit by digit.
  await input.press("ControlOrMeta+a");
  await input.pressSequentially("210");
  await input.press("Enter");
  const width = page.getByLabel("Ancho (in)");
  await width.fill("4");
  await width.press("Enter");
  const height = page.getByLabel("Alto (in)");
  await height.fill("6");
  await height.press("Enter");
  // The request is now 210, so the 4x6 order delivers at least that many
  // (more than its 10-sheet minimum of 40 labels).
  await expect(page.getByTestId("quantity-summary")).toContainText(
    /Recibes 212 etiquetas en 53 planillas/,
  );
});

test("quantity chips are whole-sheet amounts for the size", async ({
  page,
}) => {
  await openConfigurator(page);
  for (const chip of ["210", "1,050", "2,100", "4,200"]) {
    await expect(
      page.getByRole("button", { name: chip, exact: true }),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "2,100", exact: true }).click();
  await expect(page.getByTestId("quantity-summary")).toHaveText(
    "Recibes 2,100 etiquetas en 100 planillas (21 por planilla).",
  );
});

test("there is no margin choice", async ({ page }) => {
  await openConfigurator(page);
  await expect(page.getByLabel("Ancho (in)")).toBeVisible();
  await expect(page.getByText("Margen", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "1/4 in", exact: true }),
  ).toHaveCount(0);
});

test("leaving a size field unedited keeps the exact size", async ({ page }) => {
  await openConfigurator(page);
  const heightIn = page.getByLabel("Alto (in)");
  await heightIn.fill("15.8937");
  await heightIn.press("Enter");
  await page.getByRole("button", { name: "Centímetros", exact: true }).click();

  // 15.8937 in shows as 40.37 cm, which re-parses to just over the limit.
  const heightCm = page.getByLabel("Alto (cm)");
  await expect(heightCm).toHaveValue("40.37");
  await heightCm.focus();
  await heightCm.blur();
  await expect(page.getByText(/área imprimible de la planilla/)).toHaveCount(1);

  // The same number typed another way is not an edit either.
  await heightCm.fill("40,370");
  await heightCm.press("Enter");
  await expect(heightCm).toHaveValue("40.37");
  await expect(page.getByText(/área imprimible de la planilla/)).toHaveCount(1);

  await page.getByRole("button", { name: "Pulgadas", exact: true }).click();
  await expect(page.getByLabel("Alto (in)")).toHaveValue("15.8937");
});

test("the sheet view nests every label on the tabloid", async ({ page }) => {
  await openConfigurator(page);
  await page.getByRole("button", { name: "Planilla", exact: true }).click();
  await expect(page.getByTestId("sheet-badge")).toHaveText(
    /^21 por planilla · \d+% aprovechado$/,
  );
  await expect(page.getByTestId("sheet-label")).toHaveCount(21);
});

test("multi-page PDF shows the page-count notice", async ({ page }) => {
  await openConfigurator(page);
  await upload(page, {
    name: "multi.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(288, 432, 3),
  });
  await expect(
    page.getByTestId("file-card").getByText("multi.pdf"),
  ).toBeVisible();
  await expect(
    page.getByText("Tu PDF tiene varias páginas; usamos la primera."),
  ).toBeVisible();
});

test("PNG upload renders in the preview", async ({ page }) => {
  await openConfigurator(page);
  await upload(page, png());
  await expect(
    page.getByTestId("file-card").getByText("logo.png"),
  ).toBeVisible();
  await expect(
    page.getByTestId("preview-stage").locator('image[href^="blob:"]'),
  ).toHaveCount(1);
});

test("non-PDF-compatible .ai shows the fallback message", async ({ page }) => {
  await openConfigurator(page);
  await upload(page, {
    name: "arte.ai",
    mimeType: "application/postscript",
    buffer: Buffer.from(Array.from({ length: 256 }, (_, i) => (i * 37) % 256)),
  });
  await expect(
    page.getByTestId("file-card").getByText("arte.ai", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("No pudimos mostrar tu archivo AI.", { exact: false }),
  ).toBeVisible();
});

test("replacing an upload revokes the previous object URL", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const revoked: string[] = [];
    (window as unknown as { __revoked: string[] }).__revoked = revoked;
    const original = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (url: string) => {
      revoked.push(url);
      original(url);
    };
  });
  await openConfigurator(page);
  await upload(page, png());
  const image = page
    .getByTestId("preview-stage")
    .locator('image[href^="blob:"]');
  await expect(image).toHaveCount(1);
  const firstUrl = await image.getAttribute("href");

  await upload(page, { ...png(), name: "second.png" });
  await expect(
    page.getByTestId("file-card").getByText("second.png"),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        (url) =>
          (window as unknown as { __revoked: string[] }).__revoked.includes(
            url!,
          ),
        firstUrl,
      ),
    )
    .toBe(true);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the price pill leads to the price card", async ({ page }) => {
    await openConfigurator(page);
    const pill = page.getByTestId("price-pill");
    // No price before a design, so no pill either.
    await expect(pill).toHaveAttribute("data-visible", "false");
    await upload(page, {
      name: "diseno.pdf",
      mimeType: "application/pdf",
      buffer: makePdf(216, 144),
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(pill).toHaveAttribute("data-visible", "true");
    const total = await visibleTotal(page).textContent();
    await expect(pill).toContainText(total ?? "");

    await pill.click();
    await expect(visibleTotal(page)).toBeInViewport();
    await expect(pill).toHaveAttribute("data-visible", "false");
    await expect(
      page.getByRole("button", { name: "Agregar al carrito" }),
    ).toBeVisible();
  });
});

test("steps show progress: done after use, the next one is active", async ({
  page,
}) => {
  await openConfigurator(page);
  const step = (n: number) => page.locator(`section[data-step="${n}"]`);
  await expect(step(1)).toHaveAttribute("data-status", "active");
  await expect(step(2)).toHaveAttribute("data-status", "idle");

  await upload(page, png());
  await expect(page.getByTestId("file-card")).toContainText("logo.png");
  await expect(step(1)).toHaveAttribute("data-status", "done");
  await expect(step(2)).toHaveAttribute("data-status", "active");
  await expect(step(2)).toBeInViewport();
  // The handoff glow runs on step 2 (a Web Animation on box-shadow).
  expect(
    await step(2).evaluate((el) =>
      el
        .getAnimations()
        .some(
          (a) =>
            a.playState === "running" &&
            a.effect instanceof KeyframeEffect &&
            a.effect.getKeyframes().some((k) => "boxShadow" in k),
        ),
    ),
  ).toBe(true);

  await page.getByRole("button", { name: "BOPP blanco", exact: true }).click();
  await expect(step(2)).toHaveAttribute("data-status", "done");
  await expect(step(2)).toContainText("BOPP blanco · Sin laminar");
  await expect(step(3)).toHaveAttribute("data-status", "active");

  // Using a later step accepts the defaults of the ones before it.
  await step(4).getByRole("button").first().click();
  await expect(step(3)).toHaveAttribute("data-status", "done");
  await expect(step(4)).toHaveAttribute("data-status", "done");
});

test("focusing a field without changing it does not finish a step", async ({
  page,
}) => {
  await openConfigurator(page);
  const step = (n: number) => page.locator(`section[data-step="${n}"]`);
  await page.getByLabel("¿Cuántas etiquetas necesitas?").click();
  await expect(step(2)).toHaveAttribute("data-status", "idle");
  await expect(step(4)).not.toHaveAttribute("data-status", "done");
  await page.getByLabel("¿Cuántas etiquetas necesitas?").fill("5000");
  await expect(step(4)).toHaveAttribute("data-status", "done");
  await expect(step(2)).toHaveAttribute("data-status", "done");
});

test("a stale edit link can be left for a new design", async ({ page }) => {
  await page.goto("/etiquetas-para-productos?editar=does-not-exist");
  await page.waitForLoadState("networkidle");
  await expect(
    page.getByText("No encontramos este diseño en tu carrito."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Empezar un diseño nuevo" }).click();
  await expect(
    page.getByText("No encontramos este diseño en tu carrito."),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole("button", { name: "Agregar al carrito" })
      .filter({ visible: true }),
  ).toBeVisible();
});

test("the size goes back to the design's own size", async ({ page }) => {
  await openConfigurator(page);
  await upload(page, {
    name: "logo-3x2.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(216, 144),
  });
  // The default width is also 3 in: wait for the design itself.
  await expect(page.getByTestId("file-card")).toContainText("logo-3x2.pdf");
  const width = page.getByLabel(/^Ancho/);
  await expect(width).toHaveValue("3");
  const reset = page.getByTestId("reset-design-size");
  await expect(reset).toHaveCount(0);
  await width.fill("5");
  await width.press("Enter");
  await expect(reset).toHaveText("Usar el tamaño de mi diseño (3 in × 2 in)");
  await reset.click();
  await expect(width).toHaveValue("3");
  await expect(page.getByLabel(/^Alto/)).toHaveValue("2");
  await expect(reset).toHaveCount(0);
});

test("the planilla draws a copy of the design shrunk to its labels", async ({
  page,
}) => {
  await openConfigurator(page);
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1500;
    c.height = 1000;
    const x = c.getContext("2d")!;
    x.fillStyle = "#123";
    x.fillRect(0, 0, 1500, 1000);
    return c.toDataURL("image/png").split(",")[1];
  });
  await upload(page, {
    name: "grande.png",
    mimeType: "image/png",
    buffer: Buffer.from(b64, "base64"),
  });
  const labelImage = page.getByTestId("preview-stage").locator("image");
  await expect(labelImage).toHaveAttribute("href", /^blob:/);
  const original = await labelImage.getAttribute("href");
  const width = page.getByLabel("Ancho (in)");
  await width.fill("1.5");
  await width.press("Enter");
  await page.getByRole("button", { name: "Planilla", exact: true }).click();
  const sheetImage = page.getByTestId("sheet-preview").locator("image");
  // Small labels: not the full-size original, a shrunk copy.
  await expect(sheetImage).not.toHaveAttribute("href", original!);
  await expect(sheetImage).toHaveAttribute("href", /^blob:/);
  // Sized to one label as drawn (about 40 px here), not the panel's width:
  // the 64 or 128 px level, never a bigger copy the browser shrinks again.
  const href = await sheetImage.getAttribute("href");
  const longSide = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src!;
    await img.decode();
    return Math.max(img.naturalWidth, img.naturalHeight);
  }, href);
  expect(longSide).toBeLessThanOrEqual(128);
});

test("the planilla zooms and gets sharper up close", async ({ page }) => {
  await openConfigurator(page);
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 3000;
    c.height = 2000;
    const x = c.getContext("2d")!;
    x.fillStyle = "#234";
    x.fillRect(0, 0, 3000, 2000);
    return c.toDataURL("image/png").split(",")[1];
  });
  await upload(page, {
    name: "grande.png",
    mimeType: "image/png",
    buffer: Buffer.from(b64, "base64"),
  });
  await expect(
    page.getByTestId("preview-stage").locator("image"),
  ).toHaveAttribute("href", /^blob:/);
  const width = page.getByLabel("Ancho (in)");
  await width.fill("1.5");
  await width.press("Enter");
  await page.getByRole("button", { name: "Planilla", exact: true }).click();
  const size = async () => {
    const href = await page
      .getByTestId("sheet-preview")
      .locator("image")
      .getAttribute("href");
    return page.evaluate(async (src) => {
      const img = new Image();
      img.src = src!;
      await img.decode();
      return Math.max(img.naturalWidth, img.naturalHeight);
    }, href);
  };
  // Wait for the shrunk copy (the 3000 px original shows until it's made).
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
  await page.getByRole("button", { name: "Restablecer zoom" }).click();
  await expect(page.getByTestId("zoom-layer")).toHaveAttribute(
    "style",
    /scale\(1\)/,
  );

  // A trackpad pinch: many tiny Ctrl + wheel events move one step, not all.
  const box = await page.getByTestId("zoom-layer").boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.keyboard.down("Control");
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -10);
  await page.keyboard.up("Control");
  await expect(level).toHaveText("150 %");
});
