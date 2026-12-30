import { useState } from "react";
import { Link } from "react-router-dom";
import type { ListedPickup } from "../../features/pickup/pickupList";
import { pickupPath } from "../../features/pickup/pickupPaths";
import RefundMark from "../../features/refunds/RefundMark";
import { useOrderActions } from "../../features/staff-board/hooks/useOrderActions";
import { HAND_OVER } from "../../shared/realtime/protocol";
import { clockTime } from "../../services/time";
import { Chit, TicketSteps } from "../rail";
import { Button } from "@/components/ui/button";

/** A paid Pickup on the counter's list. Once every station is done it says so, and can be handed over. */
const PickupCard = ({ pickup }: { pickup: ListedPickup }) => {
  const { sessionId, number, guestName, order, since, refunded } = pickup;
  const { canSend, changeStatus } = useOrderActions();
  const [busy, setBusy] = useState(false);
  const ready = order.status === "ready";

  const handleHandOver = async () => {
    setBusy(true);
    await changeStatus(order._id, "served");
    setBusy(false);
  };

  return (
    <Chit printed>
      <article aria-label={`Pickup ${number}`}>
        {ready && (
          <p className="rounded-t-[3px] bg-pass px-4 py-1.5 text-sm font-extrabold uppercase tracking-[0.12em] text-ink">
            Ready
          </p>
        )}
        <div className="px-4 pt-4">
          <h3 className="flex items-baseline gap-1.5 leading-none">
            <span className="text-lg font-extrabold uppercase">Pickup </span>
            <span className="text-numeral font-black" style={{ fontVariationSettings: '"wdth" 78' }}>
              {number}
            </span>
          </h3>
          {guestName && <p className="mt-1.5 break-words text-lg font-bold leading-tight">{guestName}</p>}
          <RefundMark extent={refunded} className="mt-1.5" />
        </div>
        <TicketSteps order={order} audience="staff" className="px-4 pt-3" />
        <div className="perf mx-4 mt-3" />
        <ul className="space-y-1.5 px-4 py-3 font-mono text-[0.95rem]">
          {order.items.map((item, index) => (
            <li key={`${item.productId}:${index}`}>
              <div className="flex items-start gap-2">
                <span className="w-8 shrink-0 font-bold tabular">{item.quantity}×</span>
                <span className="min-w-0 flex-1 font-medium leading-snug">{item.title}</span>
              </div>
              {item.notes && (
                <p className="ml-10 mt-0.5 rounded bg-amber/20 px-1.5 py-0.5 text-sm italic text-ink">{item.notes}</p>
              )}
            </li>
          ))}
        </ul>
        <div className="perf mx-4" />
        <div className="flex items-center justify-between gap-3 px-4 pt-1 text-sm">
          <span className="font-mono text-ink-soft tabular">
            Placed <time dateTime={since}>{clockTime(since)}</time>
          </span>
          <Link
            to={pickupPath(sessionId)}
            className="inline-flex h-10 items-center font-bold text-ink underline underline-offset-2"
            aria-label={`Details and receipt of Pickup ${number}`}
          >
            Details
          </Link>
        </div>
        {ready && (
          <div className="px-3 pb-1 pt-1">
            <Button
              type="button"
              size="lg"
              className="w-full text-base"
              disabled={!canSend || busy}
              title={canSend ? undefined : "Connecting…"}
              onClick={handleHandOver}
            >
              {HAND_OVER}
            </Button>
          </div>
        )}
      </article>
    </Chit>
  );
};

export default PickupCard;
