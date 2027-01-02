import { errorAnswer } from "../../shared/api/errorAnswer";
import type { CancelOutcome } from "../checkout/checkoutState";
import { billPayingOnline } from "../payments/billPayment";
import { cancelOnlinePayment, fetchReceiptToken } from "../payments/onlinePaymentApi";
import type { TableVisit } from "./readTableCheckout";

/**
 * The guest goes back from paying: the bill opens for orders again, unless it turns out to be paid. The
 * server then answers the cancel like any other, so it is asked for the receipt too.
 */
export const cancelTableCheckout = async ({
  sessionId,
  token,
}: Pick<TableVisit, "sessionId" | "token">): Promise<CancelOutcome> => {
  try {
    await cancelOnlinePayment(sessionId, token);
    return (await fetchReceiptToken(sessionId, token)).state === "PAID" ? "paid" : "cancelled";
  } catch (error) {
    if (billPayingOnline(error)) {
      return "confirming";
    }
    const status = errorAnswer(error)?.status;
    return status === 401 || status === 404 ? "notFound" : "failed";
  }
};
