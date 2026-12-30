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
 * A guest at the counter orders, pays and gets a number. The kitchen hears of
 * the order only once it is paid, and the counter hands it over by its number.
 */
test("a counter order goes from the pad over the payment to the handover", async ({ page, browser, request }) => {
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

  const kitchen = await staffPage(browser, "noor");
  await kitchen.getByRole("tab", { name: "Orders" }).click();
  await expect(kitchen.getByText("Rail is clear")).toHaveCount(4);

  // Order, with a name, and straight to the payment.
  const counter = await staffPage(browser, "kim");
  await counter.getByRole("link", { name: "New order" }).click();
  await counter.getByRole("button", { name: /^Lager/ }).click();
  await counter.getByRole("tab", { name: "Pizza" }).click();
  await counter.getByRole("button", { name: /^Margherita/ }).click();
  await counter.getByRole("textbox", { name: "Name (optional)" }).fill("Mia");
  await counter.getByRole("button", { name: "Take payment" }).click();
  await expect(counter.getByText("Waiting for payment")).toBeVisible();
  await expect(counter.getByRole("heading", { name: "Mia" })).toBeVisible();

  // A second member of the counter staff sees it waiting, so the kitchen's screen has heard of it too.
  await kitchen.getByRole("tab", { name: "Pickups" }).click();
  const waiting = kitchen.getByRole("region", { name: "Waiting for payment" });
  await expect(waiting.getByRole("article", { name: "Mia" })).toBeVisible();
  await expect(waiting.getByRole("button", { name: "Hand over" })).toHaveCount(0);
  await kitchen.getByRole("tab", { name: "Orders" }).click();
  await expect(kitchen.getByText("Rail is clear")).toHaveCount(4);

  await counter.getByRole("button", { name: "Paid in cash" }).click();
  await counter.getByRole("button", { name: "Confirm payment" }).click();
  await expect(counter.getByRole("status", { name: "Pickup number 1" })).toBeVisible();
  await expect(counter.getByRole("img", { name: "QR code for the receipt" })).toBeVisible();

  // Now both stations have their ticket, under the number.
  const food = kitchen.getByRole("article", { name: "Kitchen ticket for pickup 1" });
  const drinks = kitchen.getByRole("article", { name: "Bar ticket for pickup 1" });
  await expect(food).toContainText("Margherita");
  await expect(drinks).toContainText("Lager");
  for (const ticket of [food, drinks]) {
    for (const step of ["Accept", "Start", "Ready"]) {
      await ticket.getByRole("button", { name: step }).click();
    }
  }

  await counter.getByRole("link", { name: "Pickups" }).click();
  const ready = counter.getByRole("region", { name: "Ready" }).getByRole("article", { name: "Pickup 1" });
  await expect(ready).toContainText("Mia");
  await ready.getByRole("button", { name: "Hand over" }).click();
  await expect(counter.getByText("No Pickups right now")).toBeVisible();
  await expect(food).toHaveCount(0);

  // It can still be looked up under its number: on the list, and in the owner's order history.
  const closed = counter.getByRole("region", { name: "Recently closed" });
  await closed.getByRole("button", { name: /^Show bill for Pickup 1, closed/ }).click();
  await expect(counter.getByRole("dialog", { name: "Pickup 1 bill" })).toContainText("Margherita");
  await page.goto("/admin/orders");
  await expect(page.getByRole("cell", { name: "Pickup 1", exact: true })).toBeVisible();

  await counter.context().close();
  await kitchen.context().close();
});
