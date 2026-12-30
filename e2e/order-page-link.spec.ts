import { expect, test } from "@playwright/test";

/** Long enough to need four lines on the card, which still has to fit on one page. */
const NAME = "Ristorante Pizzeria Donaudampfschifffahrtsgesellschaft am Hauptbahnhof";

/**
 * The owner of an Imbiss takes the order page's address for the website and prints
 * its QR code for the window. A guest who follows the address gets the menu.
 */
test("the owner shares the order page and a guest opens it", async ({ page, browser, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/register");
  await page.getByRole("radio", { name: "Imbiss" }).check();
  await page.getByLabel("Restaurant name").fill(NAME);
  await page.getByLabel("URL slug").fill("pizza-eck");
  await page.getByLabel("Your name").fill("Ada");
  await page.getByLabel("Email").fill("ada@eck.test");
  await page.getByLabel("Password").fill("secret1");
  await page.getByRole("button", { name: "Create restaurant" }).click();

  await page.getByRole("link", { name: "Settings" }).click();
  const orderPage = page.getByRole("region", { name: "Order page" });
  await orderPage.getByRole("button", { name: "Copy link" }).click();
  await expect(orderPage.getByText("Link copied")).toBeVisible();
  const address = await page.evaluate(() => navigator.clipboard.readText());
  expect(new URL(address).pathname).toBe("/r/pizza-eck/pickup");

  // On paper there is the card and nothing of the dashboard around it.
  await expect(orderPage.getByRole("img", { name: "QR code for your order page" })).toBeVisible();
  const sheet = page.locator(".print-sheet");
  await expect(sheet).toBeHidden();
  await page.emulateMedia({ media: "print" });
  await expect(sheet.getByText(NAME)).toBeVisible();
  await expect(sheet.locator("img")).toBeVisible();
  await expect(page.locator("#root")).toBeHidden();
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);

  const guest = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const guestPage = await guest.newPage();
  await guestPage.goto(address);
  await expect(guestPage.getByRole("button", { name: "Add Lager to cart" })).toBeVisible();
  await guest.close();
});
