import { centsToEuros, eurosToCents } from "../../shared/money/formatCents";
import type { ImportDraftItem } from "./importDraft";

/** "4,50", "4.50", "4", "4,5 €": euros with at most two decimals, comma or point. */
const PRICE = /^(\d+)(?:[.,](\d{1,2}))?$/;

/** The cents a typed price means, or null when it is not a price above zero. */
export const parsePrice = (text: string): number | null => {
  const match = PRICE.exec(text.replace(/€/g, "").trim());
  if (!match) {
    return null;
  }
  const cents = eurosToCents(`${match[1]}.${(match[2] ?? "").padEnd(2, "0")}`);
  return cents > 0 ? cents : null;
};

/** A price as the owner edits it, the way the menu prints it: "4,50"; empty when there is none. */
export const priceText = (cents: number | null): string =>
  cents === null ? "" : centsToEuros(cents).toFixed(2).replace(".", ",");

/** An item still in the import that cannot reach the menu until it has a price. */
export const needsPrice = (item: ImportDraftItem) => item.included && item.priceCents === null;

/**
 * Why the draft cannot be confirmed yet, or null when it can: every item
 * that is not left out needs a price (the API refuses the rest).
 */
export const confirmBlocker = (items: ImportDraftItem[]): string | null => {
  const unpriced = items.filter(needsPrice);
  if (unpriced.length === 0) {
    return null;
  }
  return unpriced.length === 1
    ? `${unpriced[0].title} has no price: add one or leave it out.`
    : `${unpriced.length} items have no price: add prices or leave them out.`;
};
