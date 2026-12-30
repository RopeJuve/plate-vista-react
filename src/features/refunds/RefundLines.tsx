import type { RefundLine } from "../../shared/api/payments";
import { formatCents } from "../../shared/money/formatCents";

/** What a refund gives back, item by item. */
const RefundLines = ({ lines }: { lines: RefundLine[] }) => (
  <ul aria-label="Items to refund" className="max-h-[35dvh] space-y-1.5 overflow-y-auto font-mono text-sm">
    {lines.map((line, index) => (
      <li key={`${line.productId}:${index}`} className="flex items-start gap-2">
        <span className="w-8 shrink-0 font-bold tabular">{line.quantity}×</span>
        <span className="min-w-0 flex-1 break-words leading-snug">{line.title}</span>
        <span className="font-semibold tabular">{formatCents(line.lineTotalCents)}</span>
      </li>
    ))}
  </ul>
);

export default RefundLines;
