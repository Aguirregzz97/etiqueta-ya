import { expect, test } from "@playwright/test";
import { noStaging } from "./fixtures/env";
import { makePdf } from "./fixtures/make-pdf";
import {
  cleanup,
  deleteSettingsVersionsAfter,
  hasDb,
  maxSettingsVersionId,
  signInAs,
} from "./fixtures/db";

test("the settings page is not found for guests", async ({ page }) => {
  expect((await page.goto("/admin/ajustes"))?.status()).toBe(404);
});

test.describe("with the staging database", () => {
  test.skip(
    noStaging || !hasDb,
    "Needs DATABASE_URL and BETTER_AUTH_SECRET (local, or the Staging tests workflow).",
  );
  const created = { userIds: [] as string[], orderIds: [] as string[] };
  let versionSnapshot: number | null = null;
  test.afterAll(async () => {
    if (versionSnapshot !== null)
      await deleteSettingsVersionsAfter(versionSnapshot);
    await cleanup(created);
  });

  test("staff can look but not change", async ({ context, page }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    await page.goto("/admin/ajustes");
    await expect(
      page.getByText(
        "Solo el dueño puede cambiar los ajustes. Tú puedes verlos.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("tabpanel").getByLabel("Utilidad"),
    ).toBeDisabled();
  });

  test("the waiver and the Tienda sheets section are in Ajustes", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "staff");
    created.userIds.push(userId);
    await page.goto("/admin/ajustes");
    const panel = page.getByRole("tabpanel");
    // Whatever amount is saved; the field is there.
    await expect(panel.getByLabel("Sin cargo por trabajo desde")).toBeVisible();
    await page.getByTestId("settings-tab-laser").click();
    await expect(panel.getByLabel("Sin cargo por trabajo desde")).toBeVisible();
    await page.getByTestId("settings-tab-tienda").click();
    await expect(
      panel.getByText("Hojas de etiquetas para tu impresora").first(),
    ).toBeVisible();
    await expect(panel.getByLabel("Hojas por paquete")).toBeVisible();
  });

  test("the owner raises laser utilidad and the designer price follows", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "owner");
    created.userIds.push(userId);

    versionSnapshot ??= await maxSettingsVersionId();

    const priceOf = async () => {
      await page.goto("/etiquetas-en-hoja?formato=50");
      await page.waitForLoadState("networkidle");
      // Prices show once there's a design.
      await page.getByTestId("file-input").setInputFiles({
        name: "logo.pdf",
        mimeType: "application/pdf",
        buffer: makePdf(108, 72),
      });
      const total = page
        .getByTestId("price-total")
        .filter({ visible: true })
        .first();
      await expect(total).toBeVisible();
      const text = await total.innerText();
      return Number(text.replace(/[^0-9.]/g, ""));
    };
    const saveUtilidad = async (percent: string) => {
      await page.goto("/admin/ajustes");
      await page.getByTestId("settings-tab-laser").click();
      // Only the visible tab panel is in the accessibility tree.
      await page.getByRole("tabpanel").getByLabel("Utilidad").fill(percent);
      await page.getByTestId("settings-save").click();
      await expect(page.getByTestId("settings-status")).toHaveText(
        /Cambios guardados/,
      );
      await page.getByTestId("settings-tab-historial").click();
      await expect(page.getByTestId("history-row").first()).toContainText(
        new RegExp(`Láser · utilidad .+ → ${percent} %`),
      );
    };

    await saveUtilidad("5");
    const at5 = await priceOf();
    await saveUtilidad("10");
    const at10 = await priceOf();
    // Utilidad applies to the sheets only: take out the job charge
    // (the default 150 MXN, plus IVA) before comparing.
    const job = 150 * 1.16;
    expect((at10 - job) / (at5 - job)).toBeCloseTo(0.87 / 0.82, 2);

    // Restore the 5 % version (second history row): its price comes back.
    await page.goto("/admin/ajustes");
    await page.getByTestId("settings-tab-historial").click();
    const rows = page.getByTestId("history-row");
    await rows.nth(1).getByRole("button", { name: "Restaurar" }).click();
    await page.getByRole("button", { name: "Sí, restaurar" }).click();
    await expect(page.getByTestId("settings-status")).toHaveText(/restaurada/);
    // The restored version is in use, exactly.
    await page.goto("/admin/ajustes");
    await page.getByTestId("settings-tab-laser").click();
    await expect(page.getByRole("tabpanel").getByLabel("Utilidad")).toHaveValue(
      "5",
    );
    // And the price follows it. Compared as a ratio, not to `at5` in pesos:
    // Banxico's rate (laser sheets cost USD) can move between the quotes,
    // which scales both prices alike.
    const restored = await priceOf();
    expect((restored - job) / (at10 - job)).toBeCloseTo(0.82 / 0.87, 2);
  });

  test("the owner sets who gets the new-order email", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "owner");
    created.userIds.push(userId);
    versionSnapshot ??= await maxSettingsVersionId();

    await page.goto("/admin/ajustes");
    await page.getByTestId("settings-tab-avisos").click();
    const panel = page.getByRole("tabpanel");
    await panel.getByRole("button", { name: "Agregar correo" }).click();
    await expect(
      panel.getByText("Escribe un correo o quita la fila."),
    ).toBeVisible();
    await expect(page.getByTestId("settings-tab-error-avisos")).toBeVisible();
    await expect(page.getByTestId("settings-tab-error-laser")).toHaveCount(0);
    await panel.getByRole("textbox", { name: "Correo 1" }).fill("no-es-correo");
    await expect(panel.getByText("Escribe un correo válido.")).toBeVisible();
    await expect(page.getByTestId("settings-save")).toBeDisabled();

    await panel
      .getByRole("textbox", { name: "Correo 1" })
      .fill("Ventas@Example.com");
    await panel.getByRole("button", { name: "Agregar correo" }).click();
    await panel
      .getByRole("textbox", { name: "Correo 2" })
      .fill("taller@example.com");
    await expect(page.getByTestId("settings-tab-error-avisos")).toHaveCount(0);
    await page.getByTestId("settings-save").click();
    await expect(page.getByTestId("settings-status")).toHaveText(
      /Cambios guardados/,
    );
    await page.getByTestId("settings-tab-historial").click();
    await expect(page.getByTestId("history-row").first()).toContainText(
      "Avisos · correos ninguno → ventas@example.com, taller@example.com",
    );
  });
});
