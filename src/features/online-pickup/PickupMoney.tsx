import { TotalLine } from "../../Components/rail";
import { paidCents, refundReturned } from "./pickupStatus";
import type { PickupStatus } from "./types";

/** What the guest paid for a Pickup, and what they got back. */
const PickupMoney = ({ pickup }: { pickup: PickupStatus }) => (
  <div className="space-y-2 pb-3">
    <TotalLine label="Paid" cents={paidCents(pickup)} strong />
    {pickup.refundedCents > 0 && <TotalLine label="Refunded" cents={-pickup.refundedCents} strong />}
    {refundReturned(pickup) && (
      <p className="rounded-md bg-alert/10 px-3 py-2 text-sm font-semibold text-alert-ink">
        Your refund didn&apos;t reach you: your bank sent it back. Please ask the restaurant.
      </p>
    )}
  </div>
);

export default PickupMoney;
