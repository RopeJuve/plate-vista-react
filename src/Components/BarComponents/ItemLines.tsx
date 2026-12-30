import { formatCents } from "../../shared/money/formatCents";
import type { OrderItem } from "../../shared/realtime/protocol";
import { cn } from "@/lib/utils";

/** An order's items as its slip prints them, on staff screens; `amounts` adds what they cost. */
const ItemLines = ({ items, amounts = false, className }: { items: OrderItem[]; amounts?: boolean; className?: string }) => (
  <ul aria-label="Items" className={cn("space-y-1.5 font-mono text-[0.95rem]", className)}>
    {items.map((item, index) => (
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
);

export default ItemLines;
