import { useCallback, useEffect, useRef, useState } from "react";
import { fetchBill } from "../../../shared/api/bill";
import type { Refund } from "../../../shared/api/payments";
import type { SessionBill } from "../../../shared/realtime/protocol";
import { withRefund } from "../refunds";

/** The bill of a Pickup whose refunds are looked at. A reload that fails keeps the bill that was read before. */
export const useRefundBill = (sessionId: string) => {
  const [bill, setBill] = useState<SessionBill | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const read = ++latest.current;
    setLoadFailed(false);
    try {
      const next = await fetchBill(sessionId);
      if (read === latest.current) {
        setBill(next);
      }
    } catch {
      if (read === latest.current) {
        setLoadFailed(true);
      }
    }
  }, [sessionId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const showRefund = (refund: Refund) => setBill((current) => current && withRefund(current, refund));

  return { bill, loadFailed, reload, showRefund };
};
