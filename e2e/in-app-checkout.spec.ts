import { expect, test, type Page } from "@playwright/test";
import { inAppCheckoutUrl } from "../playwright.config";

test.use({ baseURL: inAppCheckoutUrl });

const pay = (page: Page) => page.getByRole("button", { name: /^Pay 9,00/ });

/**
 * A guest pays for a Pickup without leaving the app. The fields are a stand-in for Stripe's
 * (`src/mocks/FakePaymentFields.tsx`), and so is the server that takes the payment.
 */
test("a guest pays for their order in the app, after a reload and a declined card", async ({ page, browser }) => {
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
  const phone = await guest.newPage();
  const toStripe: string[] = [];
  phone.on("request", (request) => {
    if (/stripe\.com/.test(request.url())) {
      toStripe.push(request.url());
    }
  });
  await phone.goto("/r/pizza-eck/pickup");
  await phone.getByRole("button", { name: "Add Lager to cart" }).click();
  await phone.getByRole("button", { name: /Open cart/ }).click();
  const order = phone.getByRole("dialog", { name: "Your order" });
  await order.getByRole("button", { name: "Increase Lager" }).click();
  await order.getByLabel("Your name").fill("Mira");
  await order.getByRole("button", { name: /^Pay 9,00/ }).dblclick();

  await expect(phone.getByRole("heading", { name: "Pay for your order" })).toBeVisible();
  await expect(phone).toHaveURL(/\/r\/pizza-eck\/pickup\/[0-9a-f]{32}\/checkout$/);
  const checkoutUrl = phone.url();
  await expect(phone.getByText("Pickup for Mira")).toBeVisible();

  // The browser's own way back and a reload leave the payment alone: pay leads to the same one.
  await phone.goBack();
  await phone.getByRole("button", { name: /Open cart, 2 items/ }).click();
  await order.getByRole("button", { name: /^Pay 9,00/ }).click();
  await expect(phone).toHaveURL(checkoutUrl);
  await phone.reload();

  await phone.getByLabel("Email").fill("mira@example.test");
  await phone.getByLabel("Card number").fill("4000 0000 0000 0002");
  await pay(phone).click();
  await expect(phone.getByRole("alert")).toHaveText("Your card was declined.");
  await phone.getByLabel("Card number").fill("4242 4242 4242 4242");
  await pay(phone).click();

  // Not a word of being paid before the server has heard of it from Stripe.
  await expect(phone.getByRole("heading", { name: "Confirming your payment…" })).toBeVisible();
  await expect(phone.getByRole("heading", { name: "Pickup 1" })).toHaveCount(0);
  const pickupToken = new URL(checkoutUrl).pathname.split("/")[4];
  await page.request.post(`http://127.0.0.1:5099/stripe/${pickupToken}`);
  await expect(phone.getByRole("heading", { name: "Pickup 1" })).toBeVisible();

  // Back at the Checkout's address there is nothing left to pay, and the cart is empty.
  await phone.goto(checkoutUrl);
  await expect(phone.getByRole("heading", { name: "Pickup 1" })).toBeVisible();
  await phone.goto("/r/pizza-eck/pickup");
  await expect(phone.getByRole("button", { name: "Add Lager to cart" })).toBeVisible();
  await expect(phone.getByRole("button", { name: /Open cart/ })).toHaveCount(0);
  expect(toStripe).toEqual([]);
  await guest.close();
});
