import { expect, test, type Page } from "@playwright/test";
import { inAppCheckoutUrl } from "../playwright.config";
import { API, atCheckout, atTable, billOf, newPhone, pay, payOnline, typeCard } from "./guestAtTable";

test.use({ baseURL: inAppCheckoutUrl });

/** Another Lager goes onto the bill. */
const orderAgain = async (phone: Page) => {
  await phone.keyboard.press("Escape");
  await phone.getByRole("button", { name: "Add Lager to cart" }).click();
  await phone.getByRole("button", { name: /Open cart/ }).click();
  await phone.getByRole("button", { name: "Order now" }).click();
  await phone.getByRole("button", { name: "Bill" }).click();
  await expect(billOf(phone).getByRole("button", { name: /^Pay online 9,00/ })).toBeEnabled();
};

test("a guest pays their table's bill in the app, after a reload and a declined card", async ({ page, browser }) => {
  const { phone, tablePath, sessionId } = await atCheckout(page, browser);
  await expect(phone).toHaveURL(new RegExp(`${tablePath}/checkout$`));
  await expect(phone.getByText("Table 9")).toBeVisible();
  await expect(phone.getByRole("list", { name: "What you pay for" })).toContainText(/1×Lager/);
  await phone.reload();

  await typeCard(phone);
  await phone.getByLabel("Card number").fill("4000 0000 0000 0002");
  await pay(phone).click();
  await expect(phone.getByRole("alert")).toHaveText("Your card was declined.");
  await phone.getByLabel("Card number").fill("4242 4242 4242 4242");
  await pay(phone).click();

  // No receipt before the server has heard of the payment from Stripe.
  await expect(phone.getByText(/Confirming your payment/)).toBeVisible();
  await expect(phone).not.toHaveURL(/\/receipt\//);
  await page.request.post(`${API}/stripe/${sessionId}`);
  await expect(phone).toHaveURL(/\/receipt\//);

  // Back at the Checkout's address there is nothing left to pay.
  await phone.goto(`${tablePath}/checkout`);
  await expect(phone).toHaveURL(/\/receipt\//);
});

test("another phone at the table opens the same Checkout and pays on it", async ({ page, browser }) => {
  const { phone, tablePath, sessionId, joinCode } = await atCheckout(page, browser);
  const friend = await newPhone(browser);
  // Who has not joined the table is led to it, and joins it there.
  await friend.goto(`${tablePath}/checkout`);
  await expect(friend).toHaveURL(new RegExp(`${tablePath}$`));
  await friend.getByLabel(/code/i).fill(await joinCode());
  await friend.keyboard.press("Enter");
  await friend.getByRole("button", { name: "Continue to payment" }).click();

  await expect(friend.getByRole("heading", { name: "Pay your bill" })).toBeVisible();
  await typeCard(friend);
  await pay(friend).click();
  await expect(friend.getByText(/Confirming your payment/)).toBeVisible();
  await page.request.post(`${API}/stripe/${sessionId}`);

  await expect(friend).toHaveURL(/\/receipt\//);
  await expect(phone.getByLabel("Card number")).toHaveCount(0, { timeout: 20_000 });
});

test("going back cancels the payment and the table can order again, with the page's button and the browser's", async ({
  page,
  browser,
}) => {
  const { phone, tablePath } = await atCheckout(page, browser);
  await phone.getByRole("button", { name: "Back to your bill" }).click();

  await expect(phone).toHaveURL(new RegExp(`${tablePath}$`));
  await expect(payOnline(phone)).toBeEnabled();

  await payOnline(phone).click();
  await expect(pay(phone)).toBeVisible();
  await phone.goBack();

  await expect(phone).toHaveURL(new RegExp(`${tablePath}$`));
  await expect(payOnline(phone)).toBeEnabled();
  await orderAgain(phone);
});

test("going back just after paying leads to the receipt", async ({ page, browser }) => {
  const { phone } = await atCheckout(page, browser);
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

  await expect(phone).toHaveURL(/\/receipt\//);
});

test("coming back from another site keeps the payment", async ({ page, browser }) => {
  const { phone, tablePath } = await atCheckout(page, browser);
  await phone.goto(`${API}/health`);
  await phone.goto(`${tablePath}/checkout`);
  await expect(pay(phone)).toBeVisible();

  await phone.goBack();
  await expect(phone).toHaveURL(`${API}/health`);
  await phone.goto(tablePath);

  await expect(phone.getByRole("button", { name: "Continue to payment" })).toBeVisible();
});

test("a payment that runs on the hosted page is continued there", async ({ page, browser }) => {
  const { phone, tablePath, sessionId } = await atTable(page, browser);
  await phone.evaluate(
    async ([api, id]) => {
      const token = localStorage.getItem("guestToken:qr-9");
      await fetch(`${api}/api/v1/sessions/${id}/online-payment`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    },
    [API, sessionId]
  );

  // From the banner, and at the Checkout's own address.
  await phone.keyboard.press("Escape");
  await phone.getByRole("button", { name: "Continue to payment" }).click();
  await expect(phone.getByRole("heading", { name: "Mock Checkout" })).toBeVisible();
  await phone.goto(`${tablePath}/checkout`);
  await expect(phone.getByRole("heading", { name: "Mock Checkout" })).toBeVisible();

  await phone.getByRole("link", { name: "Pay", exact: true }).click();
  await page.request.post(`${API}/stripe/${sessionId}`);
  await expect(phone).toHaveURL(/\/receipt\//);
});
