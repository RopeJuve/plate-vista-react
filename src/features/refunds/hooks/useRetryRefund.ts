import { useRef, useState } from "react";
import type { Refund } from "../../../shared/api/payments";
import { retryRefundProblem, type RefundProblem } from "../refundProblem";
import { retryRefund } from "../refundsApi";

/** Sending a failed Refund again, or asking what became of a pending one. One request at a time. */
export const useRetryRefund = (
  refund: Pick<Refund, "id" | "sessionId">,
  { onRefunded, onOutdated }: { onRefunded: (refund: Refund) => void; onOutdated: () => void }
) => {
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<RefundProblem | null>(null);
  const inFlight = useRef(false);

  const retry = async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setSending(true);
    setProblem(null);
    try {
      onRefunded(await retryRefund(refund));
    } catch (error) {
      const next = retryRefundProblem(error);
      setProblem(next);
      if (next.kind !== "REFUSED") {
        onOutdated();
      }
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  return { retry, sending, problem };
};
