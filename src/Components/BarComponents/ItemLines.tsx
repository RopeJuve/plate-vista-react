import { formatCents } from "../../shared/money/formatCents";
import type { OrderItem } from "../../shared/realtime/protocol";
import { refundedLines, remainingLines } from "../../shared/realtime/tickets";
import { cn } from "@/lib/utils";

/**
 * An order's items as its slip prints them, on staff screens; `amounts` adds what they cost. What was
 * refunded is struck out below the rest, so that whoever has started on it sees that it is off.
 */
const ItemLines = ({ items, amounts = false, className }: { items: OrderItem[]; amounts?: boolean; className?: string }) => {
  const remaining = remainingLines(items);
  const refunded = refundedLines(items);

  return (
    <div className={cn("space-y-3 font-mono text-[0.95rem]", className)}>
      {remaining.length > 0 && (
        <ul aria-label="Items" className="space-y-1.5">
          {remaining.map((item, index) => (
            <li key={`${item.productId}:${index}`}>
              <div className="flex items-start gap-2">
                <span className="w-8 shrink-0 font-bold tabular">{item.quantity}×</span>
                <span className="min-w-0 flex-1 font-medium leading-snug">{item.title}</span>
                {amounts && <span className="font-semibold tabular">{formatCents(item.lineTotalCents)}</span>}
              </div>
              {item.notes && (
                <p className="ml-10 mt-0.5 rounded bg-amber/20 px-1.5 py-0.5 text-sm italic text-ink">{item.notes}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {refunded.length > 0 && (
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-alert-ink" aria-hidden="true">
            Refunded, leave out
          </p>
          <ul aria-label="Refunded, leave out" className="mt-1 space-y-1 text-ink-soft">
            {refunded.map((item, index) => (
              <li key={`${item.productId}:${index}`} className="flex items-start gap-2">
                <span className="w-8 shrink-0 font-bold tabular">{item.quantity}×</span>
                <span className="min-w-0 flex-1 leading-snug line-through">{item.title}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default ItemLines;
