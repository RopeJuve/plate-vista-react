import { formatCents } from "../../shared/money/formatCents";

const inWords = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];

/** What the guest has to deal with before they can pay, most urgent first. Empty when there is nothing. */
export const pickupOrderMessage = ({
  unavailable,
  problem,
  cartIssue,
  newTotalCents,
}: {
  /** The dishes in the cart that can't be ordered any more; blank for one whose name is not known. */
  unavailable: string[];
  /** Why the last try to pay was refused. */
  problem: string;
  /** Anything else wrong with the cart itself. */
  cartIssue: string;
  /** Set when the server's total is not the one the guest saw. */
  newTotalCents: number | null;
}): string => {
  if (unavailable.length) {
    const names = unavailable.map((name) => name || "A dish in your order");
    return names.length === 1
      ? `${names[0]} is no longer available. Remove it to go on.`
      : `${inWords(names)} are no longer available. Remove them to go on.`;
  }
  if (problem || cartIssue) {
    return problem || cartIssue;
  }
  return newTotalCents === null ? "" : `Prices have changed. Your order is now ${formatCents(newTotalCents)}.`;
};
