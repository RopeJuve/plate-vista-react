import { act, screen } from "@testing-library/react";
import { http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DECLINED_CARD, GOOD_CARD } from "../../../mocks/fakePaymentSettings";
import { SESSION_ID } from "../../../mocks/fixtures/bill";
import { apiPaths } from "../../../mocks/handlers/paths";
import { mockCancelOnlinePaymentResponse, mockTable } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import type { BillUnfrozenReason } from "../../../shared/realtime/protocol";
import type { PaymentMethod } from "../../../shared/api/payments";
import { fillFields, joinedBefore, openCheckout, payButton } from "./openTableCheckout";

const ALREADY_PAID = "This bill is already paid";
const STOPPED = "This payment was stopped";
const RAN_OUT = "Time to pay ran out";
const DIDNT_GO_THROUGH = "The payment didn't go through";
const BEING_PAID = "This bill is being paid";
const CHECKING = "Checking your bill…";

const heading = (name: string) => screen.findByRole("heading", { name });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const fieldsShown = () => screen.queryByLabelText("Card number") !== null;

/** Everything the page was ever headed while a test ran, in order. */
let headings: string[];
let watcher: MutationObserver;

/**
 * A guest at table 4 on the Checkout of a payment that runs, with the live connection open, and what the
 * server sends over it. Nothing here waits for the page to ask by itself.
 */
const atCheckout = async () => {
  const table = mockTable();
  table.start();
  const { user, realtime } = openCheckout();
  await payButton();
  // What the page asks once it is connected.
  await wait(50);
  return {
    ...table,
    user,
    realtime,
    unfrozen: (reason?: BillUnfrozenReason) => realtime.emit("bill.unfrozen", { sessionId: SESSION_ID, reason }),
    frozen: () =>
      realtime.emit("bill.frozen", { sessionId: SESSION_ID, expiresAt: new Date().toISOString(), kind: "ONLINE" }),
    paid: (method: PaymentMethod) =>
      realtime.emit("bill.paid", {
        sessionId: SESSION_ID,
        paymentId: "payment-1",
        receiptToken: "receipt-token-1",
        method,
        totalCents: 2050,
      }),
    closed: () => realtime.emit("session.closed", { sessionId: SESSION_ID, tableId: "table-4" }),
  };
};

/** The guest has pressed pay, and Stripe has yet to answer their phone. `taken`: it has the money already. */
const payAndWait = async ({ user }: { user: Awaited<ReturnType<typeof atCheckout>>["user"] }, taken: () => void) => {
  server.use(
    http.post(apiPaths.fakeStripePay, async () => {
      taken();
      await new Promise(() => undefined);
    })
  );
  await fillFields(user, GOOD_CARD);
  await user.click(await payButton());
  await screen.findByRole("button", { name: "Paying…" });
  await wait(50);
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  joinedBefore();
  headings = [];
  watcher = new MutationObserver(() => {
    const title = document.querySelector("h1")?.textContent ?? "";
    if (title && title !== headings[headings.length - 1]) {
      headings.push(title);
    }
  });
  watcher.observe(document.body, { childList: true, subtree: true, characterData: true });
});

afterEach(() => {
  watcher.disconnect();
  vi.useRealTimers();
  localStorage.clear();
});

describe("the bill is settled while the guest has the Checkout open", () => {
  it.each(["CASH", "CARD_TERMINAL"] as const)("staff take it (%s): already paid, with the receipt", async (method) => {
    const { stop, payStaff, unfrozen, paid, user } = await atCheckout();
    // Like the API: the payment is stopped first, and the money is recorded a moment later.
    stop();
    unfrozen("STAFF_PAYMENT");
    expect(await heading(CHECKING)).toHaveFocus();
    expect(fieldsShown()).toBe(false);
    payStaff(method);
    paid(method);

    expect(await heading(ALREADY_PAID)).toHaveFocus();
    expect(headings).not.toContain(STOPPED);
    await user.click(screen.getByRole("link", { name: "See the receipt" }));
    expect(await screen.findByText("Receipt receipt-token-1")).toBeInTheDocument();
  });

  it("finds staff's payment by itself when its event is missed", async () => {
    const { stop, payStaff, unfrozen } = await atCheckout();
    stop();
    unfrozen("STAFF_PAYMENT");
    await heading(CHECKING);
    payStaff();
    await wait(3_000);

    expect(await heading(ALREADY_PAID)).toHaveFocus();
  });

  it("was only stopped when nothing follows what staff began", async () => {
    const { stop, unfrozen } = await atCheckout();
    stop();
    unfrozen("STAFF_PAYMENT");
    await heading(CHECKING);
    await wait(9_000);

    expect(await heading(STOPPED)).toHaveFocus();
  });

  it("someone else at the table pays: being confirmed, then already paid", async () => {
    const { finishCheckout, markPaid, frozen, paid } = await atCheckout();
    finishCheckout();
    frozen();
    expect(await heading(BEING_PAID)).toHaveFocus();
    expect(fieldsShown()).toBe(false);

    markPaid();
    paid("ONLINE");

    expect(await heading(ALREADY_PAID)).toHaveFocus();
    expect(screen.getByRole("link", { name: "See the receipt" })).toHaveAttribute("href", "/receipt/receipt-token-1");
  });

  it("staff close the table: thanks the guest", async () => {
    const { stop, close, unfrozen, closed } = await atCheckout();
    stop();
    unfrozen("STAFF_PAYMENT");
    await heading(CHECKING);
    close();
    closed();

    expect(await heading("Thank you")).toHaveFocus();
  });
});

describe("the bill is opened again while the guest has the Checkout open", () => {
  it.each([
    ["CANCELLED", STOPPED],
    ["EXPIRED", RAN_OUT],
    ["FAILED", DIDNT_GO_THROUGH],
  ] as const)("%s: %s, with a way back to the bill", async (reason, title) => {
    const { stop, unfrozen, user } = await atCheckout();
    stop();
    unfrozen(reason);

    expect(await heading(title)).toHaveFocus();
    expect(fieldsShown()).toBe(false);
    await user.click(screen.getByRole("link", { name: "Back to your bill" }));
    expect(await screen.findByText("The table with the bill")).toBeInTheDocument();
  });

  it("says that a delayed payment of someone else failed", async () => {
    const { keepProcessing, stop, frozen, unfrozen } = await atCheckout();
    keepProcessing();
    frozen();
    await heading(BEING_PAID);
    stop();
    unfrozen("FAILED");

    expect(await heading(DIDNT_GO_THROUGH)).toHaveFocus();
  });

  it("tells when the bill is paid after all, or the table closed", async () => {
    const { stop, unfrozen, payStaff, paid } = await atCheckout();
    stop();
    unfrozen("CANCELLED");
    await heading(STOPPED);
    payStaff();
    paid("CASH");

    expect(await heading(ALREADY_PAID)).toHaveFocus();
  });
});

describe("events that are late, doubled or missed", () => {
  it("leaves the fields alone for the end of an earlier payment, and doesn't blame it later", async () => {
    const { user, unfrozen, stop } = await atCheckout();
    await fillFields(user, GOOD_CARD);
    unfrozen("EXPIRED");
    unfrozen("EXPIRED");
    await wait(50);
    expect(screen.getByLabelText("Card number")).toHaveValue(GOOD_CARD);

    // This payment's own end is never announced.
    stop();
    await wait(15_000);
    expect(await heading(STOPPED)).toBeInTheDocument();
  });

  it("says a thing once when an event comes twice", async () => {
    const { stop, unfrozen } = await atCheckout();
    stop();
    unfrozen("CANCELLED");
    await heading(STOPPED);
    unfrozen("CANCELLED");
    unfrozen("EXPIRED");
    await wait(50);

    expect(headings.filter((title) => title === STOPPED)).toHaveLength(1);
    expect(headings[headings.length - 1]).toBe(STOPPED);
  });

  it("ignores another table's bill", async () => {
    const { realtime } = await atCheckout();
    let reads = 0;
    server.events.on("request:start", () => void (reads += 1));
    realtime.emit("bill.unfrozen", { sessionId: "another", reason: "CANCELLED" });
    await wait(50);
    server.events.removeAllListeners();

    expect(reads).toBe(0);
  });

  it("catches up once the connection is back", async () => {
    const { realtime, stop, payStaff } = await atCheckout();
    act(() => realtime.client().disconnect());
    stop();
    payStaff();
    await wait(50);
    expect(fieldsShown()).toBe(true);

    act(() => realtime.client().connect());

    expect(await heading(ALREADY_PAID)).toHaveFocus();
  });

  it("asks again when an event overtakes the answer that is on its way", async () => {
    const { user, stop, unfrozen, handlers } = await atCheckout();
    // The server had answered "open" just before the bill opened again.
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (answer = resolve));
    server.use(http.get(apiPaths.bill, async () => void (await held), { once: true }));
    await fillFields(user, DECLINED_CARD);
    await user.click(await payButton());
    await screen.findByRole("button", { name: "Checking your payment…" });
    stop();
    unfrozen("CANCELLED");
    answer();
    server.use(...handlers);

    expect(await heading(STOPPED)).toBeInTheDocument();
  });
});

describe("a change that arrives while the guest's own payment is under way", () => {
  it("leads to their receipt when it is their own money that arrived", async () => {
    const at = await atCheckout();
    await payAndWait(at, at.finishCheckout);
    at.markPaid();
    at.paid("ONLINE");

    expect(await screen.findByText("Receipt receipt-token-1")).toBeInTheDocument();
    expect(headings).toEqual(["Pay your bill"]);
  });

  it("goes on with it when the event is about an earlier payment", async () => {
    const at = await atCheckout();
    await payAndWait(at, () => undefined);
    at.unfrozen("CANCELLED");
    await wait(50);

    expect(screen.getByRole("button", { name: "Paying…" })).toBeInTheDocument();
    expect(headings).toEqual(["Pay your bill"]);
  });

  it("waits for the receipt when Stripe has their payment", async () => {
    const at = await atCheckout();
    await payAndWait(at, at.finishCheckout);
    at.unfrozen("EXPIRED");

    expect(await screen.findByText("The table?payment=return")).toBeInTheDocument();
    expect(headings).toEqual(["Pay your bill"]);
  });

  it("doesn't take staff's cash for their payment", async () => {
    const at = await atCheckout();
    await payAndWait(at, () => undefined);
    at.stop();
    at.unfrozen("STAFF_PAYMENT");
    at.payStaff();
    at.paid("CASH");

    expect(await heading(ALREADY_PAID)).toHaveFocus();
  });
});

it("just leads to the bill when the guest's own way back worked and only its answer was lost", async () => {
  const { user, stop, unfrozen } = await atCheckout();
  mockCancelOnlinePaymentResponse(502, { code: "PAYMENT_PROVIDER_ERROR" });
  await user.click(screen.getByRole("button", { name: "Back to your bill" }));
  await heading("We couldn't check your payment");
  stop();
  unfrozen("CANCELLED");

  expect(await screen.findByText("The table with the bill")).toBeInTheDocument();
  expect(headings).not.toContain(STOPPED);
});
