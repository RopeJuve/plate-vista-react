import { formatCents } from "../../shared/money/formatCents";
import type { Order } from "../../shared/realtime/protocol";

/** What is on a Pickup, with its prices. */
const PickupLines = ({ order }: { order: Order }) => (
  <ul aria-label="Items" className="space-y-1.5 font-mono text-[0.95rem]">
    {order.items.map((item, index) => (
      <li key={`${item.productId}:${index}`}>
        <div className="flex items-start gap-2">
          <span className="w-8 shrink-0 font-bold tabular">{item.quantity}×</span>
          <span className="min-w-0 flex-1 leading-snug">{item.title}</span>
          <span className="font-semibold tabular">{formatCents(item.lineTotalCents)}</span>
        </div>
        {item.notes && <p className="ml-10 text-sm italic text-ink-soft">{item.notes}</p>}
      </li>
    ))}
  </ul>
);

export default PickupLines;
