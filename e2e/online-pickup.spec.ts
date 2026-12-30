import { expect, test } from "@playwright/test";

/**
 * A guest orders ahead from an Imbiss without scanning or signing in. Going back
 * from the payment page or reloading keeps the cart, and pressing pay again leads
 * to the same payment.
 */
test("a guest orders ahead and gets to the payment page, once", async ({ page, browser }) => {
  await page.goto("/register");
  await page.getByRole("radio", { name: "Imbiss" }).check();
  await page.getByLabel("Restaurant name").fill("Pizza Eck");
  await page.getByLabel("URL slug").fill("pizza-eck");
  await page.getByLabel("Your name").fill("Ada");
  await page.getByLabel("Email").fill("ada@eck.test");
  await page.getByLabel("Password").fill("secret1");
  await page.getByRole("button", { name: "Create restaurant" }).click();
  await expect(page).toHaveURL(/\/admin/);

  const guest = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const guestPage = await guest.newPage();
  await guestPage.goto("/r/pizza-eck/pickup");
  await guestPage.getByRole("button", { name: "Add Lager to cart" }).click();
  await guestPage.getByRole("button", { name: /Open cart/ }).click();
  const order = guestPage.getByRole("dialog", { name: "Your order" });
  await order.getByRole("button", { name: "Increase Lager" }).click();
  await order.getByRole("button", { name: "Note" }).click();
  await order.getByLabel("Notes for Lager").fill("No glass, please");
  await order.getByLabel("Your name").fill("Mira");
  const pay = order.getByRole("button", { name: /^Pay 9,00/ });
  await pay.dblclick();

  await expect(guestPage.getByRole("heading", { name: "Mock Checkout" })).toBeVisible();
  await expect(guestPage.getByText("900 cents")).toBeVisible();
  const checkoutUrl = guestPage.url();

  await guestPage.getByRole("link", { name: "Go back" }).click();
  await expect(guestPage.getByRole("heading", { name: "Payment not completed" })).toBeVisible();
  await guestPage.getByRole("link", { name: "Back to your order" }).click();
  await guestPage.reload();
  await guestPage.getByRole("button", { name: /Open cart, 2 items/ }).click();
  await expect(order.getByLabel("Notes for Lager")).toHaveValue("No glass, please");
  await expect(order.getByLabel("Your name")).toHaveValue("Mira");
  await pay.click();
  await expect(guestPage).toHaveURL(checkoutUrl);
  await guest.close();
});

test("a restaurant without pickup says so before a cart is filled", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Restaurant name").fill("Harbor");
  await page.getByLabel("URL slug").fill("harbor");
  await page.getByLabel("Your name").fill("Ada");
  await page.getByLabel("Email").fill("ada@harbor.test");
  await page.getByLabel("Password").fill("secret1");
  await page.getByRole("button", { name: "Create restaurant" }).click();
  await expect(page).toHaveURL(/\/admin/);

  await page.goto("/r/harbor/pickup");

  await expect(page.getByRole("heading", { name: "No online orders here" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Add/ })).toHaveCount(0);
});
