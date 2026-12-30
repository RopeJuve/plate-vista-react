import type { LatePaymentRefund, PickupCancellation } from "./types";

/** Where a Pickup stands after its guest went back from the payment page. */
export type CancelAnswer =
  /** It ended unpaid: nothing was ordered and nothing was charged. */
  | { status: "nothingOrdered" }
  /** It ended unpaid, and money that came too late was given back. */
  | { status: "refunded"; refund: LatePaymentRefund }
  /** The payment went through first: the order is placed. */
  | { status: "paid" }
  /** The guest did pay, and their bank has yet to confirm it. Another order now could charge them twice. */
  | { status: "processing" }
  | { status: "notFound" }
  /** Nothing is known and nothing changed: the payment page may still be open. Ask again. */
  | { status: "failed" };

/** The answers for an earlier Pickup of this device that keep a new one from starting. */
export type EarlierAttempt = Extract<CancelAnswer, { status: "refunded" | "processing" | "failed" }>;

export const cancelAnswer = ({ paid, latePaymentRefund }: PickupCancellation): CancelAnswer => {
  if (paid) {
    return { status: "paid" };
  }
  return latePaymentRefund ? { status: "refunded", refund: latePaymentRefund } : { status: "nothingOrdered" };
};

/** What a refused cancel, or one without an answer, says about the Pickup. */
export const refusedCancelAnswer = (error: unknown): CancelAnswer => {
  const answer = (error as { response?: { status?: number; data?: { code?: string } } } | null)?.response;
  if (answer?.data?.code === "BILL_PAYING_ONLINE") {
    return { status: "processing" };
  }
  return { status: answer?.status === 404 ? "notFound" : "failed" };
};
