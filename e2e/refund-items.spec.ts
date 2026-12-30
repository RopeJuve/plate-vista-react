import { expect, test, type Browser } from "@playwright/test";

const API = "http://127.0.0.1:5099/api/v1";

const staffPage = async (browser: Browser, name: string) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/staff/pizza-eck/login");
  await page.getByLabel("Username").fill(name);
  await page.getByLabel("Password").fill("secret1");
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page).toHaveURL(/\/bar/);
  return page;
};

/**
 * One of two pizzas can't be made. The owner refunds just that one, over a connection that fails twice: first
 * the request is lost, then the answer. It is refunded once, and the guest is handed the rest.
 */
test("an owner refunds one item, and the rest is made and handed over", async ({ page, browser, request }) => {
  await page.goto("/register");
  await page.getByRole("radio", { name: "Imbiss" }).check();
  await page.getByLabel("Restaurant name").fill("Pizza Eck");
  await page.getByLabel("URL slug").fill("pizza-eck");
  await page.getByLabel("Your name").fill("Ada");
  await page.getByLabel("Email").fill("ada@eck.test");
  await page.getByLabel("Password").fill("secret1");
  await page.getByRole("button", { name: "Create restaurant" }).click();
  await expect(page).toHaveURL(/\/admin/);
  const pizza = await (await request.post(`${API}/categories`, { data: { name: "Pizza", station: "kitchen" } })).json();
  await request.post(`${API}/menu-items`, { data: { title: "Margherita", priceCents: 900, categoryId: pizza._id } });
  for (const [employee, position] of [["kim", "bar"], ["noor", "kitchen"]]) {
    await request.post(`${API}/employee`, { data: { employee, email: `${employee}@eck.test`, password: "secret1", position } });
  }

  const guest = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await guest.goto("/r/pizza-eck/pickup");
  await guest.getByRole("button", { name: "Add Lager to cart" }).click();
  await guest.getByRole("tab", { name: "Pizza" }).click();
  await guest.getByRole("button", { name: "Add Margherita to cart" }).click();
  await guest.getByRole("button", { name: /Open cart/ }).click();
  const cart = guest.getByRole("dialog", { name: "Your order" });
  await cart.getByRole("button", { name: "Increase Margherita" }).click();
  await cart.getByLabel("Your name").fill("Mira");
  await cart.getByRole("button", { name: /^Pay 22,50/ }).click();
  await expect(guest.getByRole("heading", { name: "Mock Checkout" })).toBeVisible();
  const checkoutUrl = guest.url();
  await guest.getByRole("link", { name: "Pay", exact: true }).click();
  await page.request.post(checkoutUrl);
  await expect(guest.getByRole("heading", { name: "Pickup 1" })).toBeVisible();

  const kitchen = await staffPage(browser, "noor");
  await kitchen.getByRole("tab", { name: "Orders" }).click();
  const food = kitchen.getByRole("article", { name: "Kitchen ticket for pickup 1" });
  const drinks = kitchen.getByRole("article", { name: "Bar ticket for pickup 1" });
  await expect(food.getByRole("list", { name: "Items" })).toContainText("2×Margherita");
  await food.getByRole("button", { name: "Accept" }).click();
  await food.getByRole("button", { name: "Start" }).click();
  const counter = await staffPage(browser, "kim");

  // Neither the request nor, after a reload, the answer to its repetition gets through.
  const refundsUrl = /\/sessions\/[^/]+\/refunds$/;
  const sent: unknown[] = [];
  await page.route(refundsUrl, async (route) => {
    if (route.request().method() !== "POST") {
      return route.continue();
    }
    sent.push(route.request().postDataJSON());
    if (sent.length > 1) {
      await route.fetch();
    }
    return route.abort();
  });
  await page.goto("/admin/orders");
  await page.getByRole("button", { name: "Refunds of Pickup 1" }).click();
  await page.getByRole("button", { name: "Refund", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: "Refund Pickup 1?" });
  await confirm.getByRole("button", { name: "Increase Margherita" }).click();
  await confirm.getByLabel("Reason").fill("Out of dough");
  await confirm.getByRole("button", { name: /^Refund 9,00/ }).click();
  await expect(confirm.getByRole("alert")).toContainText("No answer from the server");
  await expect(food.getByRole("list", { name: "Items" })).toContainText("2×Margherita");

  await page.reload();
  await page.getByRole("button", { name: "Refunds of Pickup 1" }).click();
  await page.getByRole("button", { name: "Send the refund again" }).click();
  await expect(confirm.getByRole("list", { name: "Items to refund" })).toContainText("1×Margherita");
  await confirm.getByRole("button", { name: "Send again" }).click();
  const details = page.getByRole("dialog", { name: "Pickup 1", exact: true });
  await expect(details.getByText("The refund that got no answer did reach the server.")).toBeVisible();
  await expect(details.getByRole("listitem", { name: /^Refund of 9,00/ })).toHaveCount(1);
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);

  // What is refunded can't be chosen again; the rest can.
  await details.getByRole("button", { name: "Refund", exact: true }).click();
  await expect(confirm).toContainText("1 of 2 refunded");
  await confirm.getByRole("button", { name: "Increase Margherita" }).click();
  await expect(confirm.getByRole("button", { name: "Increase Margherita" })).toBeDisabled();
  await confirm.getByRole("button", { name: "Cancel" }).click();

  // The kitchen goes on with what is left, and is not told why or how much was given back.
  await expect(kitchen.getByText("Pickup 1: leave out 1× Margherita (refunded)")).toBeVisible();
  await expect(food.getByRole("list", { name: "Items" })).toContainText("1×Margherita");
  await expect(food.getByRole("list", { name: "Refunded, leave out" })).toContainText("1×Margherita");
  await expect(kitchen.getByText("Out of dough")).toHaveCount(0);
  await expect(guest.getByText("1 of 2 refunded, 1 left for you")).toBeVisible();
  await expect(guest.getByRole("link", { name: /^Refund receipt: 9,00/ })).toBeVisible();

  await food.getByRole("button", { name: "Ready" }).click();
  for (const step of ["Accept", "Start", "Ready"]) {
    await drinks.getByRole("button", { name: step }).click();
  }
  const ready = counter.getByRole("region", { name: "Ready" }).getByRole("article", { name: "Pickup 1" });
  await expect(ready.getByRole("list", { name: "Items" }).getByRole("listitem")).toHaveText([/^1×Lager/, /^1×Margherita/]);
  await expect(guest.getByRole("heading", { name: "Ready to collect" })).toBeVisible();
  await ready.getByRole("button", { name: "Hand over" }).click();
  await expect(counter.getByText("No Pickups right now")).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Handed over" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("row", { name: /Pickup 1/ }).getByText("Partly refunded")).toBeVisible();

  for (const other of [guest, kitchen, counter]) {
    await other.context().close();
  }
});
