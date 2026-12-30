import { ChevronRight } from "lucide-react";
import { formatCents } from "../../shared/money/formatCents";

/** The bar that says what is in the cart, and opens it. */
const CartBarButton = ({ count, totalCents, onOpen }: { count: number; totalCents: number; onOpen: () => void }) => (
  <button
    type="button"
    className="print-in pointer-events-auto flex h-16 w-full items-center gap-3 rounded-2xl bg-ink pl-4 pr-3 text-paper shadow-[0_16px_40px_-10px_rgb(0_0_0/0.55)] transition-transform active:scale-[0.99]"
    onClick={onOpen}
    aria-label={`Open cart, ${count} items, ${formatCents(totalCents)}`}
  >
    <span className="grid h-9 min-w-[2.25rem] place-items-center rounded-lg bg-signal px-2 font-mono text-base font-bold text-ink tabular">
      {count}
    </span>
    <span className="text-base font-bold">View order</span>
    <span className="ml-auto font-mono text-base font-bold tabular">{formatCents(totalCents)}</span>
    <ChevronRight className="h-5 w-5 text-paper/60" aria-hidden="true" />
  </button>
);

export default CartBarButton;
