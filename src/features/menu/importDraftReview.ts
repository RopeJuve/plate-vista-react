import { centsToEuros, eurosToCents } from "../../shared/money/formatCents";
import type { ImportDraftItem, ProposedCategory } from "./importDraft";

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

/** A proposed category an included item is in: confirming the import creates it. */
export const inUse = (category: ProposedCategory, items: ImportDraftItem[]) =>
  items.some((item) => item.included && item.categoryId === category.id);

/** A proposed category the import would create that the owner has not confirmed. */
export const needsConfirming = (category: ProposedCategory, items: ImportDraftItem[]) =>
  !category.confirmed && inUse(category, items);

const priceBlocker = (items: ImportDraftItem[]) => {
  const unpriced = items.filter(needsPrice);
  if (unpriced.length === 0) {
    return null;
  }
  return unpriced.length === 1
    ? `${unpriced[0].title} has no price: add one or leave it out.`
    : `${unpriced.length} items have no price: add prices or leave them out.`;
};

const categoryBlocker = (items: ImportDraftItem[], proposed: ProposedCategory[]) => {
  const unconfirmed = proposed.filter((category) => needsConfirming(category, items));
  if (unconfirmed.length === 0) {
    return null;
  }
  return unconfirmed.length === 1
    ? `Confirm the new category ${unconfirmed[0].name}: check its station and VAT rate.`
    : `Confirm the ${unconfirmed.length} new categories: check their station and VAT rate.`;
};

/**
 * Why the draft cannot be confirmed yet, or null when it can: every item
 * that is not left out needs a price, and every new category such an item
 * is in needs the owner's confirmation (the API refuses the rest).
 */
export const confirmBlocker = (items: ImportDraftItem[], proposed: ProposedCategory[] = []): string | null => {
  const reasons = [priceBlocker(items), categoryBlocker(items, proposed)].filter(Boolean);
  return reasons.length > 0 ? reasons.join(" ") : null;
};
