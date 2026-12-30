import { requestErrorMessage } from "../../shared/realtime/errorMessages";
import { ProtocolError, type ErrorCode } from "../../shared/realtime/protocol";

/** Why an order can't change while its payment runs. */
export const BEING_PAID = "This order is being paid right now, so it can't change.";

/** Where the shared wording speaks of a table, or to a guest. */
const PICKUP_TEXT: Partial<Record<ErrorCode, string>> = {
  SESSION_CLOSED: "This order was discarded.",
  BILL_PAID: "This order was just paid, so it can't change anymore.",
  BILL_FROZEN: BEING_PAID,
  BILL_EMPTY: "This order costs nothing, so there is nothing to pay. Add something with a price.",
};

/** Why a change to a counter order did not go through, for staff. */
export const pickupProblem = (error: unknown, fallback: string): string =>
  (error instanceof ProtocolError && PICKUP_TEXT[error.code]) || requestErrorMessage(error, fallback);
