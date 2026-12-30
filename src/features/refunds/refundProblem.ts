import type { RefundErrorBody } from "../../shared/api/payments";
import { apiMessage } from "../../utils/notify";

/**
 * Why a refund got no Refund back. `UNKNOWN`: nobody answered for it, so it may have gone through and only
 * the same request may be sent again. `NOTHING_LEFT`: the bill on screen is out of date. Everything else saved nothing.
 */
export type RefundProblem = { kind: "UNKNOWN" | "NOTHING_LEFT" | "REFUSED"; message: string };

const UNKNOWN_START =
  "No answer from the server, so we don't know whether the refund went through. Send it again: it is never refunded twice.";
const UNKNOWN_RETRY = "No answer from the server, so we don't know whether it went through. Try again: it is never refunded twice.";
const NOT_CONFIGURED = "Card refunds are not available right now. Nothing was refunded.";

const answerOf = (error: unknown) =>
  (error as { response?: { status?: number; data?: Partial<RefundErrorBody> } } | null)?.response;

const isUnanswered = (status: number | undefined, code: string | undefined) =>
  !status || (status >= 500 && code !== "STRIPE_NOT_CONFIGURED");

const refusal = (error: unknown): string => {
  const data = answerOf(error)?.data;
  if (data?.code === "STRIPE_NOT_CONFIGURED") {
    return NOT_CONFIGURED;
  }
  if (data?.code === "REFUND_UNAVAILABLE") {
    return data.details?.reason === "PAYMENT_METHOD"
      ? "This payment can't be refunded: the restaurant has no Payout Account."
      : "Only a Pickup can be refunded.";
  }
  if (data?.code === "BILL_UNPAID") {
    return "This bill is not paid, so there is nothing to refund.";
  }
  return apiMessage(error, "This could not be refunded. Nothing was given back.");
};

/** Why `POST /sessions/:id/refunds` made no Refund. */
export const startRefundProblem = (error: unknown): RefundProblem => {
  const answer = answerOf(error);
  if (isUnanswered(answer?.status, answer?.data?.code)) {
    return { kind: "UNKNOWN", message: UNKNOWN_START };
  }
  if (answer?.data?.code === "NOTHING_TO_REFUND") {
    return {
      kind: "NOTHING_LEFT",
      message:
        "Nothing is left to refund: it was refunded already, or a refund is on its way. Your refund was not recorded.",
    };
  }
  return { kind: "REFUSED", message: refusal(error) };
};

/** Why `POST /sessions/:id/refunds/:refundId/retry` told nothing new. */
export const retryRefundProblem = (error: unknown): RefundProblem => {
  const answer = answerOf(error);
  if (isUnanswered(answer?.status, answer?.data?.code)) {
    return { kind: "UNKNOWN", message: UNKNOWN_RETRY };
  }
  if (answer?.data?.code === "NOTHING_TO_REFUND") {
    return { kind: "NOTHING_LEFT", message: "A newer refund has these items already." };
  }
  return { kind: "REFUSED", message: refusal(error) };
};
