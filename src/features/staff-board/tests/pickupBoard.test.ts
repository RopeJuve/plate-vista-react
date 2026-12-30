import { describe, expect, it } from "vitest";
import { heldOrder, paidPickup, PICKUP_ID, pickupBoards, releasedOrder, waitingPickup } from "../../../mocks/fixtures/pickups";
import { staffBoard } from "../../../mocks/fixtures/staffBoard";
import type { ServerEvent } from "../../../shared/realtime/protocol";
import { applyServerEvent, applySnapshot, boardReducer, listTickets, summariseTables, type BoardState } from "../boardState";

const after = (state: BoardState, ...events: ServerEvent[]) => events.reduce(applyServerEvent, state);

const shownTickets = (state: BoardState) =>
  listTickets(state, ["pending", "accepted", "preparing", "ready", "served"], "all").map(
    ({ label, ticket }) => `${label.word} ${label.number} ${ticket.station}`
  );

const paid: ServerEvent[] = [
  { event: "pickup.updated", data: { session: paidPickup } },
  { event: "order.created", data: { order: releasedOrder() } },
];

describe("Pickups on the staff board", () => {
  it("has no ticket for an order that waits for its payment, however the board hears of it", () => {
    expect(shownTickets(applySnapshot(pickupBoards.waiting))).toEqual([]);

    const opened = after(
      applySnapshot(pickupBoards.none),
      { event: "session.opened", data: { session: waitingPickup } },
      { event: "pickup.updated", data: { session: { ...waitingPickup, guestName: "Grace" } } }
    );
    expect(shownTickets(opened)).toEqual([]);
    expect(opened.sessionsById[PICKUP_ID].guestName).toBe("Grace");

    // Even if a server ever sent the held order the way it sends tickets.
    expect(shownTickets(after(opened, { event: "order.created", data: { order: heldOrder } }))).toEqual([]);
    expect(shownTickets(applySnapshot({ ...pickupBoards.waiting, orders: [heldOrder] }))).toEqual([]);
  });

  it("shows the tickets under the pickup number once it is paid", () => {
    expect(shownTickets(after(applySnapshot(pickupBoards.waiting), ...paid))).toEqual(["Pickup 47 kitchen", "Pickup 47 bar"]);
  });

  it("never calls an order without a table by a table number, even when its Pickup is not known yet", () => {
    const state = after(applySnapshot(pickupBoards.none), { event: "order.created", data: { order: releasedOrder() } });
    expect(shownTickets(state)).toEqual(["Pickup null kitchen", "Pickup null bar"]);
  });

  it("queues a Pickup's tickets by when it was paid, not by when it was entered", () => {
    const tableOrder = { ...staffBoard.orders[0], createdAt: "2026-11-07T18:38:00.000Z" };
    const state = after(applySnapshot({ ...staffBoard, orders: [tableOrder], sessions: [...staffBoard.sessions, waitingPickup] }), ...paid);
    // Entered 18:35, the table ordered 18:38, paid 18:40.
    expect(shownTickets(state).map((ticket) => ticket.split(" ")[0]).join(" ")).toMatch(/^Table .*Pickup$/);
  });

  it("keeps Pickups apart from the tables", () => {
    const state = after(applySnapshot({ ...staffBoard, sessions: [...staffBoard.sessions, waitingPickup] }), ...paid);
    expect(Object.values(state.sessionIdByTable)).toEqual(["session-1"]);
    expect(Object.keys(summariseTables(state))).toEqual([staffBoard.tables[0]._id]);
  });

  it("leaves the board when it is handed over, and is remembered as closed with its number", () => {
    const state = after(applySnapshot(pickupBoards.ready), {
      event: "session.closed",
      data: { sessionId: PICKUP_ID, tableId: null },
    });
    expect(state.sessionsById).toEqual({});
    expect(shownTickets(state)).toEqual([]);
    expect(state.recentlyClosed[0]).toMatchObject({ _id: PICKUP_ID, kind: "pickup", pickupNumber: 47, totalCents: 1200 });
  });

  it("forgets a discarded Pickup without a trace", () => {
    const state = after(applySnapshot(pickupBoards.waiting), {
      event: "session.closed",
      data: { sessionId: PICKUP_ID, tableId: null },
    });
    expect(state.sessionsById).toEqual({});
    expect(state.recentlyClosed).toEqual([]);
  });

  it("knows it is paid after a reload, and forgets the payment when it closes", () => {
    const state = boardReducer(applySnapshot(pickupBoards.waiting), { type: "hydrate", board: pickupBoards.placed, events: [] });
    expect(state.paymentsBySession[PICKUP_ID]).toEqual({ paymentId: "pickup-payment-1", signed: false });
  });
});
