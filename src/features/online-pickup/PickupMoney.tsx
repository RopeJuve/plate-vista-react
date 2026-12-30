import { TotalLine } from "../../Components/rail";
import { clockTime } from "../../services/time";
import { formatCents } from "../../shared/money/formatCents";
import { refundReceiptPath } from "../refunds/refunds";
import { paidCents, refundReturned } from "./pickupStatus";
import type { PickupStatus } from "./types";

/** What the guest paid for a Pickup, and what they got back. */
const PickupMoney = ({ pickup }: { pickup: PickupStatus }) => (
  <div className="space-y-2 pb-3">
    <TotalLine label="Paid" cents={paidCents(pickup)} strong />
    {pickup.refundedCents > 0 && <TotalLine label="Refunded" cents={-pickup.refundedCents} strong />}
    {pickup.refunds.length > 0 && (
      <ul aria-label="Refund receipts">
        {pickup.refunds.map(({ receiptToken, amountCents, refundedAt }) => (
          <li key={receiptToken}>
            <a
              href={refundReceiptPath(receiptToken)}
              className="inline-flex min-h-10 items-center text-sm font-bold text-ink underline underline-offset-2"
            >
              {`Refund receipt: ${formatCents(amountCents)}, ${clockTime(refundedAt)}`}
            </a>
          </li>
        ))}
      </ul>
    )}
    {refundReturned(pickup) && (
      <p className="rounded-md bg-alert/10 px-3 py-2 text-sm font-semibold text-alert-ink">
        Your refund didn&apos;t reach you: your bank sent it back. Please ask the restaurant.
      </p>
    )}
  </div>
);

export default PickupMoney;
