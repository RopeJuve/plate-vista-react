import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  discardedPickupBill,
  heldOrder,
  paidPickup,
  paidPickupBill,
  PICKUP_ID,
  PICKUP_ORDER_ID,
  pickupBoards,
  releasedOrder,
} from "../../../mocks/fixtures/pickups";
import { restaurantSettings } from "../../../mocks/fixtures/restaurantSettings";
import { mockBillResponse, mockPayResponse, mockStaffBoardResponse } from "../../../mocks/overrides";
import { clearTokens } from "../../../shared/api/tokens";
import { ProtocolError, type Order } from "../../../shared/realtime/protocol";
import { renderBar } from "./renderBar";

afterEach(() => {
  clearTokens();
  localStorage.clear();
});

type Bar = ReturnType<typeof renderBar>;

const tapInOrder = async ({ user }: Bar) => {
  await user.click(await screen.findByRole("button", { name: /^Margherita slice/ }));
  await user.click(screen.getByRole("button", { name: /^Margherita slice/ }));
};

const answerCreate = ({ realtime }: Bar, order: Order = heldOrder) => {
  mockStaffBoardResponse(200, pickupBoards.waiting);
  realtime.onRequest(({ type }) => (type === "order.create" ? { order } : undefined));
};

describe("entering a counter order", () => {
  it("asks for no table, takes an optional name and goes straight to the payment", async () => {
    const bar = renderBar();
    await bar.user.click(await screen.findByRole("link", { name: "New order" }));
    await tapInOrder(bar);
    await bar.user.type(screen.getByRole("textbox", { name: "Name (optional)" }), "Ada");
    answerCreate(bar);
    await bar.user.click(screen.getByRole("button", { name: "Take payment" }));

    expect(bar.realtime.requests()).toEqual([
      {
        type: "order.create",
        requestId: undefined,
        payload: {
          clientOrderId: expect.any(String),
          items: [{ productId: "dish-margherita", quantity: 2, notes: "" }],
          pickup: { guestName: "Ada" },
        },
      },
    ]);
    expect(await screen.findByRole("heading", { name: "Ada" })).toBeInTheDocument();
    expect(screen.getByText("Waiting for payment")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Paid in cash" })).toBeInTheDocument();
  });

  it("sends no name when none was typed", async () => {
    const bar = renderBar({ path: "/bar/counter" });
    await tapInOrder(bar);
    answerCreate(bar);
    await bar.user.click(screen.getByRole("button", { name: "Take payment" }));
    expect(bar.realtime.requests()[0].payload).toMatchObject({ pickup: {} });
  });

  it("resends the same order, name included, when the connection drops while it is sent", async () => {
    const bar = renderBar({ path: "/bar/counter" });
    await tapInOrder(bar);
    await bar.user.type(screen.getByRole("textbox", { name: "Name (optional)" }), "Ada");
    bar.realtime.onRequest(() => Promise.reject(new ProtocolError("TIMEOUT", "Timed out")));
    await bar.user.click(screen.getByRole("button", { name: "Take payment" }));
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();

    answerCreate(bar);
    act(() => bar.realtime.client().disconnect());
    bar.realtime.open();
    expect(await screen.findByText("Waiting for payment")).toBeInTheDocument();
    const [first, second] = bar.realtime.requests();
    expect(second.payload).toEqual(first.payload);
  });

  it("keeps the pad when a colleague discarded the order before it was resent", async () => {
    const bar = renderBar({ path: "/bar/counter" });
    await tapInOrder(bar);
    answerCreate(bar, { ...heldOrder, status: "cancelled" });
    await bar.user.click(screen.getByRole("button", { name: "Take payment" }));
    expect(await screen.findByText("This order was discarded.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Take payment" })).toBeEnabled();
  });

  it("says so when pickup was just switched off", async () => {
    const bar = renderBar({ path: "/bar/counter" });
    await tapInOrder(bar);
    bar.realtime.onRequest(() => Promise.reject(new ProtocolError("PICKUP_DISABLED", "Pickup is off")));
    await bar.user.click(screen.getByRole("button", { name: "Take payment" }));
    expect(await screen.findByText("Pickup is switched off, so no counter orders can be taken.")).toBeInTheDocument();
  });

  it.each([
    [
      "PICKUP_UNAVAILABLE",
      "Pickup orders cannot be taken right now: this server still has to be set up for them",
      "Pickup orders cannot be taken right now: this server still has to be set up for them",
    ],
    [
      "BILL_EMPTY",
      "This pickup costs nothing, so it can't be paid; add an item with a price",
      "This order costs nothing, so there is nothing to pay. Add something with a price.",
    ],
  ] as const)("keeps what was entered and says why after %s", async (code, message, text) => {
    const bar = renderBar({ path: "/bar/counter" });
    await tapInOrder(bar);
    await bar.user.type(screen.getByRole("textbox", { name: "Name (optional)" }), "Ada");
    bar.realtime.onRequest(() => Promise.reject(new ProtocolError(code, message)));
    await bar.user.click(screen.getByRole("button", { name: "Take payment" }));

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Name (optional)" })).toHaveValue("Ada");
    expect(screen.getByRole("button", { name: "Remove Margherita slice" })).toBeInTheDocument();

    answerCreate(bar);
    await bar.user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Waiting for payment")).toBeInTheDocument();
  });

  it("opens the start screen instead when pickup is switched off", async () => {
    renderBar({ path: "/bar/counter", settings: restaurantSettings.restaurant });
    expect(await screen.findByRole("tab", { selected: true })).toHaveTextContent("Dine In");
  });
});

describe("editing an unpaid order", () => {
  it("starts from what was entered, keeps the notes, and goes back to the payment", async () => {
    const bar = renderBar({ path: `/bar/counter/${PICKUP_ID}`, board: pickupBoards.waiting });
    const name = await screen.findByRole("textbox", { name: "Name (optional)" });
    expect(name).toHaveValue("Ada");
    await bar.user.clear(name);
    await bar.user.click(screen.getByRole("button", { name: "Remove Spezi" }));
    await bar.user.click(screen.getByRole("button", { name: "Save and take payment" }));

    expect(bar.realtime.requests()).toEqual([
      expect.objectContaining({
        type: "order.update",
        payload: {
          orderId: PICKUP_ORDER_ID,
          items: [{ productId: "dish-margherita", quantity: 2, notes: "no basil" }],
          pickup: { guestName: "" },
        },
      }),
    ]);
    expect(await screen.findByText("Waiting for payment")).toBeInTheDocument();
  });

  it("stays on the changed order when it would cost nothing", async () => {
    const bar = renderBar({ path: `/bar/counter/${PICKUP_ID}`, board: pickupBoards.waiting });
    await bar.user.click(await screen.findByRole("button", { name: "Remove Spezi" }));
    bar.realtime.onRequest(() => Promise.reject(new ProtocolError("BILL_EMPTY", "This pickup costs nothing")));
    await bar.user.click(screen.getByRole("button", { name: "Save and take payment" }));

    expect(
      await screen.findByText("This order costs nothing, so there is nothing to pay. Add something with a price.")
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Name (optional)" })).toHaveValue("Ada");
    expect(screen.queryByRole("button", { name: "Remove Spezi" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save and take payment" })).toBeEnabled();
  });

  it("shows the number instead once a colleague has taken the payment", async () => {
    const bar = renderBar({ path: `/bar/counter/${PICKUP_ID}`, board: pickupBoards.waiting });
    await screen.findByRole("textbox", { name: "Name (optional)" });
    mockStaffBoardResponse(200, pickupBoards.placed);
    mockBillResponse(200, paidPickupBill);
    bar.realtime.emit("pickup.updated", { session: paidPickup });
    expect(await screen.findByRole("status", { name: "Pickup number 47" })).toBeInTheDocument();
  });
});

describe("paying a counter order", () => {
  const openPayment = () => renderBar({ path: `/bar/pickup/${PICKUP_ID}`, board: pickupBoards.waiting });

  it.each([
    ["Paid in cash", "CASH", /Paid · Cash ·/],
    ["Paid by card", "CARD_TERMINAL", /Paid · Card ·/],
  ])("%s: shows the number to read out and the receipt QR code", async (button, _method, paidText) => {
    const { user } = openPayment();
    await user.click(await screen.findByRole("button", { name: button }));
    await user.click(await screen.findByRole("button", { name: "Confirm payment" }));

    expect(await screen.findByRole("status", { name: "Pickup number 47" })).toHaveTextContent("47");
    expect(screen.getByText(paidText)).toBeInTheDocument();
    expect(await screen.findByRole("img", { name: "QR code for the receipt" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New order" })).toHaveAttribute("href", "/bar/counter");
    expect(screen.queryByRole("button", { name: "Discard" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
    // It closes by itself once it is handed over; the server refuses to close it before (PICKUP_IN_PROGRESS).
    expect(screen.queryByRole("button", { name: /^Close/ })).not.toBeInTheDocument();
  });

  it("shows the number when the payment is taken on another screen", async () => {
    const { realtime } = openPayment();
    await screen.findByRole("button", { name: "Paid in cash" });
    mockBillResponse(200, paidPickupBill);
    realtime.emit("pickup.updated", { session: paidPickup });
    realtime.emit("order.created", { order: releasedOrder() });
    expect(await screen.findByRole("status", { name: "Pickup number 47" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Paid in cash" })).not.toBeInTheDocument());
  });

  it("still shows the number and receipt after the Pickup was handed over", async () => {
    mockBillResponse(200, { ...paidPickupBill, session: { ...paidPickupBill.session, status: "closed" } });
    renderBar({ path: `/bar/pickup/${PICKUP_ID}` });
    expect(await screen.findByRole("status", { name: "Pickup number 47" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show receipt" })).toBeInTheDocument();
  });

  it("can discard the order instead, and goes back to the list", async () => {
    const { user } = openPayment();
    await user.click(await screen.findByRole("button", { name: "Discard" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Discard order" }));
    expect(await screen.findByRole("heading", { name: "Pickups", level: 1 })).toBeInTheDocument();
  });

  it("says so when a colleague discarded the order", async () => {
    const { realtime } = openPayment();
    await screen.findByRole("button", { name: "Paid in cash" });
    mockBillResponse(200, discardedPickupBill);
    realtime.emit("session.closed", { sessionId: PICKUP_ID, tableId: null });
    expect(await screen.findByText("This order was discarded")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Paid in cash" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("does not take a payment for an order that was discarded a moment ago", async () => {
    const { user } = openPayment();
    await user.click(await screen.findByRole("button", { name: "Paid in cash" }));
    mockPayResponse(409, { code: "SESSION_CLOSED" });
    mockBillResponse(200, discardedPickupBill);
    await user.click(await screen.findByRole("button", { name: "Confirm payment" }));
    expect(await screen.findByText("This order was discarded")).toBeInTheDocument();
  });
});
