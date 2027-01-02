import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DECLINED_CARD, GOOD_CARD, setFakePayment } from "../../../mocks/fakePaymentSettings";
import { onlinePaymentErrors } from "../../../mocks/fixtures/onlinePayments";
import { unpaidBill } from "../../../mocks/fixtures/bill";
import { publicProfile } from "../../../mocks/fixtures/profile";
import { guestToken, HOSTED_URL } from "../../../mocks/handlers/tableBill";
import {
  mockCancelOnlinePaymentResponse,
  mockRunningOnlinePaymentResponse,
  mockTable,
} from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { recordLocationAssign, restoreLocation } from "../../../test/recordLocationAssign";
import { fillFields, joinedBefore, openCheckout, payButton } from "./openTableCheckout";

const MINUTE = 60_000;

const heading = (name: string) => screen.findByRole("heading", { name });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const fieldsShown = () => screen.queryByLabelText("Card number") !== null;
const waitingForReceipt = () => screen.findByText("The table?payment=return");
const atTheBill = () => screen.findByText("The table with the bill");

/** A payment of table 4's bill that runs, whoever started it. */
const payingTable = (options?: Parameters<typeof mockTable>[0]) => {
  const table = mockTable(options);
  table.start();
  return table;
};

/** Every request that could change something, by path. */
const recordWrites = () => {
  const writes: string[] = [];
  server.events.on("request:start", ({ request }) => {
    if (request.method !== "GET") {
      writes.push(new URL(request.url).pathname.replace("/api/v1", ""));
    }
  });
  return writes;
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  joinedBefore();
});

afterEach(() => {
  server.events.removeAllListeners();
  restoreLocation();
  vi.useRealTimers();
  localStorage.clear();
});

describe("the Checkout of a table's bill", () => {
  it("shows whom the guest pays, what for and how much", async () => {
    payingTable();
    openCheckout();

    expect(await screen.findByText(publicProfile.name)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pay your bill" })).toHaveFocus();
    expect(await screen.findByText("Table 4")).toBeInTheDocument();
    expect(screen.queryByText(/kitchen starts/)).not.toBeInTheDocument();
    const [soup, wine] = within(screen.getByRole("list", { name: "What you pay for" })).getAllByRole("listitem");
    expect(soup).toHaveTextContent(/2×Tomato soup\s*13,00/);
    expect(wine).toHaveTextContent(/1×House red\s*7,50/);
    expect(await payButton()).toBeDisabled();
  });

  it("shows all of a long bill when asked", async () => {
    const [order] = unpaidBill.orders;
    const items = Array.from({ length: 12 }, (_, index) => ({
      ...order.items[0],
      productId: `dish-${index}`,
      title: `Dish ${index + 1}`,
      quantity: 1,
      lineTotalCents: 650,
    }));
    payingTable({ orders: [{ ...order, items, totalCents: 12 * 650 }] });
    const { user } = openCheckout();
    const more = await screen.findByRole("button", { name: /^Show 7 more\s*45,50/ });
    expect(screen.queryByText("Dish 12")).not.toBeInTheDocument();

    await user.click(more);

    expect(screen.getByText("Dish 12")).toBeInTheDocument();
    expect(more).toHaveAttribute("aria-expanded", "true");
  });

  it("takes the payment and waits for the receipt where the hosted page sends guests too", async () => {
    const { stageNow } = payingTable();
    const { user } = openCheckout();
    await fillFields(user, GOOD_CARD);
    await user.click(await payButton());

    expect(await waitingForReceipt()).toBeInTheDocument();
    expect(stageNow()).toBe("FINISHED");
  });

  it("announces why a card was declined, and takes another one", async () => {
    payingTable();
    const { user } = openCheckout();
    await fillFields(user, DECLINED_CARD);
    await user.click(await payButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("Your card was declined.");
    await fillFields(user, GOOD_CARD);
    await user.click(await payButton());

    expect(await waitingForReceipt()).toBeInTheDocument();
  });
});

describe("opening or coming back to the table's Checkout", () => {
  it("changes nothing: no payment, no table and no cancel", async () => {
    const { stageNow } = payingTable();
    const writes = recordWrites();
    openCheckout();
    await payButton();

    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    await payButton();

    expect(writes).toEqual([]);
    expect(stageNow()).toBe("OPEN");
  });

  it("waits for a payment that is being confirmed", async () => {
    payingTable().keepProcessing();
    openCheckout();

    expect(await waitingForReceipt()).toBeInTheDocument();
  });

  it("goes to the receipt of a paid bill", async () => {
    payingTable().markPaid();
    openCheckout();

    expect(await screen.findByText("Receipt receipt-token-1")).toBeInTheDocument();
  });

  it("thanks a guest whose table was closed, and forgets the visit", async () => {
    payingTable().close();
    openCheckout();

    expect(await heading("Thank you")).toBeInTheDocument();
    expect(localStorage.getItem("guestToken:qr-table-4")).toBeNull();
  });

  it("leads back to the bill when nobody is paying it", async () => {
    const { starts } = mockTable();
    const { user } = openCheckout();
    await heading("There is no payment to continue");

    await user.click(screen.getByRole("link", { name: "Back to your bill" }));

    expect(await atTheBill()).toBeInTheDocument();
    expect(starts).toEqual([]);
  });

  it.each([
    ["never joined the table", () => localStorage.clear()],
    ["was at the table on an earlier visit", () => joinedBefore(guestToken("session-before"))],
    ["has a token that ran out", () => mockRunningOnlinePaymentResponse(401, { code: "UNAUTHORIZED" })],
    ["has something else stored", () => joinedBefore("not-a-token")],
  ])("leads a phone that %s to the table's page", async (_, arrange) => {
    payingTable();
    arrange();
    const writes = recordWrites();
    openCheckout();

    expect(await screen.findByText("The table")).toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it("does without the table's number when this phone doesn't know it", async () => {
    payingTable();
    localStorage.removeItem("tableNumber:qr-table-4");
    openCheckout();

    expect(await screen.findByText("Your table")).toBeInTheDocument();
  });
});

describe("the time to pay a bill", () => {
  it("is mentioned for the last 5 minutes, and leads to a new payment once it ran out", async () => {
    const { leaveMinutes, expire } = payingTable();
    leaveMinutes(4);
    openCheckout();
    await payButton();
    expect(screen.getAllByText("Less than 4 minutes left to pay")[0]).toBeInTheDocument();

    expire();
    await wait(4 * MINUTE + 1_000);

    expect(await heading("Time to pay ran out")).toHaveFocus();
    expect(fieldsShown()).toBe(false);
    expect(screen.getByRole("button", { name: "Back to your bill" })).toBeInTheDocument();
  });

  const afterTheTime = async (arrange: (table: ReturnType<typeof mockTable>) => void = () => undefined) => {
    const table = payingTable();
    const { user } = openCheckout();
    await payButton();
    await wait(50);
    arrange(table);
    table.expire();
    await wait(15_000);
    await heading("Time to pay ran out");
    return { ...table, user, goBack: () => user.click(screen.getByRole("button", { name: "Back to your bill" })) };
  };

  it("leads back to an open bill though Stripe has yet to report that it ran out", async () => {
    const { goBack, stageNow } = await afterTheTime();
    await goBack();

    expect(await atTheBill()).toBeInTheDocument();
    expect(stageNow()).toBe("NONE");
  });

  it.each([
    ["went through just before", "finishCheckout"],
    ["is still processed", "keepProcessing"],
  ] as const)("says nothing wrong to a guest whose payment %s, and leads to the confirmation", async (_, happen) => {
    const { goBack } = await afterTheTime((table) => table[happen]());
    expect(screen.queryByText(/isn't paid/)).not.toBeInTheDocument();
    await goBack();

    expect(await waitingForReceipt()).toBeInTheDocument();
  });

  it("can be asked about again when the server can't reach Stripe", async () => {
    const { goBack, handlers, user } = await afterTheTime();
    mockCancelOnlinePaymentResponse(onlinePaymentErrors.providerError.status, onlinePaymentErrors.providerError.body);
    await goBack();
    await heading("We couldn't check your payment");

    server.use(...handlers);
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await atTheBill()).toBeInTheDocument();
  });

  it("leaves the next payment alone that someone else at the table started since", async () => {
    const { stop, start, stageNow, cancels, user } = await afterTheTime();
    stop();
    start();
    await wait(15_000);
    await user.click(await screen.findByRole("link", { name: "Back to your bill" }));

    expect(await atTheBill()).toBeInTheDocument();
    expect(cancels).toEqual([]);
    expect(stageNow()).toBe("OPEN");
  });

  it("is also what ran out when the bill is open again by the time the page asks", async () => {
    const { leaveMinutes, stop } = payingTable();
    leaveMinutes(1);
    openCheckout();
    await payButton();
    await wait(MINUTE - 5_000);
    stop();
    await wait(6_000);

    expect(await heading("Time to pay ran out")).toBeInTheDocument();
  });
});

describe("a bill that changes while the Checkout is open", () => {
  it("says so when someone else stopped the payment", async () => {
    const { stop } = payingTable();
    openCheckout();
    await payButton();
    await wait(50);
    stop();
    await wait(15_000);

    expect(await heading("This payment was stopped")).toHaveFocus();
    expect(fieldsShown()).toBe(false);
    expect(screen.getByRole("link", { name: "Back to your bill" })).toBeInTheDocument();
  });

  it("leads to the receipt when someone else paid", async () => {
    const { markPaid } = payingTable();
    const { user } = openCheckout();
    await payButton();
    await wait(50);
    markPaid();
    await wait(15_000);

    expect(await heading("This bill is already paid")).toHaveFocus();
    expect(fieldsShown()).toBe(false);
    await user.click(screen.getByRole("link", { name: "See the receipt" }));
    expect(await screen.findByText("Receipt receipt-token-1")).toBeInTheDocument();
  });

  it("thanks the guest when staff closed the table", async () => {
    const { close } = payingTable();
    openCheckout();
    await payButton();
    await wait(50);
    close();
    await wait(15_000);

    expect(await heading("Thank you")).toBeInTheDocument();
  });
});

describe("a table's Checkout that doesn't work", () => {
  it("also tells of the staff when the fields don't load", async () => {
    setFakePayment({ load: "fail" });
    payingTable();
    const { user } = openCheckout();

    expect(await heading("The payment couldn't be loaded")).toHaveFocus();
    expect(screen.getByText(/pay with the staff/)).toBeInTheDocument();
    setFakePayment({});
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(fieldsShown()).toBe(true));
  });

  it("finds out what happened before the guest can pay again", async () => {
    const { handlers, finishCheckout } = payingTable();
    const { user } = openCheckout();
    await fillFields(user, GOOD_CARD);
    const button = await payButton();
    server.use(http.all("*", () => HttpResponse.error()));
    await user.click(button);
    expect(await heading("We couldn't check your payment")).toHaveFocus();
    expect(fieldsShown()).toBe(false);

    finishCheckout();
    server.use(...handlers);
    act(() => void window.dispatchEvent(new Event("online")));

    expect(await waitingForReceipt()).toBeInTheDocument();
  });
});

describe("going back from a table's Checkout", () => {
  const goBack = async (arrange: (table: ReturnType<typeof mockTable>) => void = () => undefined) => {
    const table = payingTable();
    const { user } = openCheckout();
    await payButton();
    await wait(50);
    arrange(table);
    await user.click(screen.getByRole("button", { name: "Back to your bill" }));
    return { ...table, user };
  };

  it("cancels the payment and leads to the bill", async () => {
    const { stageNow, cancels } = await goBack();

    expect(await atTheBill()).toBeInTheDocument();
    expect(stageNow()).toBe("NONE");
    expect(cancels).toEqual([`Bearer ${guestToken()}`]);
  });

  it.each([
    ["Stripe has the payment", "finishCheckout"],
    ["the payment is still processed", "keepProcessing"],
    ["the payment is recorded already", "markPaid"],
  ] as const)("leads to the confirmation when %s", async (_, happen) => {
    await goBack((table) => table[happen]());

    expect(await waitingForReceipt()).toBeInTheDocument();
  });

  it("claims nothing when the server doesn't answer, and can be tried again", async () => {
    const { user, handlers, stageNow } = await goBack(() =>
      mockCancelOnlinePaymentResponse(onlinePaymentErrors.providerError.status, onlinePaymentErrors.providerError.body)
    );
    expect(await heading("We couldn't check your payment")).toHaveFocus();
    expect(stageNow()).toBe("OPEN");

    server.use(...handlers);
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await atTheBill()).toBeInTheDocument();
    expect(stageNow()).toBe("NONE");
  });
});

it("goes on with a payment that runs on the hosted page", async () => {
  const assign = recordLocationAssign();
  mockTable().start("hosted");
  openCheckout();

  await waitFor(() => expect(assign).toHaveBeenCalledWith(HOSTED_URL));
  expect(screen.getByRole("link", { name: "Open the payment page" })).toHaveAttribute("href", HOSTED_URL);
});
