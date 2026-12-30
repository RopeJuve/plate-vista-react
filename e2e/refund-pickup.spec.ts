import { expect, test } from "@playwright/test";

const API = "http://127.0.0.1:5099/api/v1";

/**
 * The owner can't open the staff screens, so they refund a whole Pickup from the order history. The guest's bank
 * says no at first: nobody is told that money went back until it did, on the retry from Till & payments.
 */
test("an owner refunds a whole Pickup, and the guest sees it only once it went through", async ({ page, browser }) => {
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
  await page.request.post(checkoutUrl);
  await expect(guest.getByRole("heading", { name: "Pickup 1" })).toBeVisible();

  // Someone at the bar has it on their list, and no way to refund it.
  const bar = await (await browser.newContext()).newPage();
  await bar.goto("/staff/pizza-eck/login");
  await bar.getByLabel("Username").fill("kim");
  await bar.getByLabel("Password").fill("secret1");
  await bar.getByRole("button", { name: "Login" }).click();
  await bar.getByRole("link", { name: "Details and receipt of Pickup 1" }).click();
  await expect(bar.getByText(/^Paid · Online/)).toBeVisible();
  await expect(bar.getByRole("button", { name: "Refund" })).toHaveCount(0);
  await bar.getByRole("link", { name: "Pickups" }).click();
  await expect(bar.getByRole("article", { name: "Pickup 1" })).toBeVisible();

  await page.request.post(`${API}/_test/faults`, { data: { declineNextRefund: true } });
  await page.goto("/admin/orders");
  await page.getByRole("button", { name: "Refunds of Pickup 1" }).click();
  const details = page.getByRole("dialog", { name: "Pickup 1", exact: true });
  await details.getByRole("button", { name: "Refund", exact: true }).click();
  const confirm = page.getByRole("dialog", { name: "Refund Pickup 1?" });
  await confirm.getByRole("button", { name: "Choose all" }).click();
  await expect(confirm).toContainText("goes back to the card the guest paid with");
  await expect(confirm.getByRole("button", { name: /^Refund 4,50/ })).toBeDisabled();
  await confirm.getByLabel("Reason").fill("The keg is empty");
  await confirm.getByRole("button", { name: /^Refund 4,50/ }).dblclick();

  await expect(details.getByText("Refund failed")).toBeVisible();
  await expect(details.getByText("The guest's bank declined the refund.")).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Received" })).toBeVisible();
  await expect(guest.getByText("Refunded")).toHaveCount(0);
  await expect(bar.getByRole("article", { name: "Pickup 1" })).toBeVisible();

  await page.goto("/admin/kasse");
  const attention = page.getByRole("region", { name: "Refunds that need attention" });
  await expect(attention.getByRole("listitem")).toHaveCount(1);
  await expect(attention.getByRole("heading", { name: "Pickup 1 · Mira" })).toBeVisible();
  await attention.getByRole("button", { name: "Retry refund" }).click();
  await expect(page.getByText(/^4,50\s€ refunded: Pickup 1$/)).toBeVisible();
  await expect(attention).toHaveCount(0);

  // The counter and the guest hear it without touching their screens.
  await expect(bar.getByRole("article", { name: "Pickup 1" })).toHaveCount(0);
  await expect(bar.getByRole("region", { name: "Recently closed" }).getByText("Refunded")).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Cancelled" })).toBeVisible();
  await guest.getByRole("link", { name: /^Refund receipt: 4,50/ }).click();
  await expect(guest.getByRole("heading", { name: "Erstattungsbeleg" })).toBeVisible();
  await expect(guest.getByText("Erstattet auf das Zahlungsmittel der Online-Zahlung")).toBeVisible();

  await page.goto("/admin/orders");
  await expect(page.getByRole("row", { name: /Pickup 1/ }).getByText("Refunded", { exact: true })).toBeVisible();

  await guest.context().close();
  await bar.context().close();
});
