import { expect, test, type Browser, type Page } from "@playwright/test";
import { inAppCheckoutUrl } from "../playwright.config";

test.use({ baseURL: inAppCheckoutUrl });

const API = "http://127.0.0.1:5099";

/** Two Lagers for Mira on a phone, on the Checkout, as a guest of a new Imbiss gets there. */
const atCheckout = async (page: Page, browser: Browser) => {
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
  await phone.goto("/r/pizza-eck/pickup");
  await phone.getByRole("button", { name: "Add Lager to cart" }).click();
  await phone.getByRole("button", { name: /Open cart/ }).click();
  await orderOf(phone).getByRole("button", { name: "Increase Lager" }).click();
  await orderOf(phone).getByLabel("Your name").fill("Mira");
  await pay(phone).click();
  await expect(phone.getByLabel("Card number")).toBeVisible();
  const pickupToken = new URL(phone.url()).pathname.split("/")[4];
  const status = async () => (await (await page.request.get(`${API}/api/v1/pickups/${pickupToken}`)).json()).status;
  return { guest, phone, status };
};

const orderOf = (page: Page) => page.getByRole("dialog", { name: "Your order" });
const pay = (page: Page) => page.getByRole("button", { name: /^Pay 9,00/ });

const typeCard = async (page: Page) => {
  await page.getByLabel("Email").fill("mira@example.test");
  await page.getByLabel("Card number").fill("4242 4242 4242 4242");
};

const expectCartKept = async (phone: Page) => {
  await expect(phone).toHaveURL(/\/r\/pizza-eck\/pickup$/);
  await phone.getByRole("button", { name: /Open cart, 2 items/ }).click();
  await expect(orderOf(phone).getByLabel("Your name")).toHaveValue("Mira");
};

test("going back cancels the payment and keeps the cart, with the page's button and with the browser's", async ({
  page,
  browser,
}) => {
  const { guest, phone, status } = await atCheckout(page, browser);
  await phone.getByRole("button", { name: "Back to your order" }).click();
  await expectCartKept(phone);
  expect(await status()).toBe("abandoned");

  // The same cart again is a new payment. A reload in between leaves it alone, and back is still back.
  await pay(phone).click();
  await expect(phone.getByLabel("Card number")).toBeVisible();
  const second = new URL(phone.url()).pathname.split("/")[4];
  const secondStatus = async () => (await (await page.request.get(`${API}/api/v1/pickups/${second}`)).json()).status;
  await phone.reload();
  await expect(phone.getByLabel("Card number")).toBeVisible();
  expect(await secondStatus()).toBe("awaiting_payment");

  await phone.goBack();
  await expectCartKept(phone);
  expect(await secondStatus()).toBe("abandoned");
  await guest.close();
});

test("the browser's own way back just after paying leads to the confirmation", async ({ page, browser }) => {
  const { guest, phone } = await atCheckout(page, browser);
  // Stripe has the payment, but its answer doesn't reach the page.
  await phone.route(/\/__e2e\/checkout\/.*\/pay$/, async (route) => {
    await route.fetch();
  });
  await typeCard(phone);
  const paid = phone.waitForRequest(/\/pay$/);
  await pay(phone).click();
  await paid;
  await expect(phone.getByRole("button", { name: "Paying…" })).toBeVisible();
  await phone.waitForTimeout(500);

  await phone.goBack();

  await expect(phone.getByRole("heading", { name: "Pickup 1" })).toBeVisible();
  await guest.close();
});

test("a guest who comes back from another site, or leaves for one, keeps their payment", async ({ page, browser }) => {
  const { guest, phone, status } = await atCheckout(page, browser);
  const checkoutUrl = phone.url();
  // As to a bank and back to the return address.
  await phone.goto(`${API}/health`);
  await phone.goto(checkoutUrl);
  await expect(phone.getByLabel("Card number")).toBeVisible();

  await phone.goBack();
  await expect(phone).toHaveURL(`${API}/health`);
  expect(await status()).toBe("awaiting_payment");
  await phone.goBack();
  await expect(phone.getByLabel("Card number")).toBeVisible();
  expect(await status()).toBe("awaiting_payment");
  await guest.close();
});

test("a payment that is cancelled or paid in another tab takes the fields away", async ({ page, browser }) => {
  const { guest, phone } = await atCheckout(page, browser);
  const other = await guest.newPage();
  await other.goto(phone.url());
  await expect(other.getByLabel("Card number")).toBeVisible();
  await phone.getByRole("button", { name: "Back to your order" }).click();

  await expect(other.getByRole("heading", { name: "This payment was stopped" })).toBeFocused({ timeout: 20_000 });
  await expect(other.getByLabel("Card number")).toHaveCount(0);

  await expectCartKept(phone);
  await pay(phone).click();
  await expect(phone.getByLabel("Card number")).toBeVisible();
  await other.goto(phone.url());
  await expect(other.getByLabel("Card number")).toBeVisible();
  await typeCard(phone);
  await pay(phone).click();
  await page.request.post(`${API}/stripe/${new URL(other.url()).pathname.split("/")[4]}`);

  await expect(other.getByRole("heading", { name: /This order is already paid|Pickup 1/ })).toBeVisible({ timeout: 20_000 });
  await expect(other.getByLabel("Card number")).toHaveCount(0);
  await guest.close();
});

test("after a lost connection the page finds out what happened before the guest can pay again", async ({
  page,
  browser,
}) => {
  const { guest, phone } = await atCheckout(page, browser);
  await typeCard(phone);
  await guest.setOffline(true);
  await pay(phone).click();
  await expect(phone.getByRole("heading", { name: "We couldn't check your payment" })).toBeFocused();
  await expect(pay(phone)).toHaveCount(0);

  await guest.setOffline(false);

  await expect(phone.getByRole("alert")).toContainText("That payment didn't go through.");
  await typeCard(phone);
  await pay(phone).click();
  await expect(phone.getByRole("heading", { name: "Confirming your payment…" })).toBeVisible();
  await guest.close();
});
