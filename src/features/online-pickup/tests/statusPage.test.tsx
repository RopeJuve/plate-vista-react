import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContextProvider } from "../../../contexts/ContextProvider";
import { imbissMenu } from "../../../mocks/fixtures/onlinePickup";
import { SIGNED_RECEIPT_TOKEN } from "../../../mocks/fixtures/receipts";
import { mockOnlinePickups, mockPickupStatusResponse } from "../../../mocks/overrides";
import type { OrderStatus } from "../../../shared/realtime/protocol";
import { createMockRealtime } from "../../../test/mockRealtime";
import RealtimeTestProviders from "../../../test/RealtimeTestProviders";
import { attemptFor, pickupCartId, rememberPickup } from "../pickupDraft";
import PickupStatusPage from "../PickupStatusPage";

const [margherita, , , , lemonade] = imbissMenu;
const cartKey = `cart:${pickupCartId("pizza-eck", null)}`;

const openPage = (pickupToken: string, query = "") => {
  const realtime = createMockRealtime();
  render(
    <ContextProvider>
      <RealtimeTestProviders realtime={realtime} path={`/r/pizza-eck/pickup/${pickupToken}${query}`}>
        <Routes>
          <Route path="/r/:slug/pickup/:pickupToken" element={<PickupStatusPage />} />
        </Routes>
      </RealtimeTestProviders>
    </ContextProvider>
  );
  return realtime;
};

/** What the server tells the guest's socket when a ticket moves; the page asks for the rest. */
const ticketMoved = (status: OrderStatus) => ({ orderId: "order-1", status, rev: 3, tickets: [], totalCents: 700 });

const numberShown = () => screen.findByRole("heading", { level: 1, name: "Pickup 47" });

/** What a screen reader is told as it changes. */
const announced = () => screen.getAllByRole("status").map((region) => region.textContent);

/** A Pickup the cart on this device was sent as. */
const placeFromCart = (pickups: ReturnType<typeof mockOnlinePickups>) => {
  const token = pickups.place();
  const items = [{ productId: margherita._id, quantity: 2, notes: "" }];
  localStorage.setItem(cartKey, JSON.stringify(items));
  rememberPickup("pizza-eck", attemptFor("pizza-eck", items, "Mira"), token);
  return token;
};

const showTab = () => act(() => void document.dispatchEvent(new Event("visibilitychange")));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

describe("a paid Pickup", () => {
  it("shows its number, name, dishes, total and where it stands", async () => {
    const pickups = mockOnlinePickups();
    const token = pickups.place({
      items: [
        { productId: margherita._id, quantity: 2, notes: "Extra hot" },
        { productId: lemonade._id, quantity: 1 },
      ],
    });
    pickups.markPaid(token);
    openPage(token);

    expect(await numberShown()).toBeInTheDocument();
    expect(screen.getByText("for Mira")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Received" })).toBeInTheDocument();
    const [slices, drink] = within(screen.getByRole("list", { name: "Your order" })).getAllByRole("listitem");
    expect(slices).toHaveTextContent(/2×.*Margherita slice.*Extra hot.*7,00/);
    expect(drink).toHaveTextContent(/1×.*Lemonade.*3,20/);
    expect(screen.getByText(/10,20/)).toBeInTheDocument();
  });

  it("follows the kitchen live, up to handing over", async () => {
    const pickups = mockOnlinePickups();
    const token = pickups.place();
    pickups.markPaid(token);
    const realtime = openPage(token);
    await numberShown();

    pickups.move(token, "preparing");
    realtime.emit("order.statusChanged", ticketMoved("preparing"));
    expect(await screen.findByRole("heading", { name: "Preparing" })).toBeInTheDocument();

    pickups.move(token, "ready");
    realtime.emit("order.statusChanged", ticketMoved("ready"));
    expect(await screen.findByRole("heading", { name: "Ready to collect" })).toBeInTheDocument();
    expect(announced()).toContainEqual(expect.stringContaining("Pickup 47: Ready to collect"));

    pickups.move(token, "served");
    realtime.emit("order.statusChanged", ticketMoved("served"));
    expect(await screen.findByRole("heading", { name: "Handed over" })).toBeInTheDocument();
    await waitFor(() => expect(realtime.client().getStatus()).toBe("closed"));
    expect(screen.getByRole("heading", { level: 1, name: "Pickup 47" })).toBeInTheDocument();
  });

  it("tells the drinks from the food", async () => {
    const pickups = mockOnlinePickups();
    const token = pickups.place({
      items: [
        { productId: margherita._id, quantity: 1 },
        { productId: lemonade._id, quantity: 1 },
      ],
    });
    pickups.markPaid(token);
    pickups.move(token, "preparing", "kitchen");
    pickups.move(token, "ready", "bar");
    openPage(token);

    expect(await screen.findByRole("heading", { name: "Preparing" })).toBeInTheDocument();
    expect(screen.getByText("Your drinks are ready. The food needs a little longer.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Step 4 of 5: Ready" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Step 3 of 5: Preparing" })).toBeInTheDocument();
  });

  it.each([
    ["served", "Handed over"],
    ["cancelled", "Cancelled"],
  ] as const)("is still there after it ended as %s", async (status, title) => {
    const pickups = mockOnlinePickups();
    const token = pickups.place();
    pickups.markPaid(token);
    pickups.move(token, status);
    const realtime = openPage(token);

    expect(await numberShown()).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View receipt" })).toHaveAttribute(
      "href",
      `/receipt/${SIGNED_RECEIPT_TOKEN}`
    );
    expect(realtime.client().getStatus()).toBe("closed");
  });

  it("does not call an order ready that the restaurant has closed", async () => {
    const pickups = mockOnlinePickups();
    const token = pickups.place();
    pickups.markPaid(token);
    pickups.move(token, "ready");
    pickups.changeStatus(token, { closedAt: "2026-12-30T12:00:00.000Z", guestName: null });
    openPage(token);

    expect(await screen.findByRole("heading", { name: "Closed" })).toBeInTheDocument();
    expect(screen.queryByText(/Ready to collect/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^for/)).not.toBeInTheDocument();
  });

  it("empties the cart it was sent from", async () => {
    const pickups = mockOnlinePickups();
    const token = placeFromCart(pickups);
    pickups.markPaid(token);
    openPage(token);

    await numberShown();
    await waitFor(() => expect(localStorage.getItem(cartKey)).toBeNull());
  });

  it("leaves a cart alone that was filled after it", async () => {
    const pickups = mockOnlinePickups();
    const earlier = pickups.place();
    pickups.markPaid(earlier);
    placeFromCart(pickups);
    openPage(earlier);

    await numberShown();
    expect(localStorage.getItem(cartKey)).not.toBeNull();
  });
});

describe("a refunded Pickup", () => {
  it("shows live what was given back, next to what was paid", async () => {
    const pickups = mockOnlinePickups();
    const token = pickups.place();
    pickups.markPaid(token);
    const realtime = openPage(token);
    await numberShown();

    pickups.refund(token);
    realtime.emit("bill.refunded", {
      sessionId: "session-1",
      refundId: "refund-1",
      amountCents: 700,
      refundedCents: 700,
      receiptToken: "refund-receipt-token-1",
    });

    expect(await screen.findByRole("heading", { name: "Cancelled" })).toBeInTheDocument();
    expect(screen.getByText("Paid").parentElement).toHaveTextContent(/7,00/);
    expect(screen.getByText("Refunded").parentElement).toHaveTextContent(/-7,00/);
    expect(screen.getByRole("link", { name: /^Refund receipt: 7,00\s€, \d\d:\d\d$/ })).toHaveAttribute(
      "href",
      "/refund-receipts/refund-receipt-token-1"
    );
  });

  it("says which dishes the guest won't be handed when only some were refunded", async () => {
    const pickups = mockOnlinePickups();
    const token = pickups.place({
      items: [
        { productId: margherita._id, quantity: 2 },
        { productId: lemonade._id, quantity: 1 },
      ],
    });
    pickups.markPaid(token);
    const [slices, drink] = pickups.pickups()[0].status.items;
    pickups.changeStatus(token, {
      items: [{ ...slices, refundedQuantity: 1 }, drink],
      totalCents: 670,
      refundedCents: 350,
      refunds: [{ amountCents: 350, refundedAt: "2026-12-30T12:00:00.000Z", receiptToken: "refund-receipt-token-1" }],
    });
    openPage(token);
    await numberShown();

    const [first, second] = within(screen.getByRole("list", { name: "Your order" })).getAllByRole("listitem");
    expect(first).toHaveTextContent("1 of 2 refunded, 1 left for you");
    expect(second).not.toHaveTextContent("refunded");
    expect(screen.getByText("Paid").parentElement).toHaveTextContent(/10,20/);
    expect(screen.getByText("Refunded").parentElement).toHaveTextContent(/-3,50/);
    expect(screen.getByRole("heading", { name: "Received" })).toBeInTheDocument();
  });

  it("has a receipt for each refund", async () => {
    const pickups = mockOnlinePickups();
    const token = pickups.place();
    pickups.markPaid(token);
    pickups.refund(token);
    pickups.changeStatus(token, {
      refunds: [
        { amountCents: 350, refundedAt: "2026-12-30T12:00:00.000Z", receiptToken: "first" },
        { amountCents: 340, refundedAt: "2026-12-30T12:10:00.000Z", receiptToken: "second" },
      ],
    });
    openPage(token);
    await numberShown();

    const links = within(screen.getByRole("list", { name: "Refund receipts" })).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/refund-receipts/first", "/refund-receipts/second"]);
  });

  it("sends the guest to the restaurant when the refunded money did not arrive", async () => {
    const pickups = mockOnlinePickups();
    const token = pickups.place();
    pickups.markPaid(token);
    pickups.refund(token);
    pickups.changeStatus(token, { refunds: [], refundedCents: 0 });
    openPage(token);
    await numberShown();

    expect(screen.getByText(/refund didn't reach you/)).toBeInTheDocument();
    expect(screen.queryByText("Refunded")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Refund receipt/ })).not.toBeInTheDocument();
  });
});

describe("a Pickup that is not paid", () => {
  it("waits for the payment without a number, then shows it", async () => {
    const pickups = mockOnlinePickups();
    const token = placeFromCart(pickups);
    const realtime = openPage(token, "?payment=return");

    expect(await screen.findByRole("heading", { name: "Confirming your payment…" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1, name: /^Pickup/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View receipt" })).not.toBeInTheDocument();
    expect(localStorage.getItem(cartKey)).not.toBeNull();

    pickups.markPaid(token);
    realtime.emit("bill.paid", {
      sessionId: "session-1",
      paymentId: "payment-1",
      receiptToken: SIGNED_RECEIPT_TOKEN,
      method: "ONLINE",
      totalCents: 700,
    });

    expect(await numberShown()).toBeInTheDocument();
    expect(announced()).toContainEqual(expect.stringContaining("Pickup 47: Received"));
    expect(localStorage.getItem(cartKey)).toBeNull();
  });

  it("finds out by asking again when no event arrives, and says when it takes long", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const pickups = mockOnlinePickups();
    const token = pickups.place();
    openPage(token);
    await screen.findByRole("heading", { name: "Confirming your payment…" });

    await act(() => vi.advanceTimersByTimeAsync(70_000));
    expect(await screen.findByRole("heading", { name: "Your payment isn't confirmed yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to your order" })).toHaveAttribute("href", "/r/pizza-eck/pickup");

    pickups.markPaid(token);
    await act(() => vi.advanceTimersByTimeAsync(16_000));
    expect(await numberShown()).toBeInTheDocument();
  });

  it("says that nothing was ordered when it was abandoned, and keeps the cart", async () => {
    const pickups = mockOnlinePickups();
    const token = placeFromCart(pickups);
    pickups.close(token);
    const realtime = openPage(token);

    expect(await screen.findByRole("heading", { name: "Payment not completed" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the menu" })).toHaveAttribute("href", "/r/pizza-eck/pickup");
    expect(localStorage.getItem(cartKey)).not.toBeNull();
    expect(realtime.client().getStatus()).toBe("closed");
  });
});

describe("a Pickup whose payment came too late", () => {
  it.each(["", "?payment=return"])("tells a guest who opens the link later that it was refunded (%s)", async (query) => {
    const pickups = mockOnlinePickups();
    const token = placeFromCart(pickups);
    pickups.refundLate(token, 700);
    openPage(token, query);

    expect(await screen.findByRole("heading", { name: "Your payment was refunded" })).toBeInTheDocument();
    expect(screen.getByText(/arrived too late, so nothing was ordered/)).toHaveTextContent(/7,00\s€/);
    expect(screen.queryByText("Payment not completed")).not.toBeInTheDocument();
    expect(localStorage.getItem(cartKey)).not.toBeNull();
  });
});

describe("a link or connection that doesn't work", () => {
  it("says when there is no such Pickup", async () => {
    mockOnlinePickups();
    openPage("0123456789abcdef0123456789abcdef");

    expect(await screen.findByRole("heading", { name: "Order not found" })).toBeInTheDocument();
  });

  it("can be tried again when it could not be loaded", async () => {
    const pickups = mockOnlinePickups();
    const token = pickups.place();
    pickups.markPaid(token);
    mockPickupStatusResponse(500, { code: "INTERNAL" });
    openPage(token);
    const again = await screen.findByRole("button", { name: "Try again" });
    mockOnlinePickups();
    mockPickupStatusResponse(200, pickups.pickups()[0].status);

    await userEvent.click(again);

    expect(await numberShown()).toBeInTheDocument();
  });

  it("keeps the last state on screen when offline, says so, and catches up", async () => {
    const pickups = mockOnlinePickups();
    const token = pickups.place();
    pickups.markPaid(token);
    openPage(token);
    await numberShown();

    mockPickupStatusResponse(503, {});
    showTab();
    expect(await screen.findByText(/may be out of date/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Pickup 47" })).toBeInTheDocument();

    pickups.move(token, "ready");
    mockPickupStatusResponse(200, pickups.pickups()[0].status);
    showTab();
    expect(await screen.findByRole("heading", { name: "Ready to collect" })).toBeInTheDocument();
    expect(screen.queryByText(/may be out of date/)).not.toBeInTheDocument();
  });
});
