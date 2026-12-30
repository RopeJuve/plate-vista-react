import { useCallback, useMemo, useSyncExternalStore } from "react";
import { parseAttempt, storedAttempt, subscribeAttempts } from "../refundAttempts";

/** The refund of this bill that was sent from this browser and got no answer yet, also from another tab. */
export const useRefundAttempt = (sessionId: string) => {
  const stored = useSyncExternalStore(
    subscribeAttempts,
    useCallback(() => storedAttempt(sessionId), [sessionId])
  );
  return useMemo(() => parseAttempt(stored), [stored]);
};
