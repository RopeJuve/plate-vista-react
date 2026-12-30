import { useEffect, useRef, type RefObject } from "react";
import { billLabelText } from "../../../shared/realtime/billLabel";
import { useRealtime } from "../../../shared/realtime/RealtimeProvider";
import { newlyRefundedLines } from "../../../shared/realtime/tickets";
import { notify } from "../../../utils/notify";
import type { BoardState } from "../boardState";

/**
 * Tells the stations when items they may be working on were refunded: a ticket with nothing left on it just
 * leaves the rail. Why, and how much was given back, is not theirs to see.
 */
export const useRefundedItemsAlert = (board: RefObject<BoardState>) => {
  const { subscribe } = useRealtime();
  /** The newest version of each order that was told about: the board can lag behind two events in a row. */
  const told = useRef(new Map<string, number>());

  useEffect(
    () =>
      subscribe("order.updated", ({ order }) => {
        const known = board.current?.ordersById[order._id];
        const session = board.current?.sessionsById[order.sessionId];
        if (!known || !session || order.rev <= Math.max(known.rev, told.current.get(order._id) ?? 0)) {
          return;
        }
        const lines = newlyRefundedLines(known, order);
        if (lines.length > 0) {
          told.current.set(order._id, order.rev);
          const items = lines.map(({ quantity, title }) => `${quantity}× ${title}`).join(", ");
          notify(`${billLabelText(session)}: leave out ${items} (refunded)`, "info");
        }
      }),
    [board, subscribe]
  );
};
