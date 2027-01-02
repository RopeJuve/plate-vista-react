import { fetchBill } from "../../shared/api/bill";
import type { CheckoutAnswer } from "../checkout/checkoutState";
import type { GuestSession } from "../guest-ordering/types";
import { fetchRunningOnlinePayment, READ_TIMEOUT_MS } from "../payments/onlinePaymentApi";
import { billSlip } from "./billSlip";

export type TableVisit = Pick<GuestSession, "sessionId" | "token" | "tableNumber">;

/** The Checkout running for a table's bill, and the bill. Nobody is asked to pay for dishes they can't see, so it takes both. */
export const readTableCheckout = async (
  { sessionId, token, tableNumber }: TableVisit,
  signal: AbortSignal
): Promise<CheckoutAnswer> => {
  const [running, bill] = await Promise.all([
    fetchRunningOnlinePayment(sessionId, token, signal),
    fetchBill(sessionId, token, { signal, timeout: READ_TIMEOUT_MS }),
  ]);
  return {
    running,
    slip: billSlip(bill, tableNumber),
    // The server doesn't say when a payment ended that left the bill open again. This phone's time is near
    // enough, as it only picks the words: the way on is the same.
    endedAt: running.state === "none" ? new Date().toISOString() : null,
    visitOver: running.state === "over",
    receiptToken: bill.payment?.receiptToken,
  };
};
