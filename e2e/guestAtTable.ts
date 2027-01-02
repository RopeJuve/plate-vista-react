import { expect, type Browser, type Page } from "@playwright/test";

export const API = "http://127.0.0.1:5099";

export const pay = (page: Page) => page.getByRole("button", { name: /^Pay 4,50/ });
export const billOf = (page: Page) => page.getByRole("dialog", { name: "Cart" });
export const payOnline = (page: Page) => billOf(page).getByRole("button", { name: /^Pay online 4,50/ });

export const typeCard = async (page: Page) => {
  await page.getByLabel("Email").fill("mira@example.test");
  await page.getByLabel("Card number").fill("4242 4242 4242 4242");
};

export const newPhone = async (browser: Browser) =>
  (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();

const sessionIdOn = (phone: Page) =>
  phone.evaluate(() => {
    const token = Object.entries(localStorage).find(([key]) => key.startsWith("guestToken:"))?.[1] ?? "";
    return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sessionId as string;
  });

/** A guest at table 9 of a new restaurant that takes bills online, with one Lager and their bill open. */
export const atTable = async (page: Page, browser: Browser) => {
  await page.goto("/register");
  await page.getByLabel("Restaurant name").fill("Mole");
  await page.getByLabel("URL slug").fill("mole");
  await page.getByLabel("Your name").fill("Ines");
  await page.getByLabel("Email").fill("ines@mole.test");
  await page.getByLabel("Password").fill("secret1");
  await page.getByRole("button", { name: "Create restaurant" }).click();
  await expect(page).toHaveURL(/\/admin/);
  await page.request.post(`${API}/_test/faults`, { data: { payBillsOnline: true } });
  await page.goto("/admin/tables");
  await page.getByLabel("Table number").fill("9");
  await page.getByLabel("Capacity").fill("2");
  await page.getByRole("button", { name: "Add table" }).click();
  await expect(page.getByRole("button", { name: "Open details for table 9" })).toBeVisible();

  const tablePath = "/r/mole/t/qr-9";
  const phone = await newPhone(browser);
  await phone.goto(tablePath);
  await phone.getByRole("button", { name: "Add Lager to cart" }).click();
  await phone.getByRole("button", { name: /Open cart/ }).click();
  await phone.getByRole("button", { name: "Order now" }).click();
  await phone.getByRole("button", { name: "Bill" }).click();
  await expect(payOnline(phone)).toBeEnabled();
  const sessionId = await sessionIdOn(phone);
  const joinCode = async () => {
    const response = await phone.request.post(`${API}/api/v1/auth/table/qr-9`, {
      data: { guestToken: await phone.evaluate(() => localStorage.getItem("guestToken:qr-9")) },
    });
    return (await response.json()).joinCode as string;
  };
  return { phone, tablePath, sessionId, joinCode };
};

export const atCheckout = async (page: Page, browser: Browser) => {
  const table = await atTable(page, browser);
  await payOnline(table.phone).click();
  await expect(table.phone.getByRole("heading", { name: "Pay your bill" })).toBeVisible();
  await expect(pay(table.phone)).toBeVisible();
  return table;
};
