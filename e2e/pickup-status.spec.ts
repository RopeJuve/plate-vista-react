import { expect, test, type Browser } from "@playwright/test";

const API = "http://127.0.0.1:5099/api/v1";

const staffPage = async (browser: Browser) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/staff/pizza-eck/login");
  await page.getByLabel("Username").fill("kim");
  await page.getByLabel("Password").fill("secret1");
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page).toHaveURL(/\/bar/);
  return page;
};

/**
 * A guest pays ahead, gets their number, and sees each step the staff take without
 * touching the page, up to the handover. Their link still works after it.
 */
test("a guest follows their paid order until it is handed over", async ({ page, browser }) => {
  await page.goto("/register");
  await page.getByRole("radio", { name: "Imbiss" }).check();
  await page.getByLabel("Restaurant name").fill("Pizza Eck");
  await page.getByLabel("URL slug").fill("pizza-eck");
  await page.getByLabel("Your name").fill("Ada");
  await page.getByLabel("Email").fill("ada@eck.test");
  await page.getByLabel("Password").fill("secret1");
  await page.getByRole("button", { name: "Create restaurant" }).click();
  await expect(page).toHaveURL(/\/admin/);
  await page.request.post(`${API}/employee`, {
    data: { employee: "kim", email: "kim@eck.test", password: "secret1", position: "bar" },
  });

  const guest = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await guest.goto("/r/pizza-eck/pickup");
  await guest.getByRole("button", { name: "Add Lager to cart" }).click();
  await guest.getByRole("button", { name: /Open cart/ }).click();
  const cart = guest.getByRole("dialog", { name: "Your order" });
  await cart.getByLabel("Your name").fill("Mira");
  await cart.getByRole("button", { name: /^Pay 4,50/ }).click();
  await expect(guest.getByRole("heading", { name: "Mock Checkout" })).toBeVisible();
  const checkoutUrl = guest.url();
  await guest.getByRole("link", { name: "Pay", exact: true }).click();

  // Not a word of a number before the payment is confirmed.
  await expect(guest.getByRole("heading", { name: "Confirming your payment…" })).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Pickup 1" })).toHaveCount(0);
  await page.request.post(checkoutUrl);
  await expect(guest.getByRole("heading", { name: "Pickup 1" })).toBeVisible();
  await expect(guest.getByText("for Mira")).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Received" })).toBeVisible();
  await expect(guest.getByText("Live")).toBeVisible();

  const counter = await staffPage(browser);
  await counter.getByRole("tab", { name: "Orders" }).click();
  const ticket = counter.getByRole("article", { name: "Bar ticket for pickup 1" });
  await ticket.getByRole("button", { name: "Accept" }).click();
  await ticket.getByRole("button", { name: "Start" }).click();
  await expect(guest.getByRole("heading", { name: "Preparing" })).toBeVisible();

  // The phone loses its connection, and the order gets ready meanwhile.
  await guest.context().setOffline(true);
  await guest.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(guest.getByText(/may be out of date/)).toBeVisible();
  await ticket.getByRole("button", { name: "Ready" }).click();
  await guest.context().setOffline(false);
  await expect(guest.getByRole("heading", { name: "Ready to collect" })).toBeVisible();
  await expect(guest.getByRole("status").filter({ hasText: "Pickup 1: Ready to collect" })).toBeAttached();

  await counter.getByRole("tab", { name: "Pickups" }).click();
  await counter.getByRole("article", { name: "Pickup 1" }).getByRole("button", { name: "Hand over" }).click();
  await expect(guest.getByRole("heading", { name: "Handed over" })).toBeVisible();

  await guest.reload();
  await expect(guest.getByRole("heading", { name: "Pickup 1" })).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Handed over" })).toBeVisible();
  await expect(guest.getByRole("link", { name: "View receipt" })).toHaveAttribute("href", /^\/receipt\/.+/);

  // What was paid is no longer in the cart.
  await guest.getByRole("link", { name: "Order again" }).click();
  await expect(guest.getByRole("button", { name: "Add Lager to cart" })).toBeVisible();
  await expect(guest.getByRole("button", { name: /Open cart/ })).toHaveCount(0);

  await guest.context().close();
  await counter.context().close();
});
