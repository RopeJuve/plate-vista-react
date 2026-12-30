import { useRef, useState } from "react";
import type { Refund, RefundLine } from "../../../shared/api/payments";
import { startRefundProblem, type RefundProblem } from "../refundProblem";
import { startRefund } from "../refundsApi";

/** What staff are about to refund, as they saw it when they opened the dialog. */
type RefundAttempt = {
  clientRefundId: string;
  lines: RefundLine[];
  reason: string;
};

/**
 * Refunding what is left of one bill. An attempt that got no answer is kept, also when the dialog closes,
 * so that sending it again repeats that refund and never makes a second one.
 */
export const useStartRefund = ({
  sessionId,
  onRefunded,
  onOutdated,
}: {
  sessionId: string;
  /** Hears the Refund the server made; it may be pending or failed. */
  onRefunded: (refund: Refund) => void;
  /** The bill on screen may not be what the server has any more. */
  onOutdated: () => void;
}) => {
  const [attempt, setAttempt] = useState<RefundAttempt | null>(null);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [unanswered, setUnanswered] = useState(false);
  const [problem, setProblem] = useState<RefundProblem | null>(null);
  const inFlight = useRef(false);

  const begin = (lines: RefundLine[]) => {
    if (!attempt) {
      setAttempt({ clientRefundId: crypto.randomUUID(), lines, reason: "" });
    }
    setOpen(true);
  };

  const close = () => {
    if (inFlight.current) {
      return;
    }
    setOpen(false);
    if (!unanswered) {
      setAttempt(null);
      setProblem(null);
    }
  };

  const setReason = (reason: string) => setAttempt((current) => current && { ...current, reason });

  const send = async () => {
    if (!attempt || inFlight.current) {
      return;
    }
    inFlight.current = true;
    setSending(true);
    setProblem(null);
    try {
      const { clientRefundId, reason } = attempt;
      const refund = await startRefund(sessionId, { reason: reason.trim(), clientRefundId });
      setUnanswered(false);
      setAttempt(null);
      setOpen(false);
      onRefunded(refund);
    } catch (error) {
      const next = startRefundProblem(error);
      setProblem(next);
      setUnanswered(next.kind === "UNKNOWN");
      if (next.kind !== "REFUSED") {
        onOutdated();
      }
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  return { attempt, open, sending, unanswered, problem, begin, close, setReason, send };
};

export type StartRefund = ReturnType<typeof useStartRefund>;
