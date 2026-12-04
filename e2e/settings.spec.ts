import { expect, test } from "@playwright/test";
import {
  cleanup,
  deleteSettingsVersions,
  hasDb,
  signInAs,
} from "./fixtures/db";

test("the settings page is not found for guests", async ({ page }) => {
  expect((await page.goto("/admin/ajustes"))?.status()).toBe(404);
});

test.describe("with the staging database", () => {
  test.skip(
    !!process.env.CI || !hasDb,
    "Needs DATABASE_URL and BETTER_AUTH_SECRET (local only).",
  );
  const created = { userIds: [] as string[], orderIds: [] as string[] };
  const versions: number[] = [];
  test.afterAll(async () => {
    await deleteSettingsVersions(versions);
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

  test("the owner raises laser utilidad and the designer price follows", async ({
    context,
    page,
  }) => {
    const { userId } = await signInAs(context, "owner");
    created.userIds.push(userId);

    const priceOf = async () => {
      await page.goto("/etiquetas-laser?formato=50");
      const total = page
        .getByTestId("price-total")
        .filter({ visible: true })
        .first();
      await expect(total).toBeVisible();
      const text = await total.innerText();
      return Number(text.replace(/[^0-9.]/g, ""));
    };
    const before = await priceOf();

    await page.goto("/admin/ajustes");
    await page.getByTestId("settings-tab-laser").click();
    // Only the visible tab panel is in the accessibility tree.
    await page.getByRole("tabpanel").getByLabel("Utilidad").fill("10");
    await page.getByTestId("settings-save").click();
    await expect(page.getByTestId("settings-status")).toHaveText(
      /Cambios guardados/,
    );
    await page.getByTestId("settings-tab-historial").click();
    const row = page.getByTestId("history-row").first();
    await expect(row).toContainText("Láser · utilidad 0 % → 10 %");
    versions.push(Number((await row.innerText()).match(/Versión (\d+)/)![1]));

    const after = await priceOf();
    expect(after / before).toBeCloseTo(0.92 / 0.82, 2);

    // Restore the version in use before the test (or defaults): restoring
    // the second row brings the old price back.
    await page.goto("/admin/ajustes");
    await page.getByTestId("settings-tab-historial").click();
    const rows = page.getByTestId("history-row");
    if ((await rows.count()) > 1) {
      await rows.nth(1).getByRole("button", { name: "Restaurar" }).click();
      await page.getByRole("button", { name: "Sí, restaurar" }).click();
      await expect(page.getByTestId("settings-status")).toHaveText(
        /restaurada/,
      );
      versions.push(
        Number((await rows.first().innerText()).match(/Versión (\d+)/)![1]),
      );
      expect(await priceOf()).toBeCloseTo(before, 2);
    }
  });
});
