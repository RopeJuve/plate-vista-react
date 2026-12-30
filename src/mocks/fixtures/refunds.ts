import type { Refund, RefundErrorBody, RefundReceipt } from "../../shared/api/payments";
import type { SessionBill } from "../../shared/realtime/protocol";
import { completeLegalDetails } from "./legal";
import { paidPickupBill } from "./pickups";
import { pendingReceipt, signedReceipt } from "./receipts";

export const REFUND_RECEIPT_TOKEN = "refund-receipt-token-1";
export const PENDING_REFUND_RECEIPT_TOKEN = "refund-receipt-token-pending";

/** The paid Pickup's bill as it was settled another way than in cash. */
export const pickupBillPaidBy = (method: Refund["method"]): SessionBill => ({
  ...paidPickupBill,
  payment: paidPickupBill.payment && { ...paidPickupBill.payment, method },
});

/** Where a Refund can stand, as Stripe left it. `done` is also what giving cash back always is. */
export const refundOutcomes = {
  done: { status: "done", pendingReason: null, failure: null },
  processing: { status: "pending", pendingReason: "PROCESSING", failure: null },
  unconfirmed: { status: "pending", pendingReason: "UNCONFIRMED", failure: null },
  noBalanceYet: { status: "pending", pendingReason: "INSUFFICIENT_BALANCE", failure: null },
  declined: {
    status: "failed",
    pendingReason: null,
    failure: {
      reason: "DECLINED",
      message: "The guest's bank declined the refund.",
      failedAt: "2026-11-07T19:00:05.000Z",
    },
  },
  cardGone: {
    status: "failed",
    pendingReason: null,
    failure: {
      reason: "CARD_EXPIRED_OR_CANCELLED",
      message: "The guest's card has expired or was cancelled.",
      failedAt: "2026-11-09T08:00:00.000Z",
    },
  },
} satisfies Record<string, Pick<Refund, "status" | "pendingReason" | "failure">>;

export type RefundOutcome = keyof typeof refundOutcomes;

/** Every refusal of `POST /sessions/:id/refunds` in the contract, by name. */
export const refundErrors = {
  nothingLeft: {
    status: 409,
    body: { code: "NOTHING_TO_REFUND", message: "Everything on this bill is refunded already, or being refunded" },
  },
  tableBill: {
    status: 409,
    body: { code: "REFUND_UNAVAILABLE", message: "Only a pickup can be refunded", details: { reason: "TABLE_BILL" } },
  },
  noPayoutAccount: {
    status: 409,
    body: {
      code: "REFUND_UNAVAILABLE",
      message: "There is no Payout Account to refund this payment from",
      details: { reason: "PAYMENT_METHOD" },
    },
  },
  unpaid: { status: 409, body: { code: "BILL_UNPAID", message: "The bill is not paid yet" } },
  stripeNotConfigured: { status: 503, body: { code: "STRIPE_NOT_CONFIGURED", message: "Stripe is not configured" } },
} satisfies Record<string, { status: number; body: RefundErrorBody }>;

/** The whole of Pickup 47 (2 Margherita slices and a Spezi) given back in cash. */
export const refundReceipt: RefundReceipt = {
  restaurant: { ...signedReceipt.restaurant, legalName: completeLegalDetails.legalName },
  receiptNumber: 1043,
  originalReceiptNumber: 1042,
  pickupNumber: 47,
  lines: [
    { title: "Margherita slice", quantity: 2, unitPriceCents: 450, lineTotalCents: 900, vatRate: "REDUCED_1" },
    { title: "Spezi", quantity: 1, unitPriceCents: 300, lineTotalCents: 300, vatRate: "NORMAL" },
  ],
  totalsByVat: [
    { vatRate: "REDUCED_1", netCents: 841, vatCents: 59, grossCents: 900 },
    { vatRate: "NORMAL", netCents: 252, vatCents: 48, grossCents: 300 },
  ],
  totalCents: 1200,
  method: "CASH",
  paidAt: "2026-11-07T18:40:00.000Z",
  refundedAt: "2026-11-07T19:00:00.000Z",
  signature: { ...signedReceipt.signature, txNumber: 1043 },
};

/** Refund receipts the default handler serves, by token. Any other token answers 404. */
export const refundReceiptsByToken: Record<string, RefundReceipt> = {
  [REFUND_RECEIPT_TOKEN]: refundReceipt,
  [PENDING_REFUND_RECEIPT_TOKEN]: {
    ...refundReceipt,
    receiptNumber: null,
    originalReceiptNumber: null,
    signature: pendingReceipt.signature,
  },
};
