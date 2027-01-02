import { useCallback, useEffect, useRef, useState } from "react";
import type { BillUnfrozenReason } from "../../../shared/realtime/protocol";
import { useRealtime } from "../../../shared/realtime/RealtimeProvider";
import type { PaymentEnd } from "../../checkout/checkoutState";
import { readTableCheckout, type TableVisit } from "../readTableCheckout";

const ENDED_BY: Record<BillUnfrozenReason, PaymentEnd> = {
  CANCELLED: "stopped",
  EXPIRED: "expired",
  FAILED: "failed",
  STAFF_PAYMENT: "staff",
};

/**
 * Reads a table's Checkout, and says when to read it again: `news` goes up with every event that may have
 * changed it, and when the connection is back, as events sent meanwhile are not repeated. An event can be
 * late, come twice or be about an earlier payment, so none is believed; only why a payment ended is taken
 * from it, once the server says that it did.
 */
export const useLiveTableCheckout = (visit: TableVisit) => {
  const { sessionId } = visit;
  const { status, sessionEnded, subscribe } = useRealtime();
  const [news, setNews] = useState(0);
  const lastEnd = useRef<{ by: PaymentEnd } | null>(null);
  const wasOpen = useRef(status === "open");

  const tell = useCallback(() => setNews((current) => current + 1), []);

  useEffect(() => {
    const hear = (end?: BillUnfrozenReason | null) => (data: { sessionId: string }) => {
      if (data.sessionId === sessionId) {
        if (end !== undefined) {
          lastEnd.current = end && { by: ENDED_BY[end] };
        }
        tell();
      }
    };
    const stops = [
      subscribe("bill.frozen", hear(null)),
      subscribe("bill.unfrozen", (data) => hear(data.reason ?? null)(data)),
      subscribe("bill.paid", hear()),
      subscribe("session.closed", hear()),
    ];
    return () => stops.forEach((stop) => stop());
  }, [sessionId, subscribe, tell]);

  useEffect(() => {
    const isOpen = status === "open";
    if (isOpen && !wasOpen.current) {
      tell();
    }
    wasOpen.current = isOpen;
  }, [status, tell]);

  // The server closes the connection of a closed table for good.
  useEffect(() => {
    if (sessionEnded) {
      tell();
    }
  }, [sessionEnded, tell]);

  const read = useCallback(
    async (signal: AbortSignal) => {
      const heardBefore = lastEnd.current;
      const answer = await readTableCheckout(visit, signal);
      if (answer.running.state === "open" && lastEnd.current === heardBefore) {
        // It was the end of an earlier payment.
        lastEnd.current = null;
      }
      return { ...answer, endedBy: lastEnd.current?.by };
    },
    [visit]
  );

  return { read, news };
};
