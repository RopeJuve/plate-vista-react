import type { Session } from "./protocol";

export type BillLabel = { word: "Table" | "Pickup"; number: number | null };

type Labelled = Partial<Pick<Session, "kind" | "tableNumber" | "pickupNumber">>;

export const isPickup = (session: Pick<Session, "kind"> | undefined): boolean => session?.kind === "pickup";

/** What staff call a bill, in the two parts a ticket prints at different sizes: "Table" 4 or "Pickup" 47. */
export const billLabel = (session: Labelled): BillLabel =>
  session.kind === "pickup"
    ? { word: "Pickup", number: session.pickupNumber ?? null }
    : { word: "Table", number: session.tableNumber ?? null };

/** The same in one line. A Pickup has no number before it is paid. */
export const billLabelText = (session: Labelled): string => {
  const { word, number } = billLabel(session);
  return number === null ? word : `${word} ${number}`;
};
