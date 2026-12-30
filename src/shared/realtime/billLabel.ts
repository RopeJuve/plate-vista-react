import type { NamedBillOwner } from "../api/payments";
import type { Session } from "./protocol";

export type BillLabel = { word: "Table" | "Pickup"; number: number | null };

/** Anything that says which bill it belongs to; a busy card reader's error may leave every field `null`. */
type Labelled = { [Field in keyof NamedBillOwner]?: NamedBillOwner[Field] | null };

export const isPickup = (session: Pick<Session, "kind"> | undefined): boolean => session?.kind === "pickup";

/** What staff call a bill, in the two parts a ticket prints at different sizes: "Table" 4 or "Pickup" 47. */
export const billLabel = (bill: Labelled): BillLabel =>
  bill.kind === "pickup"
    ? { word: "Pickup", number: bill.pickupNumber ?? null }
    : { word: "Table", number: bill.tableNumber ?? null };

/** The same in one line. A Pickup has no number before it is paid, so its guest's name tells it apart: "Pickup (Ada)". */
export const billLabelText = (bill: Labelled): string => {
  const { word, number } = billLabel(bill);
  if (number !== null) {
    return `${word} ${number}`;
  }
  return word === "Pickup" && bill.guestName ? `${word} (${bill.guestName})` : word;
};

/** The same inside a sentence, "busy with table 4"; `null` when it is no bill of ours. */
export const billLabelInSentence = (bill: Labelled): string | null => {
  if (bill.kind === "pickup") {
    return billLabelText(bill);
  }
  return typeof bill.tableNumber === "number" ? `table ${bill.tableNumber}` : null;
};
