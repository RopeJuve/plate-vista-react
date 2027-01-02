import { useId, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { formatCents } from "../../shared/money/formatCents";
import { foldSlip } from "./longSlip";
import type { CheckoutSlipContent } from "./types";

/** What the guest pays for. A long bill is folded, so that the fields stay near on a phone. */
const SlipLines = ({ lines }: Pick<CheckoutSlipContent, "lines">) => {
  const [unfolded, setUnfolded] = useState(false);
  const listId = useId();
  const { shown, folded } = foldSlip(lines);
  const Chevron = unfolded ? ChevronUp : ChevronDown;

  return (
    <div className="py-2">
      <ul id={listId} aria-label="What you pay for">
        {(unfolded ? lines : shown).map(({ title, quantity, notes, lineTotalCents }, index) => (
          <li key={index} className="flex gap-2 py-1.5 font-mono text-[0.95rem] leading-snug">
            <span className="w-8 shrink-0 font-bold tabular">{quantity}×</span>
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold">{title}</p>
              {notes && <p className="mt-0.5 break-words text-sm text-ink-soft">{notes}</p>}
            </div>
            <span className="shrink-0 font-semibold tabular">{formatCents(lineTotalCents)}</span>
          </li>
        ))}
      </ul>
      {folded && (
        <button
          type="button"
          aria-expanded={unfolded}
          aria-controls={listId}
          onClick={() => setUnfolded(!unfolded)}
          className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2 rounded-md px-2 text-left text-[0.95rem] font-semibold hover:bg-ink/[0.04]"
        >
          <span className="w-8 shrink-0">
            <Chevron className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 underline decoration-ink/30 underline-offset-4">
            {unfolded ? "Show fewer items" : `Show ${folded.items} more items`}
          </span>
          {!unfolded && <span className="shrink-0 font-mono tabular">{formatCents(folded.cents)}</span>}
        </button>
      )}
    </div>
  );
};

export default SlipLines;
