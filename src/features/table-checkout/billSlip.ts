import type { SessionBill } from "../../shared/realtime/protocol";
import { billedLines } from "../../shared/realtime/tickets";
import type { CheckoutSlipContent } from "../checkout/types";
import { payableOrders } from "../guest-ordering/billState";
import { mergeBillLines } from "../guest-ordering/billLines";

/**
 * A table's bill as it is paid: each Menu Item once, like on the receipt, and nothing that was cancelled. The
 * notes were for the kitchen. `tableNumber` is 0 when this phone doesn't know it.
 */
export const billSlip = ({ orders }: Pick<SessionBill, "orders">, tableNumber: number): CheckoutSlipContent => ({
  owner: tableNumber ? `Table ${tableNumber}` : "Your table",
  lines: mergeBillLines(payableOrders(orders).flatMap(billedLines)).map((line) => ({ ...line, notes: "" })),
});
