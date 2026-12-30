import { useEffect, useRef } from "react";
import type { Refund } from "../../../shared/api/payments";
import { useRealtime } from "../../../shared/realtime/RealtimeProvider";

/**
 * Follows one bill's Refunds: `onRefunded` hears each as it changes, and `onOutdated` whenever the bill should
 * be read again, also after the connection was away and may have missed something.
 */
export const useRefundEvents = (
  sessionId: string,
  { onRefunded, onOutdated }: { onRefunded: (refund: Refund) => void; onOutdated: () => void }
) => {
  const { status, subscribe } = useRealtime();
  const handlers = useRef({ onRefunded, onOutdated });
  handlers.current = { onRefunded, onOutdated };

  useEffect(() => {
    const offs = [
      subscribe("refund.updated", ({ refund }) => {
        if (refund.sessionId === sessionId) {
          handlers.current.onRefunded(refund);
        }
      }),
      subscribe("bill.refunded", (data) => {
        if (data.sessionId === sessionId) {
          handlers.current.onOutdated();
        }
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [sessionId, subscribe]);

  const wasOpen = useRef(false);
  useEffect(() => {
    if (status !== "open") {
      return;
    }
    if (wasOpen.current) {
      handlers.current.onOutdated();
    }
    wasOpen.current = true;
  }, [status]);
};
