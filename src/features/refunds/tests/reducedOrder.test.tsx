import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PICKUP_ID, paidPickup, paidPickupBill, pickupBoards, releasedOrder } from "../../../mocks/fixtures/pickups";
import { mockRefunds } from "../../../mocks/overrides";
import { clearTokens } from "../../../shared/api/tokens";
import type { Order, StaffBoard } from "../../../shared/realtime/protocol";
import { renderBar } from "../../pickup/tests/renderBar";

afterEach(() => clearTokens());

const MARGHERITA = "dish-margherita";
const SPEZI = "drink-spezi";

/** Pickup 47 (2 Margherita slices, a Spezi) after so many of each were refunded, as `order.updated` carries it. */
const reducedOrder = (status: Order["status"], refunded: Record<string, number>, rev = 3): Order => {
  const order = releasedOrder(status);
  const items = order.items.map((item) => ({ ...item, refundedQuantity: refunded[item.productId] ?? 0 }));
  return {
    ...order,
    rev,
    items,
    tickets: order.tickets.map((ticket) =>
      items.every((item) => item.station !== ticket.station || item.refundedQuantity === item.quantity)
        ? { ...ticket, status: "cancelled", cancelReason: "Refunded" }
        : ticket
    ),
  };
};

const boardWith = (order: Order): StaffBoard => ({ ...pickupBoards.none, sessions: [paidPickup], orders: [order] });

const refundedList = "Refunded, leave out";

describe("a ticket of which something was refunded while it is worked on", () => {
  it("lists what is still to be made, and apart from it what is not", async () => {
    mockRefunds();
    const { realtime } = renderBar({ path: "/bar?view=orders", board: boardWith(releasedOrder("preparing")) });
    const ticket = within(await screen.findByRole("article", { name: "Kitchen ticket for pickup 47" }));
    expect(ticket.getByText("2×")).toBeInTheDocument();
    expect(ticket.queryByRole("list", { name: refundedList })).not.toBeInTheDocument();

    realtime.emit("order.updated", { order: reducedOrder("preparing", { [MARGHERITA]: 1 }) });

    const toMake = within(ticket.getByRole("list", { name: "Items" }));
    expect(toMake.getByRole("listitem")).toHaveTextContent("1×Margherita sliceno basil");
    expect(within(ticket.getByRole("list", { name: refundedList })).getByRole("listitem")).toHaveTextContent(
      "1×Margherita slice"
    );
    expect(ticket.getByText("· 1 items")).toBeInTheDocument();
    // The ticket's total is that of what is still on it.
    expect(ticket.getByText("4,50 €")).toBeInTheDocument();
  });

  it("tells the stations at once what to leave out, without the reason or the money", async () => {
    const pickup = mockRefunds();
    const { realtime } = renderBar({ path: "/bar?view=orders", board: boardWith(releasedOrder("preparing")), role: "kitchen" });
    await screen.findByRole("article", { name: "Bar ticket for pickup 47" });

    realtime.emit("order.updated", { order: reducedOrder("preparing", { [MARGHERITA]: 1, [SPEZI]: 1 }) });
    realtime.emit("refund.updated", { refund: pickup.refundElsewhere("done", { [MARGHERITA]: 1, [SPEZI]: 1 }) });

    expect(await screen.findByText("Pickup 47: leave out 1× Margherita slice, 1× Spezi (refunded)")).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "Bar ticket for pickup 47" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Oven broke/)).not.toBeInTheDocument();
    expect(screen.queryByText(/7,50/)).not.toBeInTheDocument();
  });

  it("names only what this refund took off, and nothing that was handed over", async () => {
    mockRefunds();
    const order = reducedOrder("preparing", { [MARGHERITA]: 1 });
    const served: Order = { ...order, tickets: order.tickets.map((t) => (t.station === "bar" ? { ...t, status: "served" } : t)) };
    const { realtime } = renderBar({ path: "/bar?view=orders", board: boardWith(served) });
    await screen.findByRole("article", { name: "Kitchen ticket for pickup 47" });

    const next = reducedOrder("preparing", { [MARGHERITA]: 2, [SPEZI]: 1 }, 4);
    const update = { order: { ...next, tickets: next.tickets.map((t) => (t.station === "bar" ? { ...t, status: "served" as const } : t)) } };
    realtime.emit("order.updated", update);
    realtime.emit("order.updated", update);

    expect(await screen.findAllByText(/leave out/)).toHaveLength(1);
    expect(screen.getByText("Pickup 47: leave out 1× Margherita slice (refunded)")).toBeInTheDocument();
  });
});

describe("a Pickup of which something was refunded, at the counter", () => {
  it("is handed over without it", async () => {
    mockRefunds();
    renderBar({ board: boardWith(reducedOrder("ready", { [SPEZI]: 1 })) });
    const card = within(await screen.findByRole("article", { name: "Pickup 47" }));
    expect(within(card.getByRole("list", { name: "Items" })).getAllByRole("listitem")).toHaveLength(1);
    expect(card.getByText("2×")).toBeInTheDocument();
    expect(within(card.getByRole("list", { name: refundedList })).getByRole("listitem")).toHaveTextContent("1×Spezi");
  });

  it.each(["bar", "kitchen"])("shows %s staff on its page what is left, not why or how much was given back", async (role) => {
    const pickup = mockRefunds();
    pickup.refundElsewhere("done", { [SPEZI]: 1 });
    renderBar({ path: `/bar/pickup/${PICKUP_ID}`, board: boardWith(pickup.bill().orders[0]), role });

    const refunds = within(await screen.findByRole("list", { name: "Refunds" }));
    expect(refunds.getByText("Refunded")).toBeInTheDocument();
    expect(refunds.getByText(/1× Spezi/)).toBeInTheDocument();
    expect(refunds.queryByText(/Oven broke/)).not.toBeInTheDocument();
    expect(refunds.queryByText(/3,00/)).not.toBeInTheDocument();
    expect(refunds.queryByRole("listitem", { name: /3,00/ })).not.toBeInTheDocument();
    expect(refunds.queryByRole("link", { name: "Show refund receipt" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: refundedList })).getByText("Spezi")).toBeInTheDocument();
  });
});

describe("the bill of a closed Pickup of which something was refunded", () => {
  it("lists what was handed over and what was refunded, and adds up", async () => {
    const pickup = mockRefunds({ ...paidPickupBill, orders: [releasedOrder("served")] });
    pickup.refundElsewhere("done", { [MARGHERITA]: 1 });
    const { user } = renderBar({
      board: {
        ...pickupBoards.none,
        recentlyClosed: [
          { ...pickup.bill().session, tableNumber: null, status: "closed", closedAt: "2026-11-07T18:55:00.000Z", totalCents: 750, refundedCents: 450 },
        ],
      },
    });
    await user.click(await screen.findByRole("button", { name: /Pickup 47/ }));

    const bill = within(await screen.findByRole("dialog", { name: "Pickup 47 bill" }));
    const kept = within(await bill.findByRole("list", { name: "Items" })).getAllByRole("listitem");
    expect(kept.map((line) => line.textContent)).toEqual([expect.stringMatching(/^1×Margherita slice4,50/), expect.stringMatching(/^1×Spezi3,00/)]);
    expect(within(bill.getByRole("list", { name: refundedList })).getByRole("listitem")).toHaveTextContent("1×Margherita slice");
    expect(bill.getByText("7,50 €")).toBeInTheDocument();
  });
});
