import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import {
  cardReaderBusyWith,
  cardReaders,
  pickupReaderBills,
  readerBusyWithPickup,
} from "../../../mocks/fixtures/cardReaders";
import {
  discardedPickupBill,
  paidPickup,
  paidPickupBill,
  PICKUP_ID,
  pickupBoards,
  releasedOrder,
  waitingPickup,
} from "../../../mocks/fixtures/pickups";
import { apiPaths } from "../../../mocks/handlers/paths";
import {
  mockBillResponse,
  mockCancelCardReaderPaymentResponse,
  mockStaffBoardResponse,
  mockStartCardReaderPaymentResponse,
} from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { clearTokens } from "../../../shared/api/tokens";
import type { BillUnfrozenReason, SessionBill, StaffBoard } from "../../../shared/realtime/protocol";
import { renderBar } from "./renderBar";

afterEach(() => {
  clearTokens();
  localStorage.clear();
});

type Bar = ReturnType<typeof renderBar>;

const NUMBER = { name: "Pickup number 47" };
const payingBoard: StaffBoard = { ...pickupBoards.none, sessions: [{ ...waitingPickup, status: "paying" }] };
const paidOnReader: SessionBill = {
  ...paidPickupBill,
  payment: { ...paidPickupBill.payment!, method: "CARD_READER" },
};

const openPayment = (bill: SessionBill = pickupReaderBills.offered, board: StaffBoard = pickupBoards.waiting) => {
  mockBillResponse(200, bill);
  return renderBar({ path: `/bar/pickup/${PICKUP_ID}`, board });
};

/** The server's side of a payment: what the bill reads from now on, and then the events, in the contract's order. */
const freeze = ({ realtime }: Bar) => {
  mockBillResponse(200, pickupReaderBills.paying);
  realtime.emit("bill.frozen", {
    sessionId: PICKUP_ID,
    expiresAt: "2026-11-22T19:05:00.000Z",
    kind: "CARD_READER",
    readerName: "Bar",
    totalCents: 1200,
  });
};

const unfreeze = ({ realtime }: Bar, reason: BillUnfrozenReason, bill: SessionBill = pickupReaderBills.offered) => {
  mockBillResponse(200, bill);
  realtime.emit("bill.unfrozen", { sessionId: PICKUP_ID, reason });
};

const decline = (bar: Bar) => {
  bar.realtime.emit("bill.paymentFailed", {
    sessionId: PICKUP_ID,
    tableNumber: null,
    kind: "pickup",
    pickupNumber: null,
    guestName: "Ada",
    readerName: "Bar",
    amountCents: 1200,
    reason: "INSUFFICIENT_FUNDS",
    message: "The card was declined for insufficient funds.",
    failedAt: "2026-11-22T19:01:30.000Z",
  });
  unfreeze(bar, "FAILED", pickupReaderBills.declined);
};

const approve = ({ realtime }: Bar) => {
  mockBillResponse(200, paidOnReader);
  realtime.emit("pickup.updated", { session: { ...paidPickup, payment: paidOnReader.payment } });
  realtime.emit("order.created", { order: releasedOrder() });
  realtime.emit("bill.paid", {
    sessionId: PICKUP_ID,
    paymentId: paidOnReader.payment!.id,
    receiptToken: paidOnReader.payment!.receiptToken,
    method: "CARD_READER",
    totalCents: 1200,
  });
};

const startOnReader = async (bar: Bar) => {
  await bar.user.click(await screen.findByRole("button", { name: "Card reader" }));
  await screen.findByText("Waiting for card");
  freeze(bar);
  await screen.findByText("Waiting for card");
};

const expectNoNumber = () => expect(screen.queryByRole("status", { name: /Pickup number/ })).not.toBeInTheDocument();

const expectNotChangeable = () => {
  expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
};

const expectChangeable = async () => {
  expect(await screen.findByRole("link", { name: "Edit" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Discard" })).toBeEnabled();
};

/** Bodies sent to one card reader endpoint; the mocked API answers as usual. */
const recordBodies = (ending: string) => {
  const bodies: unknown[] = [];
  const listener = async ({ request }: { request: Request }) => {
    if (request.method === "POST" && new URL(request.url).pathname.endsWith(ending)) {
      bodies.push(await request.clone().json());
    }
  };
  server.events.on("request:start", listener);
  return bodies;
};
afterEach(() => server.events.removeAllListeners());

describe("paying a counter order on a card reader", () => {
  it("waits for the card without a number, then shows the number once the payment is recorded", async () => {
    const starts = recordBodies("/card-reader-payment");
    const bar = openPayment();
    await startOnReader(bar);

    expect(starts).toEqual([{ readerId: cardReaders.bar.id, expectedTotalCents: 1200 }]);
    expect(screen.getByText("Waiting for payment")).toBeInTheDocument();
    expectNoNumber();

    approve(bar);
    expect(await screen.findByRole("status", NUMBER)).toHaveTextContent("47");
    expect(await screen.findByText(/Paid · Card ·/)).toBeInTheDocument();
    expect(await screen.findByRole("img", { name: "QR code for the receipt" })).toBeInTheDocument();
    expect(screen.queryByText("Waiting for card")).not.toBeInTheDocument();
  });

  it("can't be edited or discarded from the moment the reader has it, also before the board hears", async () => {
    const { user } = openPayment();
    await expectChangeable();
    await user.click(await screen.findByRole("button", { name: "Card reader" }));
    await screen.findByText("Waiting for card");
    expectNotChangeable();
  });

  it("stays unpaid after a decline, says why, and goes through on Retry", async () => {
    const retries = recordBodies("/card-reader-payment/retry");
    const bar = openPayment();
    await startOnReader(bar);
    decline(bar);

    expect(await screen.findByRole("alert")).toHaveTextContent("Card declined: insufficient funds");
    const failure = within(screen.getByRole("region", { name: "Card reader payment" }));
    expectNoNumber();
    await expectChangeable();

    await bar.user.click(failure.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Waiting for card")).toBeInTheDocument();
    expect(retries).toEqual([{ expectedTotalCents: 1200 }]);

    freeze(bar);
    approve(bar);
    expect(await screen.findByRole("status", NUMBER)).toBeInTheDocument();
  });

  it("can be paid in cash after a decline", async () => {
    const bar = openPayment(pickupReaderBills.declined);
    await bar.user.click(await screen.findByRole("button", { name: "Paid in cash" }));
    await bar.user.click(await screen.findByRole("button", { name: "Confirm payment" }));
    expect(await screen.findByRole("status", NUMBER)).toBeInTheDocument();
  });

  it("goes back to the ways to pay on Cancel, with the order still there to change", async () => {
    const bar = openPayment();
    await startOnReader(bar);
    mockBillResponse(200, pickupReaderBills.offered);
    await bar.user.click(screen.getByRole("button", { name: "Cancel" }));
    unfreeze(bar, "CANCELLED");

    expect(await screen.findByText("The card reader payment was cancelled.")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Card reader" })).toBeEnabled();
    expect(screen.getByText("Waiting for payment")).toBeInTheDocument();
    await expectChangeable();
    expectNoNumber();
  });

  it("shows the number when Cancel comes too late", async () => {
    const bar = openPayment();
    await startOnReader(bar);
    mockCancelCardReaderPaymentResponse(409, { code: "BILL_PAID" });
    mockBillResponse(200, paidOnReader);
    await bar.user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByText("The card already went through, so the bill is paid.")).toBeInTheDocument();
    expect(await screen.findByRole("status", NUMBER)).toBeInTheDocument();
  });

  it.each([
    ["EXPIRED", "The card reader payment timed out: no card was presented."],
    ["STAFF_PAYMENT", "The card reader payment was stopped: staff recorded a payment or discarded the order."],
  ] as const)("says why the reader stopped on %s, without speaking of a table", async (reason, note) => {
    const bar = openPayment();
    await startOnReader(bar);
    unfreeze(bar, reason);
    expect(await screen.findByText(note)).toBeInTheDocument();
  });

  it.each([
    ["pickup", "This reader is busy with Pickup (Ada)."],
    ["somethingElse", "The card reader is busy with another payment."],
  ] as const)("says what the reader is busy with: %s", async (other, message) => {
    const { status, body } = cardReaderBusyWith[other];
    mockStartCardReaderPaymentResponse(status, body);
    const { user } = openPayment();
    await user.click(await screen.findByRole("button", { name: "Card reader" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });

  it("greys out a reader that takes another Pickup's payment, by its name", async () => {
    openPayment({
      ...pickupReaderBills.offered,
      cardReader: {
        ...pickupReaderBills.offered.cardReader!,
        readers: [readerBusyWithPickup, cardReaders.terrasse, { ...cardReaders.simulated, busyWith: null }],
      },
    });
    expect(await screen.findByText("Busy with Pickup (Ada)")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Bar/ })).toBeDisabled();
  });

  it("says the order was discarded when a colleague did so before the reader was started", async () => {
    const { user } = openPayment();
    const button = await screen.findByRole("button", { name: "Card reader" });
    mockStartCardReaderPaymentResponse(409, { code: "SESSION_CLOSED" });
    mockBillResponse(200, discardedPickupBill);
    await user.click(button);
    expect(await screen.findByText("This order was discarded")).toBeInTheDocument();
  });
});

describe("reloading the page during a card reader payment", () => {
  it("still waits for the card, and shows the number when it goes through", async () => {
    const bar = openPayment(pickupReaderBills.paying, payingBoard);
    expect(await screen.findByText("Waiting for card")).toBeInTheDocument();
    expect(screen.queryByText("Paying online")).not.toBeInTheDocument();
    expectNotChangeable();

    approve(bar);
    expect(await screen.findByRole("status", NUMBER)).toBeInTheDocument();
  });

  it("can't be edited or discarded while only the bill has loaded", async () => {
    mockBillResponse(200, pickupReaderBills.paying);
    renderBar({ path: `/bar/pickup/${PICKUP_ID}`, board: pickupBoards.none });
    await screen.findByText("Waiting for card");
    expectNotChangeable();
  });

  it("can still be cancelled", async () => {
    const cancels: string[] = [];
    const bar = openPayment(pickupReaderBills.paying, payingBoard);
    await screen.findByText("Waiting for card");
    server.use(
      http.post(apiPaths.cancelCardReaderPayment, ({ params }) => {
        cancels.push(String(params.sessionId));
        mockBillResponse(200, pickupReaderBills.offered);
        return HttpResponse.json({ status: "open" });
      })
    );
    await bar.user.click(screen.getByRole("button", { name: "Cancel" }));
    unfreeze(bar, "CANCELLED");
    expect(await screen.findByRole("button", { name: "Card reader" })).toBeEnabled();
    await expectChangeable();
    expect(cancels).toEqual([PICKUP_ID]);
  });

  it("shows the decline that came meanwhile, with Retry", async () => {
    openPayment(pickupReaderBills.declined);
    expect(await screen.findByText("Card declined: insufficient funds")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
    await expectChangeable();
  });

  it("shows the number when the card went through meanwhile", async () => {
    openPayment(paidOnReader, pickupBoards.placed);
    expect(await screen.findByRole("status", NUMBER)).toBeInTheDocument();
    expect(await screen.findByText(/Paid · Card ·/)).toBeInTheDocument();
  });

  it("catches up after the connection was lost while the card went through", async () => {
    const bar = openPayment(pickupReaderBills.paying, payingBoard);
    await screen.findByText("Waiting for card");
    act(() => bar.realtime.client().disconnect());
    mockBillResponse(200, paidOnReader);
    mockStaffBoardResponse(200, pickupBoards.placed);
    bar.realtime.open();
    expect(await screen.findByRole("status", NUMBER)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Waiting for card")).not.toBeInTheDocument());
  });
});

describe("the list of Pickups during a card reader payment", () => {
  it("marks the order as being paid, and lets it go again after a decline", async () => {
    const bar = renderBar({ board: pickupBoards.waiting });
    const card = within(await screen.findByRole("article", { name: "Ada" }));
    freeze(bar);
    expect(card.getByText("Being paid")).toBeInTheDocument();
    decline(bar);
    expect(card.queryByText("Being paid")).not.toBeInTheDocument();
  });
});
