import { expect, test } from "@playwright/test";

/**
 * An Imbiss starts without tables: nothing in the dashboard mentions them, and
 * old links to them lead to the overview. The owner can switch tables on later.
 */
test("an Imbiss has no tables until its owner switches them on", async ({ page }) => {
  await page.goto("/register");
  await page.getByRole("radio", { name: "Imbiss" }).check();
  await page.getByLabel("Restaurant name").fill("Pizza Eck");
  await page.getByLabel("URL slug").fill("pizza-eck");
  await page.getByLabel("Your name").fill("Ada");
  await page.getByLabel("Email").fill("ada@eck.test");
  await page.getByLabel("Password").fill("secret1");
  await page.getByRole("button", { name: "Create restaurant" }).click();

  await expect(page.getByRole("button", { name: "Add a menu item" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a table" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Tables" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "QR Codes" })).toHaveCount(0);

  await page.goto("/admin/qrcodes");
  await expect(page).toHaveURL(/\/admin\/overview$/);

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("switch", { name: "Pickup" }).click();
  await expect(page.getByRole("alert")).toHaveText(/Switch tables on first/);
  await page.getByRole("switch", { name: "Tables" }).click();
  await page.getByRole("link", { name: "Tables" }).click();
  await expect(page.getByRole("heading", { name: "Tables", level: 1 })).toBeVisible();

  // Still on after a reload.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Tables", level: 1 })).toBeVisible();
});
