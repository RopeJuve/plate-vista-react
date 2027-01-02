import type { GuestSession } from "./types";

type Table = Pick<GuestSession, "slug" | "qrCode">;

/** Where a table's QR code leads: the menu, the order and the bill. */
export const guestTablePath = ({ slug, qrCode }: Table) =>
  `/r/${encodeURIComponent(slug)}/t/${encodeURIComponent(qrCode)}`;

/** Where the guest pays the table's bill in the app. */
export const tableCheckoutPath = (table: Table) => `${guestTablePath(table)}/checkout`;

/** The table's page waiting for the payment, as for a guest who comes back from the hosted page. */
export const paymentReturnPath = (table: Table) => `${guestTablePath(table)}?payment=return`;

/** Router state for the table's page: the guest was at their bill, so that is what opens. */
export const SHOW_BILL = { showBill: true };

export const showsBill = (state: unknown) =>
  typeof state === "object" && state !== null && "showBill" in state && state.showBill === true;
