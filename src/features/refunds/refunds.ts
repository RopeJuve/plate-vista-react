import type { PaymentMethod, Refund, RefundLine } from "../../shared/api/payments";
import { isPickup } from "../../shared/realtime/billLabel";
import type { ClosedSession, SessionBill } from "../../shared/realtime/protocol";
import { sumCents } from "../../shared/money/formatCents";

/** It changed the order and has its receipt; also when the bank sent the money back afterwards. */
export const tookEffect = ({ refundedAt }: Pick<Refund, "refundedAt">) => refundedAt !== null;

/** One that failed before it took effect gave its items up again; every other keeps them, also while pending. */
const holdsItems = (refund: Refund) => refund.status !== "failed" || tookEffect(refund);

const byProduct = (refunds: Refund[]) => {
  const quantities = new Map<string, number>();
  refunds
    .flatMap(({ lines }) => lines)
    .forEach(({ productId, quantity }) => quantities.set(productId, (quantities.get(productId) ?? 0) + quantity));
  return quantities;
};

/** How many of each item Refunds have: `refunded` ones are off the order, `pending` ones are only reserved. */
export const takenQuantities = (refunds: Refund[]) => {
  const holding = refunds.filter(holdsItems);
  return {
    refunded: byProduct(holding.filter(tookEffect)),
    pending: byProduct(holding.filter((refund) => !tookEffect(refund))),
  };
};

const linesLeft = (bill: SessionBill, refunds: Refund[]): RefundLine[] => {
  const taken = byProduct(refunds.filter(holdsItems));
  return bill.orders
    .flatMap(({ items }) => items)
    .map(({ productId, title, quantity, unitPriceCents, vatRate }) => {
      const refunded = Math.min(quantity, taken.get(productId) ?? 0);
      taken.set(productId, (taken.get(productId) ?? 0) - refunded);
      const left = quantity - refunded;
      return { productId, title, quantity: left, unitPriceCents, lineTotalCents: left * unitPriceCents, vatRate };
    })
    .filter(({ quantity }) => quantity > 0);
};

/** What of a bill no Refund has yet. A Pickup refunded in full before it was handed over has no orders left at all. */
export const refundableLines = (bill: SessionBill): RefundLine[] => linesLeft(bill, bill.refunds ?? []);

export const linesTotal = (lines: Pick<RefundLine, "lineTotalCents">[]) =>
  sumCents(lines.map(({ lineTotalCents }) => lineTotalCents));

/** Only a paid Pickup can be refunded, and only by an API that knows Refunds. */
export const canRefundBill = (bill: SessionBill) =>
  isPickup(bill.session) && Boolean(bill.payment && bill.refunds) && linesTotal(refundableLines(bill)) > 0;

/** A failed Refund can be sent again, unless a newer one has its items by now. */
export const canRetryRefund = (bill: SessionBill, refund: Refund) => {
  if (refund.status !== "failed" || tookEffect(refund)) {
    return refund.status !== "done";
  }
  const left = linesLeft(bill, bill.refunds ?? []);
  return refund.lines.every(
    ({ productId, quantity }) =>
      left.filter((line) => line.productId === productId).reduce((sum, line) => sum + line.quantity, 0) >= quantity
  );
};

/** The bill with a Refund as the server last told it. An older answer that arrives late does not undo one that took effect. */
export const withRefund = (bill: SessionBill, refund: Refund): SessionBill => {
  const refunds = bill.refunds ?? [];
  const known = refunds.find(({ id }) => id === refund.id);
  if (refund.sessionId !== bill.sessionId || (known && tookEffect(known) && !tookEffect(refund))) {
    return bill;
  }
  return {
    ...bill,
    refunds: known ? refunds.map((entry) => (entry.id === refund.id ? refund : entry)) : [...refunds, refund],
  };
};

/** Staff give cash and Card Terminal payments back themselves; Stripe sends the others back to the card. */
export const isGivenBackByHand = (method: PaymentMethod) => method === "CASH" || method === "CARD_TERMINAL";

export type RefundExtent = "full" | "part";

/** How much of what was paid came off again; `null` when nothing did. */
export const refundExtent = (paidCents: number, refundedCents = 0): RefundExtent | null =>
  refundedCents <= 0 ? null : refundedCents >= paidCents ? "full" : "part";

/** What was given back of a bill, as its receipts say. */
export const refundedTotal = (bill: SessionBill) =>
  sumCents((bill.refunds ?? []).filter(tookEffect).map(({ amountCents }) => amountCents));

export const billRefundExtent = (bill: SessionBill): RefundExtent | null =>
  bill.payment ? refundExtent(bill.payment.amountCents, refundedTotal(bill)) : null;

/** The same for a closed bill in a list, whose total leaves out what was refunded. */
export const closedRefundExtent = ({ totalCents, refundedCents = 0 }: ClosedSession): RefundExtent | null =>
  refundExtent(totalCents + refundedCents, refundedCents);

/** The guest-facing receipt of one Refund. */
export const refundReceiptPath = (receiptToken: string) => `/refund-receipts/${encodeURIComponent(receiptToken)}`;
