import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { inAppCheckoutUrl } from "../playwright.config";
import { API, atCheckout, typeCard } from "./guestAtTable";

test.use({ baseURL: inAppCheckoutUrl });

/** Well under the 15 seconds after which the page would ask by itself. */
const AT_ONCE = { timeout: 5_000 };

const title = (phone: Page, name: string) => phone.getByRole("heading", { name });
const fields = (phone: Page) => phone.getByLabel("Card number");

/** The owner of the restaurant in `guestAtTable.ts` does something to the table's bill over the API. */
const asOwner = async (page: Page, path: string, data: object = {}) => {
  const login = await page.request.post(`${API}/api/v1/auth/owner/login`, {
    data: { slug: "mole", email: "ines@mole.test", password: "secret1" },
  });
  const { accessToken: token } = await login.json();
  const answer = await page.request.post(`${API}/api/v1${path}`, { data, headers: { Authorization: `Bearer ${token}` } });
  expect(answer.ok()).toBe(true);
};

const takeCash = (page: Page, sessionId: string) =>
  asOwner(page, `/sessions/${sessionId}/payments`, {
    method: "CASH",
    expectedTotalCents: 450,
    clientPaymentId: crypto.randomUUID(),
  });

test("staff take cash while a guest types their card: already paid, with the receipt", async ({ page, browser }) => {
  const { phone, sessionId } = await atCheckout(page, browser);
  await typeCard(phone);

  await takeCash(page, sessionId);

  await expect(title(phone, "This bill is already paid")).toBeFocused(AT_ONCE);
  await expect(fields(phone)).toHaveCount(0);
  await phone.getByRole("link", { name: "See the receipt" }).click();
  await expect(phone).toHaveURL(/\/receipt\//);
});

test("staff open the bill again: the guest is told, goes back and starts again", async ({ page, browser }) => {
  const { phone, sessionId } = await atCheckout(page, browser);
  await expect(fields(phone)).toBeVisible();

  await asOwner(page, `/sessions/${sessionId}/online-payment/cancel`);

  await expect(title(phone, "This payment was stopped")).toBeFocused(AT_ONCE);
  await expect(fields(phone)).toHaveCount(0);
  await phone.getByRole("link", { name: "Back to your bill" }).click();
  await phone.getByRole("button", { name: /^Pay online 4,50/ }).click();
  await expect(fields(phone)).toBeVisible();
});

for (const [reason, name] of [
  ["EXPIRED", "Time to pay ran out"],
  ["FAILED", "The payment didn't go through"],
]) {
  test(`the payment ends with ${reason}: ${name}`, async ({ page, browser }) => {
    const { phone, sessionId } = await atCheckout(page, browser);
    await expect(fields(phone)).toBeVisible();

    await page.request.post(`${API}/_test/online-payment/${sessionId}/${reason}`);

    await expect(title(phone, name)).toBeFocused(AT_ONCE);
    await expect(phone.getByRole("link", { name: "Back to your bill" })).toBeVisible();
  });
}

test("staff close the table: the guest is thanked", async ({ page, browser }) => {
  const { phone, sessionId } = await atCheckout(page, browser);
  await expect(fields(phone)).toBeVisible();

  await asOwner(page, `/sessions/${sessionId}/close`, { unpaidReason: "On the house" });

  await expect(title(phone, "Thank you")).toBeFocused(AT_ONCE);
});

test("what happened while the connection was down shows once it is back", async ({ page, browser }) => {
  const { phone, sessionId } = await atCheckout(page, browser);
  const sockets: WebSocketRoute[] = [];
  let down = false;
  await phone.routeWebSocket(/\/ws\?/, (socket) => {
    if (down) {
      void socket.close({ code: 1001 });
      return;
    }
    sockets.push(socket);
    socket.connectToServer();
  });
  await phone.reload();
  await expect(fields(phone)).toBeVisible();
  await expect.poll(() => sockets.length).toBe(1);

  down = true;
  await sockets[0].close({ code: 1001 });
  await takeCash(page, sessionId);
  await phone.waitForTimeout(500);
  await expect(fields(phone)).toBeVisible();
  down = false;

  await expect(title(phone, "This bill is already paid")).toBeFocused(AT_ONCE);
});
