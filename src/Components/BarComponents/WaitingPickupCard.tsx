import { Link } from "react-router-dom";
import type { ListedPickup } from "../../features/pickup/pickupList";
import { editPickupPath, pickupPath } from "../../features/pickup/pickupPaths";
import { isBillFrozen } from "../../features/staff-board/boardState";
import { useStaffBoard } from "../../features/staff-board/StaffBoardProvider";
import { formatCents } from "../../shared/money/formatCents";
import { clockTime } from "../../services/time";
import DiscardOrderButton from "./DiscardOrderButton";
import { Button } from "@/components/ui/button";

/** A counter order nobody has paid yet: not a slip, because no station has it, and without a number. */
const WaitingPickupCard = ({ pickup }: { pickup: ListedPickup }) => {
  const { sessionId, guestName, order, since } = pickup;
  const { state } = useStaffBoard();
  const paying = isBillFrozen(state, sessionId);
  const name = guestName ?? "No name";

  return (
    <article aria-label={name} className="rounded-xl border border-dashed border-steel-500 p-4 text-paper">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 break-words text-lg font-bold leading-tight">{name}</h3>
        <span className="shrink-0 font-mono text-lg font-bold tabular">{formatCents(order.totalCents)}</span>
      </div>
      <p className="mt-0.5 flex items-center gap-2 font-mono text-sm text-steel-300 tabular">
        <span>
          Entered <time dateTime={since}>{clockTime(since)}</time>
        </span>
        {paying && (
          <span className="rounded bg-amber px-1.5 py-0.5 font-sans text-xs font-bold text-ink">Being paid</span>
        )}
      </p>
      <ul className="mt-3 space-y-0.5 font-mono text-sm tabular text-steel-300">
        {order.items.map((item, index) => (
          <li key={`${item.productId}:${index}`}>
            {item.quantity}× {item.title}
          </li>
        ))}
      </ul>
      <Button asChild size="lg" className="mt-4 w-full">
        <Link to={pickupPath(sessionId)}>Take payment</Link>
      </Button>
      <div className="mt-2 grid auto-cols-fr grid-flow-col gap-2">
        {!paying && (
          <Button asChild variant="outline">
            <Link to={editPickupPath(sessionId)}>Edit</Link>
          </Button>
        )}
        <DiscardOrderButton orderId={order._id} name={guestName} disabled={paying} />
      </div>
    </article>
  );
};

export default WaitingPickupCard;
