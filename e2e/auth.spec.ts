import { expect, test } from "@playwright/test";

test("signed out, the header offers sign-in", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("banner").getByRole("button", { name: "Iniciar sesión" }),
  ).toBeVisible();
});

test("a failed sign-in shows a notice and cleans the address", async ({
  page,
}) => {
  await page.goto("/hojas-laser?auth=error");
  await expect(page.getByTestId("auth-notice")).toContainText(
    "No pudimos iniciar sesión con Google. Intenta de nuevo.",
  );
  await expect(page).toHaveURL(/\/hojas-laser$/);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("sign-in is an icon button in the header", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("banner").getByRole("button", { name: "Iniciar sesión" }),
    ).toBeVisible();
  });
});

test("signed out, /cuenta sends you home with a sign-in prompt", async ({
  page,
}) => {
  await page.goto("/cuenta");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("auth-notice")).toContainText(
    "Inicia sesión para ver tu cuenta.",
  );
});
