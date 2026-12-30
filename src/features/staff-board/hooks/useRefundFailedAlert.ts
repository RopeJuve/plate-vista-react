import { useEffect, useRef } from "react";
import { useAuth } from "../../../contexts/AuthContext";
import { isOwnerOrAdmin } from "../../../shared/auth/roles";
import { useRealtime } from "../../../shared/realtime/RealtimeProvider";
import { notify } from "../../../utils/notify";

const REFUND_FAILED_MESSAGE = "A refund did not reach the guest — see Till & payments";

/** Tells an owner or admin when a refund failed, also long after it was done; they retry it under Till & payments. */
export const useRefundFailedAlert = () => {
  const { subscribe } = useRealtime();
  const { user } = useAuth();
  const canRetry = isOwnerOrAdmin(user);
  const told = useRef(new Set<string>());

  useEffect(() => {
    if (!canRetry) {
      return;
    }
    return subscribe("refund.updated", ({ refund }) => {
      // A failed Refund changes again when its signature does; that is no news about the money.
      const failure = `${refund.id}:${refund.failure?.failedAt}`;
      if (refund.status !== "failed" || told.current.has(failure)) {
        return;
      }
      told.current.add(failure);
      notify(REFUND_FAILED_MESSAGE, "error", { href: "/admin/kasse" });
    });
  }, [canRetry, subscribe]);
};
