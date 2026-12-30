import { useCallback, useEffect, useRef, useState } from "react";
import { errorAnswer } from "../../../shared/api/errorAnswer";
import type { ServerEventName } from "../../../shared/realtime/protocol";
import { useRealtime } from "../../../shared/realtime/RealtimeProvider";
import { fetchPickupStatus, fetchPickupTicket } from "../onlinePickupApi";
import { confirmingTakesLong, isOver, nextReadMs } from "../pickupStatus";
import type { PickupStatus } from "../types";

/** Each says that something changed, but none says everything: the status is read again. */
const NEWS: ServerEventName[] = [
  "order.created",
  "bill.paid",
  "order.statusChanged",
  "order.updated",
  "bill.refunded",
  "session.closed",
];

type Answer = {
  /** The server's last word, kept while it can't be reached. */
  pickup: PickupStatus | null;
  problem: "NOT_FOUND" | "FAILED" | null;
  /** The page has been open longer than most payments take to be confirmed. */
  takesLong: boolean;
};

/** One Pickup as the server sees it, kept up to date until it is over. */
export const usePickupStatus = (pickupToken: string) => {
  const { status: connection, subscribe, follow } = useRealtime();
  const [answer, setAnswer] = useState<Answer>({ pickup: null, problem: null, takesLong: false });
  const [round, setRound] = useState(0);
  const [openedAt] = useState(() => Date.now());
  const last = useRef<PickupStatus | null>(null);
  const connectionRef = useRef(connection);

  /** Asks again now. An answer still on its way may be older than what just happened, so it is dropped. */
  const refresh = useCallback(() => setRound((current) => current + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const settle = (problem: Answer["problem"], pickup = last.current) => {
      if (controller.signal.aborted) {
        return;
      }
      last.current = pickup;
      const waitedMs = Date.now() - openedAt;
      setAnswer({ pickup, problem, takesLong: confirmingTakesLong(waitedMs) });
      const live = connectionRef.current === "open";
      const wait = nextReadMs({ pickup, failed: problem !== null, live, waitedMs });
      if (wait !== null && problem !== "NOT_FOUND") {
        timer = setTimeout(refresh, wait);
      }
    };

    fetchPickupStatus(pickupToken, controller.signal).then(
      (pickup) => settle(null, pickup),
      (error) => settle(errorAnswer(error)?.status === 404 ? "NOT_FOUND" : "FAILED")
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [openedAt, pickupToken, refresh, round]);

  const following = answer.pickup !== null && !isOver(answer.pickup);

  useEffect(() => {
    if (following) {
      return follow(() => fetchPickupTicket(pickupToken));
    }
  }, [follow, following, pickupToken]);

  useEffect(() => {
    const stops = NEWS.map((event) => subscribe(event, refresh));
    return () => stops.forEach((stop) => stop());
  }, [refresh, subscribe]);

  // Events sent while there was no connection are not repeated.
  useEffect(() => {
    const changed = connectionRef.current !== connection;
    connectionRef.current = connection;
    if (changed && connection !== "connecting") {
      refresh();
    }
  }, [connection, refresh]);

  // The guest unlocks their phone, or is back in the network.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
    };
  }, [refresh]);

  return { ...answer, following, connection, refresh };
};

export type PickupStatusState = ReturnType<typeof usePickupStatus>;
