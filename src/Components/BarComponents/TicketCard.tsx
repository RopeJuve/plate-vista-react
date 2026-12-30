import { memo, useState } from "react";
import { ChefHat, Wine } from "lucide-react";
import { formatCents, sumCents } from "../../shared/money/formatCents";
import { HAND_OVER, NEXT_STAFF_ACTION, type Ticket } from "../../shared/realtime/protocol";
import type { BillLabel } from "../../shared/realtime/billLabel";
import { TICKET_LABEL, ticketLines } from "../../shared/realtime/tickets";
import type { TrackedOrder } from "../../features/staff-board/boardState";
import { useOrderActions } from "../../features/staff-board/hooks/useOrderActions";
import { isOverdue, OVERDUE_AFTER_MINUTES } from "../../features/staff-board/ticketTiming";
import { countItems } from "../../features/guest-ordering/cartLines";
import { Chit, StepRow, formatElapsed, minutesSince, useNow } from "../rail";
import CancelTicketDialog from "./CancelTicketDialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const Timer = ({ since, overdueAfter }: { since: string; overdueAfter?: number }) => {
  const now = useNow();
  const overdue = isOverdue(minutesSince(since, now), overdueAfter);
  return (
    <span
      className={cn(
        "font-mono text-xl font-bold leading-none tabular",
        overdue ? "text-alert-ink" : "text-ink"
      )}
      aria-label={overdue ? "Overdue" : "Waiting"}
    >
      <time dateTime={since}>{formatElapsed(since, now)}</time>
    </span>
  );
};

const OverdueHatch = ({ since, after }: { since: string; after?: number }) => {
  const now = useNow();
  if (!isOverdue(minutesSince(since, now), after)) {
    return null;
  }
  return <div className="hazard mx-4 mt-3 h-1.5 rounded-full" role="img" aria-label="Overdue" />;
};

/** One chit on the rail: a station's ticket of an order, with only that station's lines. */
const TicketCard = memo(({
  order,
  ticket,
  split,
  word,
  number,
  since,
  canSend,
  compact = false,
  delay = 0,
}: {
  order: TrackedOrder;
  ticket: Ticket;
  /** The order has a ticket at the other station too. */
  split: boolean;
  /** Whose ticket it is: "Table" 4 or "Pickup" 47. */
  word: BillLabel["word"];
  number: BillLabel["number"];
  since: string;
  canSend: boolean;
  compact?: boolean;
  delay?: number;
}) => {
  const { changeStatus, cancelTicket } = useOrderActions();
  const [reasonOpen, setReasonOpen] = useState(false);
  const { station } = ticket;
  const lines = ticketLines(order, station);
  const pickup = word === "Pickup";
  const nextAction = NEXT_STAFF_ACTION[ticket.status];
  const nextLabel = pickup && ticket.status === "ready" ? HAND_OVER : nextAction?.label;
  // A Pickup is paid before anyone cooks it, and a paid bill takes no cancels.
  const canCancel = !pickup && (ticket.status === "pending" || ticket.status === "accepted");
  const itemCount = countItems(lines);
  const overdueAfter = OVERDUE_AFTER_MINUTES[ticket.status];
  const totalCents = sumCents(lines.map((item) => item.lineTotalCents));
  const shortId = order._id.slice(-4).toUpperCase();
  const atBar = station === "bar";
  const stationLabel = TICKET_LABEL.staff[station];
  const StationIcon = atBar ? Wine : ChefHat;
  // Cancelling this ticket leaves the order's other ticket running.
  const cancelLabel = split ? `Cancel ${stationLabel.toLowerCase()} ticket` : "Cancel order";

  if (compact) {
    return (
      <Chit clipped printed className="opacity-80" style={{ animationDelay: `${delay}ms` }}>
        <div className="flex items-center justify-between gap-3 px-4 pt-3">
          <h3 className="text-base font-extrabold leading-none">
            <span>{word} </span>
            <span>{number}</span>
          </h3>
          <span className="font-mono text-sm tabular text-ink-soft">
            {stationLabel} · {itemCount} items · {formatCents(totalCents)}
          </span>
        </div>
        <StepRow status={ticket.status} className="px-4 pt-2.5" />
      </Chit>
    );
  }

  return (
    <Chit clipped printed style={{ animationDelay: `${delay}ms` }}>
      <article aria-label={`${stationLabel} ticket for ${word.toLowerCase()} ${number ?? ""}`.trim()}>
        <div className="flex items-end justify-between gap-3 px-4 pt-4">
          <h3 className="flex items-baseline gap-1.5 leading-none">
            <span className="text-lg font-extrabold uppercase">{word} </span>
            <span className="text-numeral font-black" style={{ fontVariationSettings: '"wdth" 78' }}>
              {number}
            </span>
          </h3>
          <div className="flex flex-col items-end gap-1.5 pb-0.5">
            <Timer since={since} overdueAfter={overdueAfter} />
            {/* A Pickup is known by its number; a table can have several orders, told apart by their id. */}
            <span className="flex flex-wrap items-center justify-end gap-x-1 whitespace-nowrap font-mono text-[0.7rem] uppercase tracking-[0.08em] text-ink-soft">
              <span className="flex items-center gap-1">
                <StationIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {pickup ? stationLabel : `${stationLabel} · #${shortId}`}
              </span>
              <span>· {itemCount} items</span>
            </span>
          </div>
        </div>

        <OverdueHatch since={since} after={overdueAfter} />
        <StepRow status={ticket.status} className="px-4 pt-3" />

        <div className="perf mx-4 mt-3" />

        <ul className="space-y-2 px-4 py-3 font-mono text-[0.95rem]">
          {lines.map((item) => (
            <li key={`${order._id}-${item.productId}`}>
              <div className="flex items-start gap-2">
                <span className="w-8 shrink-0 font-bold tabular">{item.quantity}×</span>
                <span className="min-w-0 flex-1 font-medium leading-snug">{item.title}</span>
              </div>
              {item.notes && (
                <p className="ml-10 mt-0.5 rounded bg-amber/20 px-1.5 py-0.5 text-sm italic text-ink">
                  {item.notes}
                </p>
              )}
            </li>
          ))}
        </ul>

        <div className="perf mx-4" />
        <div className="flex items-baseline gap-2 px-4 py-2.5 font-mono text-sm">
          <span className="font-bold uppercase tracking-[0.08em]">Total</span>
          <span className="leader" aria-hidden="true" />
          <span className="font-bold tabular">{formatCents(totalCents)}</span>
        </div>

        {(nextAction || canCancel) && (
          <div className="space-y-1 px-3 pb-1">
            {nextAction && (
              <Button
                type="button"
                size="lg"
                className="w-full text-base"
                disabled={!canSend}
                title={canSend ? nextLabel : "Connecting…"}
                onClick={() => changeStatus(order._id, nextAction.next, station)}
              >
                {nextLabel}
              </Button>
            )}
            {canCancel && (
              <button
                type="button"
                className="h-9 w-full rounded-md text-sm font-semibold text-ink-soft transition-colors hover:bg-alert/10 hover:text-alert-ink disabled:opacity-40"
                disabled={!canSend}
                onClick={() => setReasonOpen(true)}
              >
                {cancelLabel}
              </button>
            )}
          </div>
        )}
      </article>

      <CancelTicketDialog
        id={`${order._id}-${station}`}
        title={cancelLabel}
        billName={`${word} ${number}`}
        open={reasonOpen}
        onOpenChange={setReasonOpen}
        onConfirm={(reason) => cancelTicket(order._id, reason, station)}
      />
    </Chit>
  );
});

TicketCard.displayName = "TicketCard";

export default TicketCard;
