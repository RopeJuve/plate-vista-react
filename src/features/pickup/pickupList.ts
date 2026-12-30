import type { BoardSession, Order } from "../../shared/realtime/protocol";
import { isPickup } from "../../shared/realtime/billLabel";
import { refundExtent, type RefundExtent } from "../refunds/refunds";
import type { BoardState } from "../staff-board/boardState";

export type ListedPickup = {
  sessionId: string;
  /** `null` while it waits for its payment. */
  number: number | null;
  guestName: string | null;
  order: Order;
  /** When it was paid and went to the stations; while it waits, when it was entered. */
  since: string;
  /** Whether some of it was given back already. */
  refunded: RefundExtent | null;
};

export type PickupGroups = {
  /** Cooked and waiting at the counter for its guest. */
  ready: ListedPickup[];
  /** Entered and not paid: no station knows about it. */
  waiting: ListedPickup[];
  /** Paid, and at least one station is still busy with it. */
  inProgress: ListedPickup[];
};

const orderOf = (state: BoardState, session: BoardSession): Order | undefined =>
  session.heldOrder ?? state.ordersById[state.orderIdsBySession[session._id]?.[0]];

/** The Pickups still to deal with, in the order staff should: oldest first within each group. */
export const listPickups = (state: BoardState): PickupGroups => {
  const groups: PickupGroups = { ready: [], waiting: [], inProgress: [] };
  Object.values(state.sessionsById)
    .filter((session) => isPickup(session) && session.status !== "closed")
    .forEach((session) => {
      const order = orderOf(state, session);
      // Handed over: it leaves the board with the `session.closed` that follows.
      if (!order || order.status === "served" || order.status === "cancelled") {
        return;
      }
      const group = session.heldOrder ? groups.waiting : order.status === "ready" ? groups.ready : groups.inProgress;
      group.push({
        sessionId: session._id,
        number: session.pickupNumber ?? null,
        guestName: session.guestName ?? null,
        order,
        since: session.payment?.paidAt ?? order.createdAt,
        refunded: refundExtent(session.payment?.amountCents ?? 0, session.refundedCents),
      });
    });
  Object.values(groups).forEach((group) => group.sort((a, b) => a.since.localeCompare(b.since)));
  return groups;
};
