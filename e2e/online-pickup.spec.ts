import { expect, test } from "@playwright/test";

/**
 * A guest orders ahead from an Imbiss without scanning or signing in. Going back
 * from the payment page or reloading keeps the cart. Pressing pay again leads to the
 * same payment, or to a new one once the guest has cancelled the first.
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

  // The browser's own way back tells the server nothing: the payment is still open.
  await guestPage.goBack();
  await guestPage.reload();
  await guestPage.getByRole("button", { name: /Open cart, 2 items/ }).click();
  await expect(order.getByLabel("Notes for Lager")).toHaveValue("No glass, please");
  await expect(order.getByLabel("Your name")).toHaveValue("Mira");
  await pay.click();
  await expect(guestPage).toHaveURL(checkoutUrl);

  await guestPage.getByRole("link", { name: "Go back" }).click();
  await expect(guestPage.getByRole("heading", { name: "Payment not completed" })).toBeVisible();
  await expect(guestPage.getByText(/Nothing was ordered/)).toBeVisible();
  await guestPage.getByRole("link", { name: "Back to your order" }).click();
  await guestPage.getByRole("button", { name: /Open cart, 2 items/ }).click();
  await expect(order.getByLabel("Notes for Lager")).toHaveValue("No glass, please");
  await pay.click();
  await expect(guestPage.getByRole("heading", { name: "Mock Checkout" })).toBeVisible();
  expect(guestPage.url()).not.toBe(checkoutUrl);
  await guest.close();
});

test("the owner pauses online ordering while a guest is choosing, and lets it go on", async ({ page, browser }) => {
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

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Pause online ordering" }).click();
  await expect(page.getByText("Online ordering is paused")).toBeVisible();

  await guestPage.getByRole("button", { name: /Open cart/ }).click();
  const order = guestPage.getByRole("dialog", { name: "Your order" });
  await order.getByLabel("Your name").fill("Mira");
  await order.getByRole("button", { name: /^Pay / }).click();
  await expect(order.getByRole("alert")).toContainText("paused online orders for now");
  await guestPage.reload();
  await expect(guestPage.getByRole("heading", { name: "Online ordering is paused" })).toBeVisible();

  await page.getByRole("button", { name: "Resume online ordering" }).click();
  await expect(page.getByText("Online ordering is on")).toBeVisible();
  await guestPage.getByRole("button", { name: "Check again" }).click();
  await guestPage.getByRole("button", { name: /Open cart, 1 item/ }).click();
  await order.getByRole("button", { name: /^Pay / }).click();
  await expect(guestPage.getByRole("heading", { name: "Mock Checkout" })).toBeVisible();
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
