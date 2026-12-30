import { formatCents } from "../../shared/money/formatCents";
import { droppedStations } from "../../shared/realtime/tickets";
import { asTicketed } from "./pickupStatus";
import type { PickupStatus } from "./types";
import { cn } from "@/lib/utils";

/** The dishes of a Pickup as they were paid. What the guest will not be handed is struck out. */
const PickupItems = ({ pickup }: { pickup: PickupStatus }) => {
  const dropped = droppedStations(asTicketed(pickup));

  return (
    <ul aria-label="Your order" className="py-2">
      {pickup.items.map(({ title, quantity, refundedQuantity, notes, station, lineTotalCents }, index) => {
        const struck = (refundedQuantity >= quantity || dropped.has(station)) && "text-ink-soft line-through";
        return (
          <li key={index} className="flex gap-3 py-2 font-mono">
            <span className="w-8 shrink-0 font-bold tabular">{quantity}×</span>
            <div className="min-w-0 flex-1">
              <p className={cn("break-words font-semibold", struck)}>{title}</p>
              {notes && <p className="mt-0.5 break-words text-sm text-ink-soft">{notes}</p>}
              {refundedQuantity > 0 && (
                <p className="mt-0.5 text-sm font-bold text-alert-ink">
                  {`${refundedQuantity} of ${quantity} refunded`}
                  {refundedQuantity < quantity && `, ${quantity - refundedQuantity} left for you`}
                </p>
              )}
            </div>
            <span className={cn("font-semibold tabular", struck)}>{formatCents(lineTotalCents)}</span>
          </li>
        );
      })}
    </ul>
  );
};

export default PickupItems;
