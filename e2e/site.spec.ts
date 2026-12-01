import { expect, test } from "@playwright/test";

test("the old configurator address redirects", async ({ page }) => {
  const response = await page.goto("/configurador");
  expect(response?.url()).toMatch(/\/etiquetas-digitales$/);
  await expect(
    page.getByRole("heading", { level: 1, name: /etiquetas digitales/i }),
  ).toBeAttached();
});
