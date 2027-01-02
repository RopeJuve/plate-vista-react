import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { formatCents } from "../src/shared/money/formatCents";

/**
 * A service evening in the browser, against the real API (see playwright.fullstack.config.ts).
 *
 * Every table has a guest phone; the kitchen and the bar each have a screen. Guests order from
 * the menu at the same time, the kitchen and bar work their tickets at the same time, and each
 * table pays a different way: cash, card terminal, online on the Checkout in the app (with
 * stand-ins for Stripe's fields), and the Simulated Reader. Every phone then shows its TSE-signed receipt, and the bar closes every table.
 */

type Dish = { title: string; priceCents: number; category: string; station: "kitchen" | "bar" };
type Fixture = {
  slug: string;
  password: string;
  menu: Dish[];
  tables: { number: number; guestPath: string }[];
  staff: Record<"bar" | "kitchen", { employee: string; password: string }>;
};
type Payment = "CASH" | "CARD_TERMINAL" | "ONLINE" | "CARD_READER";
type Plan = { payment: Payment; twist?: "friend joins" | "guest cancels" | "calls waiter" };

// Tables beyond six repeat the list.
const PLANS: Plan[] = [
  { payment: "CASH", twist: "friend joins" },
  { payment: "CARD_TERMINAL" },
  { payment: "ONLINE" },
  { payment: "CARD_READER" },
  { payment: "CASH", twist: "guest cancels" },
  { payment: "ONLINE", twist: "calls waiter" },
];

const API = "http://127.0.0.1:5199";
// As many as the API's e2e server sets up (playwright.fullstack.config.ts passes it on).
const TABLE_COUNT = Number(process.env.E2E_TABLES ?? "6");

// The restaurant is in Germany: its receipts print German time, and so do its screens.
const berlin = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", ...options });
const berlinDate = berlin({ day: "2-digit", month: "2-digit", year: "numeric" });
const berlinClock = berlin({ hour: "2-digit", minute: "2-digit" });
/** Every "HH:MM" a German wall clock showed from `from` until now. */
const clockTimesSince = (from: number) => {
  const times = new Set<string>();
  for (let at = from - 60_000; at <= Date.now() + 60_000; at += 30_000) times.add(berlinClock.format(at));
  return times;
};
const STEPS = ["Accept", "Start", "Ready", "Served"] as const;

const dishFor = (menu: Dish[], station: Dish["station"], index: number) => {
  const dishes = menu.filter((dish) => dish.station === station);
  return dishes[index % dishes.length];
};

type Table = {
  number: number;
  plan: Plan;
  context: BrowserContext;
  guest: Page;
  /** What the bill should come to, worked out from menu prices. */
  totalCents: number;
};

const staffLogin = async (browser: Browser, fixture: Fixture, who: "bar" | "kitchen") => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`/staff/${fixture.slug}/login`);
  await page.getByLabel("Username").fill(fixture.staff[who].employee);
  await page.getByLabel("Password").fill(fixture.staff[who].password);
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page).toHaveURL(/\/bar/);
  return page;
};

const addToCart = async (guest: Page, dish: Dish) => {
  await guest.getByRole("tab", { name: dish.category }).click();
  await guest.getByRole("button", { name: `Add ${dish.title} to cart` }).click();
};

/** Puts the dishes in the cart and orders them; leaves the bill open. */
const order = async (guest: Page, dishes: Dish[]) => {
  for (const dish of dishes) await addToCart(guest, dish);
  await guest.getByRole("button", { name: /Open cart/ }).click();
  const orderNow = guest.getByRole("button", { name: "Order now" });
  await expect(orderNow).toBeEnabled();
  await orderNow.click();
  await guest.getByRole("button", { name: "Bill" }).click();
  return guest.getByRole("dialog", { name: "Cart" });
};

const closeDialog = async (page: Page) => {
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
};

const NEXT_STEP = /^(Accept|Start|Ready|Served)$/;

/**
 * A screen's socket takes 10 messages in any 10 seconds. Staff bump a ticket at most about once a
 * second; clicking faster than that would test the rate limit, not the service.
 */
const BUMP_EVERY_MS = 1_100;

/**
 * Moves every ticket of one station through to served, table by table. `tickets` says how many
 * tickets each table has at this station, so the screen is not read before they all arrived.
 */
const workTickets = async (screen: Page, station: "Kitchen" | "Bar", tickets: Map<number, number>) => {
  await screen.getByText("Orders", { exact: true }).click();
  for (const [number, count] of tickets) {
    const actions = screen
      .getByRole("article", { name: `${station} ticket for table ${number}` })
      .getByRole("button", { name: NEXT_STEP });
    await expect(actions).toHaveCount(count);
    for (let clicks = 0; clicks < count * STEPS.length; clicks += 1) {
      const before = (await actions.allTextContents()).join(",");
      await screen.waitForTimeout(BUMP_EVERY_MS);
      await actions.first().click();
      await expect.poll(async () => (await actions.allTextContents()).join(",")).not.toBe(before);
    }
    await expect(actions).toHaveCount(0);
  }
};

/** Back to the floor: from a table's page through its "Floor" link, otherwise the "Dine In" tab. */
const goToFloor = async (bar: Page) => {
  const floorLink = bar.getByRole("link", { name: "Floor" });
  if (await floorLink.isVisible()) await floorLink.click();
  await bar.getByText("Dine In", { exact: true }).click();
};

const openTableOnFloor = async (bar: Page, number: number) => {
  await goToFloor(bar);
  await bar.getByRole("button", { name: `Open table ${number}` }).click();
  await expect(bar.getByRole("heading", { name: `Table ${number}` })).toBeVisible();
};

const recordPayment = async (bar: Page, button: "Paid in cash" | "Paid by card", totalCents: number) => {
  await bar.getByRole("button", { name: button }).click();
  const dialog = bar.getByRole("dialog");
  await expect(dialog).toContainText(formatCents(totalCents));
  await dialog.getByRole("button", { name: "Confirm payment" }).click();
  await expect(dialog).toBeHidden();
};

test(`${TABLE_COUNT} tables order, eat and pay at the same time`, async ({ browser, request }, testInfo) => {
  const fixtureResponse = await request.get(`${API}/__e2e/fixture`);
  expect(fixtureResponse.ok()).toBe(true);
  const fixture = (await fixtureResponse.json()) as Fixture;
  const { menu } = fixture;

  const kitchen = await staffLogin(browser, fixture, "kitchen");
  const bar = await staffLogin(browser, fixture, "bar");

  // --- Guests sit down at every table at once and order a meal and a drink.
  const tables: Table[] = await Promise.all(
    fixture.tables.map(async ({ number, guestPath }, index) => {
      const plan = PLANS[index % PLANS.length];
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const guest = await context.newPage();
      await guest.goto(guestPath);
      const dishes = [dishFor(menu, "kitchen", index), dishFor(menu, "bar", index)];
      await order(guest, dishes);
      await closeDialog(guest);
      let totalCents = dishes.reduce((sum, dish) => sum + dish.priceCents, 0);

      if (plan.twist === "friend joins") {
        // The friend needs the join code from the host's phone.
        const banner = guest.getByRole("status").filter({ hasText: "Friends joining?" });
        const joinCode = (await banner.locator(".font-mono").innerText()).trim();
        const friendContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
        const friend = await friendContext.newPage();
        await friend.goto(guestPath);
        await friend.getByLabel("Table code").fill(joinCode);
        await friend.getByRole("button", { name: "Join table" }).click();
        const drink = dishFor(menu, "bar", index + 1);
        await order(friend, [drink]);
        await friendContext.close();
        totalCents += drink.priceCents;
      }

      if (plan.twist === "guest cancels") {
        // A second order, cancelled from the bill before any station starts on it.
        const dessert = menu.find((dish) => dish.title === "Tiramisu") ?? dishFor(menu, "kitchen", 2);
        const bill = await order(guest, [dessert]);
        const pending = bill.getByRole("region", { name: /^Order at / }).filter({ hasText: dessert.title });
        await pending.getByRole("button", { name: "Cancel order" }).click();
        await pending.getByLabel("Why are you cancelling this order?").fill("Too full");
        await pending.getByRole("button", { name: "Cancel order" }).click();
        await expect(bill.getByText("Too full")).toBeVisible();
        await closeDialog(guest);
      }

      return { number, plan, context, guest, totalCents };
    })
  );
  // --- Kitchen and bar work their tickets at the same time.
  const kitchenTickets = new Map(tables.map((table) => [table.number, 1]));
  const barTickets = new Map(tables.map((table) => [table.number, table.plan.twist === "friend joins" ? 2 : 1]));
  await Promise.all([workTickets(kitchen, "Kitchen", kitchenTickets), workTickets(bar, "Bar", barTickets)]);

  // Every guest sees their food and drinks served.
  for (const { guest } of tables) {
    await guest.getByRole("button", { name: /Open cart/ }).click();
    await guest.getByRole("button", { name: "Bill" }).click();
    const bill = guest.getByRole("dialog", { name: "Cart" });
    await expect(bill.getByText("Served").first()).toBeVisible();
    await expect(bill.getByText(/Pending|Accepted|Preparing|Ready/)).toHaveCount(0);
    await closeDialog(guest);
  }

  // --- A guest calls the waiter; the bar answers it.
  for (const { guest, number } of tables.filter((table) => table.plan.twist === "calls waiter")) {
    await guest.getByRole("button", { name: "Call waiter" }).click();
    await expect(guest.getByRole("button", { name: "Waiter is on the way" })).toBeDisabled();
    await goToFloor(bar);
    const closeCall = bar.getByRole("button", { name: `Close the waiter call at table ${number}` });
    await closeCall.click();
    await expect(guest.getByRole("button", { name: "Call waiter" })).toBeEnabled();
  }

  // --- Paying. Online guests pay on their phones while the bar takes the others.
  const payOnline = async ({ guest, number, totalCents }: Table) => {
    await guest.getByRole("button", { name: /Open cart/ }).click();
    await guest.getByRole("button", { name: "Bill" }).click();
    await guest.getByRole("button", { name: `Pay online ${formatCents(totalCents)}` }).click();
    await expect(guest.getByRole("heading", { name: "Pay your bill" })).toBeVisible();
    await expect(guest.getByText(`Table ${number}`)).toBeVisible();
    await guest.getByLabel("Email").fill(`table-${number}@guest.test`);
    await guest.getByLabel("Card number").fill("4242 4242 4242 4242");
    await guest.getByRole("button", { name: `Pay ${formatCents(totalCents)}` }).click();
  };

  const payAtTheBar = async () => {
    for (const table of tables.filter((t) => t.plan.payment !== "ONLINE")) {
      await openTableOnFloor(bar, table.number);
      if (table.plan.payment === "CASH") await recordPayment(bar, "Paid in cash", table.totalCents);
      if (table.plan.payment === "CARD_TERMINAL") await recordPayment(bar, "Paid by card", table.totalCents);
      if (table.plan.payment === "CARD_READER") {
        await bar.getByRole("button", { name: "Card reader" }).click();
        const reader = bar.getByRole("region", { name: "Card reader payment" });
        await expect(reader).toContainText(formatCents(table.totalCents));
        await expect(table.guest.getByText("Your bill is being paid on the card reader.")).toBeVisible();
        await reader.getByRole("button", { name: "Present test card" }).click();
        await expect(reader).toBeHidden();
      }
    }
  };

  await Promise.all([payAtTheBar(), ...tables.filter((t) => t.plan.payment === "ONLINE").map(payOnline)]);

  // --- Once paid, every phone goes to its receipt, and the TSE's signature appears on it.
  for (const table of tables) {
    const { guest, number, plan, totalCents } = table;
    await expect(guest, `table ${number} (${plan.payment}) lands on its receipt`).toHaveURL(/\/receipt\//, {
      timeout: 60_000,
    });
    await expect(guest.getByRole("heading", { name: "Beleg" })).toBeVisible();
    await expect(guest.getByText(formatCents(totalCents)).first()).toBeVisible();
    // The TSE signs right after the payment; a receipt opened before that shows it on reload.
    await expect(async () => {
      await guest.reload();
      await expect(guest.getByRole("region", { name: "TSE-Signatur" })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    if (plan.payment === "ONLINE" || plan.payment === "CARD_READER") {
      // The card was charged today, the day the receipt is dated.
      const today = berlinDate.format(Date.now());
      await expect(guest.locator("dt", { hasText: "Datum" }).locator("+ dd")).toContainText(today);
      await expect(
        guest.locator('dl[aria-label="Zahlungsdetails"] dt', { hasText: "Zeit" }).locator("+ dd"),
        `table ${number}: the card payment's time on the receipt`
      ).toContainText(today);
    }
    await guest.screenshot({ path: testInfo.outputPath(`receipt-table-${number}.png`), fullPage: true });
  }

  // --- Closing time: the bar closes every table and the floor is empty again.
  const closingFrom = Date.now();
  for (const table of tables) {
    await openTableOnFloor(bar, table.number);
    await bar.getByRole("button", { name: "Close table" }).click();
    await bar.getByRole("dialog").getByRole("button", { name: "Close table" }).click();
    await expect(bar.getByRole("dialog")).toBeHidden();
  }
  await goToFloor(bar);
  await expect(bar.getByText(/0 seated/)).toBeVisible();
  // "Recently closed" shows the closing times on the restaurant's clock.
  const closedNow = clockTimesSince(closingFrom);
  for (const { number } of tables) {
    const row = bar.getByRole("button", { name: new RegExp(`^Show bill for table ${number}, closed `) });
    const closedAt = (await row.getAttribute("aria-label"))?.match(/closed (\d{2}:\d{2})$/)?.[1];
    expect(closedNow, `table ${number} closed at ${closedAt}, German time is ${[...closedNow].join("/")}`).toContain(closedAt);
  }
  await bar.screenshot({ path: testInfo.outputPath("floor-after-service.png"), fullPage: true });

  for (const table of tables) await table.context.close();
});
