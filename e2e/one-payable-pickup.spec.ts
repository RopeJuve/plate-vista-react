import { expect, test, type BrowserContext, type Page } from "@playwright/test";

/** A guest's phone at Pizza Eck, an Imbiss that takes orders online. */
const guestOf = async (page: Page, newContext: () => Promise<BrowserContext>) => {
  await page.goto("/register");
  await page.getByRole("radio", { name: "Imbiss" }).check();
  await page.getByLabel("Restaurant name").fill("Pizza Eck");
  await page.getByLabel("URL slug").fill("pizza-eck");
  await page.getByLabel("Your name").fill("Ada");
  await page.getByLabel("Email").fill("ada@eck.test");
  await page.getByLabel("Password").fill("secret1");
  await page.getByRole("button", { name: "Create restaurant" }).click();
  await expect(page).toHaveURL(/\/admin/);
  return newContext();
};

const orderOf = (page: Page) => page.getByRole("dialog", { name: "Your order" });

const openOrder = async (page: Page) => {
  await page.getByRole("button", { name: /Open cart/ }).click();
  return orderOf(page);
};

/** One Lager for Mira, with the cart open and ready to pay. */
const fillCart = async (guest: BrowserContext) => {
  const page = await guest.newPage();
  await page.goto("/r/pizza-eck/pickup");
  await page.getByRole("button", { name: "Add Lager to cart" }).click();
  await (await openOrder(page)).getByLabel("Your name").fill("Mira");
  return page;
};

const pay = (page: Page) => orderOf(page).getByRole("button", { name: /^Pay / }).click();

const atCheckout = async (page: Page) => {
  await expect(page.getByRole("heading", { name: "Mock Checkout" })).toBeVisible();
  return page.url();
};

/** The browser's own way back. It shows the page as it was left, or loads it again with the order closed. */
const backToOrder = async (page: Page) => {
  await page.goBack();
  if (!(await orderOf(page).isVisible())) {
    await openOrder(page);
  }
};

const phone = { viewport: { width: 390, height: 844 } };

test("a changed cart ends the first payment before it starts another", async ({ page, browser }) => {
  const guest = await guestOf(page, () => browser.newContext(phone));
  const order = await fillCart(guest);
  await pay(order);
  const first = await atCheckout(order);

  await backToOrder(order);
  await orderOf(order).getByRole("button", { name: "Increase Lager" }).click();
  await pay(order);

  expect(await atCheckout(order)).not.toBe(first);
  await expect(order.getByText("900 cents")).toBeVisible();
  // The first one can't be paid any more: its page says that it ended.
  const old = await guest.newPage();
  await old.goto(new URL(first).searchParams.get("page")!);
  await expect(old.getByRole("heading", { name: "Payment not completed" })).toBeVisible();
  await guest.close();
});

test("a changed cart leads to the first order when that one is paid already", async ({ page, browser }) => {
  const guest = await guestOf(page, () => browser.newContext(phone));
  const order = await fillCart(guest);
  await pay(order);
  const first = await atCheckout(order);
  await page.request.post(first);

  await backToOrder(order);
  await orderOf(order).getByRole("button", { name: "Increase Lager" }).click();
  await pay(order);

  await expect(order.getByRole("heading", { name: "Pickup 1" })).toBeVisible();
  await order.goto("/r/pizza-eck/pickup");
  await expect(order.getByRole("button", { name: "Add Lager to cart" })).toBeVisible();
  await expect(order.getByRole("button", { name: /Open cart/ })).toHaveCount(0);
  await guest.close();
});

test("two tabs that pay at once leave one payable order", async ({ page, browser }) => {
  const guest = await guestOf(page, () => browser.newContext(phone));
  const one = await fillCart(guest);
  const two = await guest.newPage();
  await two.goto("/r/pizza-eck/pickup");
  await (await openOrder(two)).getByRole("button", { name: "Increase Lager" }).click();
  // Slow enough that both are on their way at the same time.
  await guest.route(/\/pickups$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });

  await Promise.all([pay(one), pay(two)]);

  const checkouts = await Promise.all([atCheckout(one), atCheckout(two)]);
  const pages = checkouts.map((url) => new URL(url).searchParams.get("page")!);
  const states = await Promise.all(
    pages.map(async (url) => {
      const { status } = await (
        await page.request.get(`http://127.0.0.1:5099/api/v1/pickups/${url.split("/").pop()}`)
      ).json();
      return status;
    })
  );
  expect(states.sort()).toEqual(["abandoned", "awaiting_payment"]);
  await guest.close();
});

test("a second tab hears that the order is paid", async ({ page, browser }) => {
  const guest = await guestOf(page, () => browser.newContext(phone));
  const order = await fillCart(guest);
  const other = await guest.newPage();
  await other.goto("/r/pizza-eck/pickup");
  await expect(other.getByRole("button", { name: /Open cart, 1 item/ })).toBeVisible();

  await pay(order);
  const checkout = await atCheckout(order);
  await page.request.post(checkout);
  await order.getByRole("link", { name: "Pay", exact: true }).click();
  await expect(order.getByRole("heading", { name: "Pickup 1" })).toBeVisible();

  await expect(other.getByText("Your order is paid.")).toBeVisible();
  await expect(other.getByRole("button", { name: /Open cart/ })).toHaveCount(0);
  await other.getByRole("link", { name: "See your order" }).click();
  await expect(other.getByRole("heading", { name: "Pickup 1" })).toBeVisible();
  await guest.close();
});

test("an order that is paid already leads to its page, also before the payment is confirmed", async ({ page, browser }) => {
  const guest = await guestOf(page, () => browser.newContext(phone));
  const order = await fillCart(guest);
  await pay(order);
  const checkout = await atCheckout(order);
  // Paid on Stripe's page, whose word for it is still on its way, and then back with the browser.
  await page.request.get(`${checkout}&pay`, { maxRedirects: 0 });

  await backToOrder(order);
  await pay(order);

  await expect(order.getByRole("heading", { name: "Pickup 1" })).toBeVisible();
  await guest.close();
});

test("a bank debit that is still processed keeps the guest from paying again", async ({ page, browser }) => {
  const guest = await guestOf(page, () => browser.newContext(phone));
  const order = await fillCart(guest);
  await pay(order);
  const checkout = await atCheckout(order);
  await page.request.get(`${checkout}&debit`, { maxRedirects: 0 });

  await backToOrder(order);
  await pay(order);

  await expect(orderOf(order).getByRole("alert")).toContainText("please don't pay again");
  await expect(orderOf(order).getByRole("button", { name: /^Pay / })).toHaveCount(0);
  await page.request.post(checkout);
  await orderOf(order).getByRole("link", { name: "See your order" }).click();
  await expect(order.getByRole("heading", { name: "Pickup 1" })).toBeVisible();
  await guest.close();
});
