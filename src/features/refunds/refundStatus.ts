import { format } from "date-fns/format";
import { parseISO } from "date-fns/parseISO";
import type { Refund } from "../../shared/api/payments";
import { tookEffect } from "./refunds";

export type RefundStatusText = {
  label: string;
  tone: "done" | "waiting" | "alert";
  /** Why, in the server's words; only a failed Refund has one. */
  cause: string | null;
  /** What that means for the money and the order. */
  note: string;
};

const DONE_NOTE: Record<Refund["method"], string> = {
  CASH: "Given back in cash.",
  CARD_TERMINAL: "Given back on the card terminal.",
  CARD_READER: "Sent back to the guest's card.",
  ONLINE: "Sent back to the guest's card.",
};

const PENDING: Record<NonNullable<Refund["pendingReason"]>, { label: string; note: string }> = {
  PROCESSING: {
    label: "Refund in progress",
    note: "The money is on its way through Stripe.",
  },
  INSUFFICIENT_BALANCE: {
    label: "Refund waiting",
    note: "There is not enough money in the Stripe balance yet.",
  },
  UNCONFIRMED: {
    label: "Refund not confirmed",
    note: "Stripe has not answered, so nobody knows yet whether the money left. Don't give it back another way.",
  },
};

/** With its day, since a refund can fail days after it was made: "07.11.2026, 20:12". */
export const formatRefundTime = (iso: string) => format(parseISO(iso), "dd.MM.yyyy, HH:mm");

/** What staff read about where a Refund stands. Only `done` says the guest got the money. */
export const refundStatus = (refund: Refund): RefundStatusText => {
  if (refund.status === "done") {
    return { label: "Refunded", tone: "done", cause: null, note: DONE_NOTE[refund.method] };
  }
  if (refund.status === "pending") {
    const { label, note } = PENDING[refund.pendingReason ?? "PROCESSING"];
    // One that bounced and was sent again is pending too, but took effect long ago.
    const order = tookEffect(refund) ? "The items stay refunded." : "Nothing has changed on the order yet.";
    return { label, tone: "waiting", cause: null, note: `${note} ${order}` };
  }
  const cause = refund.failure?.message ?? null;
  return tookEffect(refund)
    ? {
        label: "Refund came back",
        tone: "alert",
        cause,
        note: "The guest is still owed this money. The items stay refunded; retry to send it again.",
      }
    : {
        label: "Refund failed",
        tone: "alert",
        cause,
        note: "No money was given back and the order has not changed.",
      };
};
