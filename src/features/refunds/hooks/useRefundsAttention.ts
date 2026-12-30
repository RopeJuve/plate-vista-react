import { useCallback, useEffect, useRef, useState } from "react";
import type { Refund, RefundNeedingAttention } from "../../../shared/api/payments";
import { formatCents } from "../../../shared/money/formatCents";
import { billLabelText } from "../../../shared/realtime/billLabel";
import { useRealtime } from "../../../shared/realtime/RealtimeProvider";
import { notify } from "../../../utils/notify";
import { fetchRefundsNeedingAttention } from "../refundsApi";

/** Refunds that are not done, of every Pickup. Read again whenever one changes or the connection comes back. */
export const useRefundsAttention = () => {
  const { status, subscribe } = useRealtime();
  const [rows, setRows] = useState<RefundNeedingAttention[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const read = ++latest.current;
    try {
      const items = await fetchRefundsNeedingAttention();
      if (read === latest.current) {
        setRows(items);
        setLoadFailed(false);
      }
    } catch {
      if (read === latest.current) {
        setLoadFailed(true);
      }
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, status]);

  useEffect(() => subscribe("refund.updated", () => void reload()), [reload, subscribe]);

  /** What a retry made of one: a row that is done leaves the list, which then says so. */
  const showRefund = (row: RefundNeedingAttention, refund: Refund) => {
    if (refund.status === "done") {
      setRows((current) => current.filter(({ id }) => id !== refund.id));
      notify(`${formatCents(refund.amountCents)} refunded: ${billLabelText(row)}`, "success");
    } else {
      setRows((current) => current.map((entry) => (entry.id === refund.id ? { ...entry, ...refund } : entry)));
    }
    void reload();
  };

  return { rows, loadFailed, reload, showRefund };
};
