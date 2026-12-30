import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { paidPickup, PICKUP_ID, PICKUP_ORDER_ID, pickupBoards, releasedOrder, waitingPickup } from "../../../mocks/fixtures/pickups";
import { restaurantSettings } from "../../../mocks/fixtures/restaurantSettings";
import { staffBoard } from "../../../mocks/fixtures/staffBoard";
import { mockStaffBoardResponse } from "../../../mocks/overrides";
import { server } from "../../../mocks/server";
import { clearTokens } from "../../../shared/api/tokens";
import { ProtocolError } from "../../../shared/realtime/protocol";
import { renderBar } from "./renderBar";

afterEach(() => clearTokens());

const group = (name: string) => screen.findByRole("region", { name });

describe("where the staff screens start", () => {
  it.each([
    ["Pickups, without a tab for tables, when tables are switched off", restaurantSettings.imbiss, "Pickups", ["Pickups", "Orders"]],
    ["Pickups at an Imbiss that also has tables", { ...restaurantSettings.both, type: "imbiss" as const }, "Pickups", ["Dine In", "Pickups", "Orders"]],
    ["the tables at a Restaurant that also has pickup", restaurantSettings.both, "Dine In", ["Dine In", "Pickups", "Orders"]],
    ["the tables, without a tab for Pickups, when pickup is switched off", restaurantSettings.restaurant, "Dine In", ["Dine In", "Orders"]],
  ])("is %s", async (_case, settings, start, tabs) => {
    renderBar({ settings });
    expect(await screen.findByRole("tab", { selected: true })).toHaveTextContent(start);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(tabs);
  });

  it("has the other one a tap away", async () => {
    const { user } = renderBar({ settings: restaurantSettings.both, board: staffBoard });
    await user.click(await screen.findByRole("tab", { name: "Pickups" }));
    expect(await screen.findByRole("heading", { name: "Pickups", level: 1 })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Dine In/ }));
    expect(await screen.findByRole("button", { name: "Open table 4" })).toBeInTheDocument();
  });

  it("still shows the Pickups that were placed before pickup was switched off", async () => {
    renderBar({ settings: restaurantSettings.restaurant, board: pickupBoards.placed, path: "/bar?view=pickups" });
    expect(await screen.findByRole("article", { name: "Pickup 47" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New order" })).not.toBeInTheDocument();
  });

  it("reads the settings again when they could not be loaded at first", async () => {
    renderBar();
    server.use(http.get("*/restaurant/settings", () => HttpResponse.json({}, { status: 500 }), { once: true }));
    expect(await screen.findByRole("heading", { name: "Pickups", level: 1 })).toBeInTheDocument();
  });

  it("sends a link to a table to the start screen when tables are switched off", async () => {
    renderBar({ path: "/bar/table/table-4" });
    expect(await screen.findByRole("heading", { name: "Pickups", level: 1 })).toBeInTheDocument();
  });
});

describe("the list of Pickups", () => {
  it("shows a paid Pickup with its number, name, items, time and status", async () => {
    renderBar({ board: pickupBoards.placed });
    const card = within(await screen.findByRole("article", { name: "Pickup 47" }));
    expect(card.getByText("Ada")).toBeInTheDocument();
    expect(card.getByText("Margherita slice")).toBeInTheDocument();
    expect(card.getByText("no basil")).toBeInTheDocument();
    expect(card.getByText("Spezi")).toBeInTheDocument();
    // Placed is when it was paid (18:40), not when it was entered (18:35).
    expect(card.getByText(/^Placed/).querySelector("time")).toHaveAttribute("dateTime", "2026-11-07T18:40:00.000Z");
    expect(card.getAllByText("Pending")).toHaveLength(2);
    expect(card.queryByRole("button", { name: "Hand over" })).not.toBeInTheDocument();
    expect(within(await group("In progress")).getByRole("article")).toBeInTheDocument();
  });

  it("moves a Pickup to Ready, and hands over all of it at once", async () => {
    const { user, realtime } = renderBar({ board: pickupBoards.placed });
    await group("In progress");
    realtime.emit("order.statusChanged", {
      orderId: PICKUP_ORDER_ID,
      status: "ready",
      rev: 3,
      tickets: releasedOrder("ready").tickets,
      totalCents: 1200,
    });
    const ready = within(await group("Ready"));
    await user.click(ready.getByRole("button", { name: "Hand over" }));
    expect(realtime.requests()).toEqual([
      expect.objectContaining({ type: "order.status", payload: { orderId: PICKUP_ORDER_ID, status: "served" } }),
    ]);

    realtime.emit("session.closed", { sessionId: PICKUP_ID, tableId: null });
    await waitFor(() => expect(screen.queryByRole("article")).not.toBeInTheDocument());
    expect(screen.getByText("No Pickups right now")).toBeInTheDocument();
  });

  it("keeps orders waiting for payment apart, with no number and no way to hand them over", async () => {
    renderBar({ board: { ...pickupBoards.ready, sessions: [paidPickup, { ...waitingPickup, _id: "pickup-2" }] } });
    const waiting = within(await group("Waiting for payment"));
    expect(waiting.getByRole("article", { name: "Ada" })).toBeInTheDocument();
    expect(waiting.getByText("2× Margherita slice")).toBeInTheDocument();
    expect(waiting.getByText("12,00 €")).toBeInTheDocument();
    expect(waiting.getByRole("link", { name: "Take payment" })).toHaveAttribute("href", "/bar/pickup/pickup-2");
    expect(waiting.getByRole("link", { name: "Edit" })).toHaveAttribute("href", "/bar/counter/pickup-2");
    expect(waiting.queryByText(/Pickup/)).not.toBeInTheDocument();
    expect(waiting.queryByRole("button", { name: "Hand over" })).not.toBeInTheDocument();
  });

  it("shows no ticket on the rail while an order waits for its payment", async () => {
    const { user, realtime } = renderBar();
    await user.click(await screen.findByRole("tab", { name: "Orders" }));
    realtime.emit("session.opened", { session: waitingPickup });
    expect(screen.getAllByText("Rail is clear")).toHaveLength(4);

    realtime.emit("pickup.updated", { session: paidPickup });
    realtime.emit("order.created", { order: releasedOrder() });
    expect(await screen.findByRole("article", { name: "Kitchen ticket for pickup 47" })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Bar ticket for pickup 47" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cancel/ })).not.toBeInTheDocument();
  });

  it("discards an unpaid order after asking", async () => {
    const { user, realtime } = renderBar({ board: pickupBoards.waiting });
    await user.click(await screen.findByRole("button", { name: "Discard" }));
    expect(realtime.requests()).toEqual([]);
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Discard order" }));
    expect(realtime.requests()).toEqual([
      expect.objectContaining({ type: "order.cancel", payload: { orderId: PICKUP_ORDER_ID } }),
    ]);
  });

  it("cannot edit or discard while the order is being paid", async () => {
    const { realtime } = renderBar({ board: pickupBoards.waiting });
    await group("Waiting for payment");
    realtime.emit("bill.frozen", { sessionId: PICKUP_ID, kind: "CARD_READER", expiresAt: "2026-11-07T18:45:00.000Z" });
    expect(await screen.findByText("Being paid")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("says why an order could not be discarded", async () => {
    const { user, realtime } = renderBar({ board: pickupBoards.waiting });
    await user.click(await screen.findByRole("button", { name: "Discard" }));
    realtime.onRequest(() => Promise.reject(new ProtocolError("BILL_PAID", "Paid")));
    await user.click(await screen.findByRole("button", { name: "Discard order" }));
    expect(await screen.findByText("This order was just paid, so it can't change anymore.")).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Ada" })).toBeInTheDocument();
  });

  it("catches up after a lost connection", async () => {
    const { realtime } = renderBar({ board: pickupBoards.waiting });
    await group("Waiting for payment");
    act(() => realtime.client().disconnect());
    // Paid and cooked while this screen was offline.
    mockStaffBoardResponse(200, pickupBoards.ready);
    realtime.open();
    expect(within(await group("Ready")).getByRole("article", { name: "Pickup 47" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Waiting for payment" })).not.toBeInTheDocument();
  });

  it("says so when the list could not be loaded", async () => {
    const { realtime } = renderBar({ board: pickupBoards.ready });
    await group("Ready");
    mockStaffBoardResponse(500);
    act(() => realtime.client().disconnect());
    realtime.open();
    expect(await screen.findByRole("alert")).toHaveTextContent(/Could not load the board/);
  });
});
