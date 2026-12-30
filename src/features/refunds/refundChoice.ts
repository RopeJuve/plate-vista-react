import type { RefundLine } from "../../shared/api/payments";
import type { SessionBill } from "../../shared/realtime/protocol";
import { linesTotal, takenQuantities } from "./refunds";

/** How many of each item staff want to refund, by product id. */
export type Quantities = Record<string, number>;

/** What staff are putting together, before it is sent. */
export type RefundDraft = { quantities: Quantities; reason: string };

/** One item of a bill as the refund dialog offers it. */
export type RefundChoice = Omit<RefundLine, "quantity" | "lineTotalCents"> & {
  quantity: number;
  refunded: number;
  /** In a Refund that has not gone through yet; nobody else can have them meanwhile. */
  pending: number;
  left: number;
};

export const refundChoices = (bill: SessionBill): RefundChoice[] => {
  const { refunded, pending } = takenQuantities(bill.refunds ?? []);
  return bill.orders
    .flatMap(({ items }) => items)
    .map(({ productId, title, unitPriceCents, vatRate, quantity }) => {
      const gone = { refunded: refunded.get(productId) ?? 0, pending: pending.get(productId) ?? 0 };
      return {
        productId,
        title,
        unitPriceCents,
        vatRate,
        quantity,
        ...gone,
        left: Math.max(0, quantity - gone.refunded - gone.pending),
      };
    });
};

/** What was chosen, also when less of it is left by now: a choice is never cut down silently. */
export const chosenLines = (choices: RefundChoice[], quantities: Quantities): RefundLine[] =>
  choices
    .map(({ productId, title, unitPriceCents, vatRate }) => {
      const quantity = quantities[productId] ?? 0;
      return { productId, title, quantity, unitPriceCents, lineTotalCents: quantity * unitPriceCents, vatRate };
    })
    .filter(({ quantity }) => quantity > 0);

export const everythingLeft = (choices: RefundChoice[]): Quantities =>
  Object.fromEntries(choices.map(({ productId, left }) => [productId, left]));

export const quantitiesOf = (lines: Pick<RefundLine, "productId" | "quantity">[]): Quantities =>
  Object.fromEntries(lines.map(({ productId, quantity }) => [productId, quantity]));

/** Why the choice can't be refunded as it is; `null` when it can. */
export const choiceProblem = (choices: RefundChoice[], quantities: Quantities): "NOTHING" | "TOO_MANY" | "ONLY_FREE" | null => {
  const lines = chosenLines(choices, quantities);
  if (lines.length === 0) {
    return "NOTHING";
  }
  if (choices.some(({ productId, left }) => (quantities[productId] ?? 0) > left)) {
    return "TOO_MANY";
  }
  return linesTotal(lines) === 0 ? "ONLY_FREE" : null;
};
