import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../../contexts/AuthContext";
import type { Refund } from "../../../shared/api/payments";
import type { SessionBill } from "../../../shared/realtime/protocol";
import { attemptEnd, forgetAttempt, keepAttempt, readAttempt, refundsSince, type RefundAttempt } from "../refundAttempts";
import { choiceProblem, chosenLines, quantitiesOf, refundChoices, type Quantities } from "../refundChoice";
import { startRefundProblem, UNKNOWN_START, type RefundProblem } from "../refundProblem";
import { startRefund } from "../refundsApi";
import { useRefundAttempt } from "./useRefundAttempt";

/** What staff are putting together, before it is sent. */
type RefundDraft = { quantities: Quantities; reason: string };

const EMPTY_DRAFT: RefundDraft = { quantities: {}, reason: "" };

/**
 * Refunding items of one bill. What is sent is kept as the bill's attempt until the server answers for it, also
 * across pages and reloads; while there is one, nothing else of the bill can be refunded from this browser.
 */
export const useStartRefund = ({
  bill,
  onRefunded,
  onOutdated,
}: {
  bill: SessionBill;
  /** Hears the Refund the server made; it may be pending or failed. */
  onRefunded: (refund: Refund) => void;
  /** The bill on screen may not be what the server has any more. */
  onOutdated: () => void;
}) => {
  const { sessionId } = bill;
  const { user } = useAuth();
  const attempt = useRefundAttempt(sessionId);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<RefundProblem | null>(null);
  /** How the last unanswered attempt ended without being sent again. */
  const [ended, setEnded] = useState<ReturnType<typeof attemptEnd>>(null);
  const inFlight = useRef(false);

  const choices = refundChoices(bill);
  const unanswered = attempt !== null && !sending;
  const end = unanswered ? attemptEnd(bill, attempt) : null;

  useEffect(() => {
    if (end && attempt) {
      forgetAttempt(sessionId, attempt);
      setEnded(end);
      setProblem(null);
      setDraft(EMPTY_DRAFT);
      setOpen(false);
    }
  }, [attempt, end, sessionId]);

  const begin = () => {
    setEnded(null);
    setOpen(true);
  };

  const close = () => {
    if (inFlight.current) {
      return;
    }
    setOpen(false);
    setProblem(null);
    setDraft(EMPTY_DRAFT);
  };

  /** The attempt to send: the unanswered one as it was, else a new one of what is chosen. */
  const nextAttempt = (): RefundAttempt | null => {
    const stored = readAttempt(sessionId);
    // Another tab sent or settled one a moment ago; this screen is about to show it.
    if (stored?.clientRefundId !== attempt?.clientRefundId) {
      return null;
    }
    const sender = user?._id ?? user?.id ?? null;
    if (stored) {
      return { ...stored, sentBy: [...stored.sentBy, sender] };
    }
    const reason = draft.reason.trim();
    return reason && !choiceProblem(choices, draft.quantities)
      ? {
          clientRefundId: crypto.randomUUID(),
          lines: chosenLines(choices, draft.quantities),
          reason,
          sentBy: [sender],
          knownRefundIds: (bill.refunds ?? []).map(({ id }) => id),
        }
      : null;
  };

  const send = async () => {
    const sent = inFlight.current ? null : nextAttempt();
    if (!sent) {
      return;
    }
    inFlight.current = true;
    setSending(true);
    setProblem(null);
    // Before the request, whose answer may never arrive, nor this page be there to hear it.
    keepAttempt(sessionId, sent);
    try {
      const { clientRefundId, reason, lines } = sent;
      const refund = await startRefund(sessionId, {
        reason,
        clientRefundId,
        lines: lines.map(({ productId, quantity }) => ({ productId, quantity })),
      });
      forgetAttempt(sessionId, sent);
      setDraft(EMPTY_DRAFT);
      setOpen(false);
      onRefunded(refund);
    } catch (error) {
      const next = startRefundProblem(error, { lines: sent.lines, repeated: sent.sentBy.length > 1 });
      setProblem(next);
      if (next.kind === "UNKNOWN") {
        // Another tab may have let go of it when the bill showed it; this one then finds out the same way.
        keepAttempt(sessionId, sent);
      } else {
        forgetAttempt(sessionId, sent);
        setDraft({ quantities: quantitiesOf(sent.lines), reason: sent.reason });
      }
      if (next.kind !== "REFUSED") {
        onOutdated();
      }
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  return {
    choices,
    draft,
    attempt,
    open,
    sending,
    unanswered,
    /** Somebody made another refund after the unanswered one was sent. */
    othersSince: unanswered && refundsSince(bill, attempt).length > 0,
    ended,
    problem: problem ?? (unanswered ? ({ kind: "UNKNOWN", message: UNKNOWN_START } as const) : null),
    begin,
    close,
    choose: (quantities: Quantities) => setDraft((current) => ({ ...current, quantities })),
    setReason: (reason: string) => setDraft((current) => ({ ...current, reason })),
    send,
  };
};

export type StartRefund = ReturnType<typeof useStartRefund>;
