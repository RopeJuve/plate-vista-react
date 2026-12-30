import { QtyStepper } from "../../Components/rail";
import { formatCents } from "../../shared/money/formatCents";
import type { RefundChoice } from "./refundChoice";
import { cn } from "@/lib/utils";

/** What was taken off an item already: "1 of 2 refunded", or "Refunded" when nothing is left of it. */
const takenText = ({ quantity, refunded, pending }: RefundChoice) => {
  const part = (count: number, what: string) =>
    count === 0 ? [] : [count === quantity ? `${what[0].toUpperCase()}${what.slice(1)}` : `${count} of ${quantity} ${what}`];
  return [...part(refunded, "refunded"), ...part(pending, "being refunded")].join(", ");
};

/** One item in the refund dialog: what was refunded of it already, and how many more to refund. */
const RefundPickerRow = ({
  choice,
  chosen,
  onChoose,
}: {
  choice: RefundChoice;
  chosen: number;
  onChoose: (quantity: number) => void;
}) => {
  const { title, unitPriceCents, left } = choice;
  const taken = takenText(choice);
  return (
    <li className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1 font-mono text-sm">
        <p className={cn("break-words font-medium leading-snug", left === 0 && "text-ink-soft line-through")}>{title}</p>
        <p className="text-ink-soft tabular">{unitPriceCents === 0 ? "Free" : formatCents(unitPriceCents)}</p>
        {taken && <p className="font-bold text-alert-ink">{taken}</p>}
        {chosen > left && <p className="font-bold text-alert-ink">{left === 0 ? "None left" : `Only ${left} left`}</p>}
      </div>
      {(left > 0 || chosen > 0) && (
        <QtyStepper
          value={chosen}
          min={0}
          max={left}
          label={title}
          onDecrease={() => onChoose(chosen - 1)}
          onIncrease={() => onChoose(chosen + 1)}
        />
      )}
    </li>
  );
};

export default RefundPickerRow;
