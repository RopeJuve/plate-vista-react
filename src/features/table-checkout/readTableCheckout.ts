import { fetchBill } from "../../shared/api/bill";
import type { CheckoutAnswer } from "../checkout/checkoutState";
import type { RunningCheckout } from "../../shared/api/checkout";
import type { GuestSession } from "../guest-ordering/types";
import { fetchRunningOnlinePayment, READ_TIMEOUT_MS } from "../payments/onlinePaymentApi";
import { billSlip } from "./billSlip";

export type TableVisit = Pick<GuestSession, "sessionId" | "token" | "tableNumber">;

/** The Checkout running for a table's bill, and the bill. Nobody is asked to pay for what they can't see, so it takes both. */
export const readTableCheckout = async (
  { sessionId, token, tableNumber }: TableVisit,
  signal: AbortSignal
): Promise<CheckoutAnswer> => {
  const [asked, bill] = await Promise.all([
    fetchRunningOnlinePayment(sessionId, token, signal),
    fetchBill(sessionId, token, { signal, timeout: READ_TIMEOUT_MS }),
  ]);
  // The bill may have been read a moment later, and be paid by then.
  const running: RunningCheckout = bill.payment ? { state: "paid", checkout: null } : asked;
  return {
    running,
    slip: billSlip(bill, tableNumber),
    // The server doesn't say when a payment ended that left the bill open again; `bill.unfrozen` says why.
    // For when that was missed, this phone's time is near enough, as it only picks the words.
    endedAt: running.state === "none" ? new Date().toISOString() : null,
    paidToStaff: Boolean(bill.payment && bill.payment.method !== "ONLINE"),
    visitOver: running.state === "over",
    receiptToken: bill.payment?.receiptToken,
  };
};
